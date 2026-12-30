// src/services/auth.service.ts
// Ordre dans createProfile (important) :
//   1. Vérifier unicité en base locale (rapide, sans réseau)
//   2. Valider credentials sur Moodle (réseau)
//   3. Appliquer migrations sur la nouvelle base user (filesystem)
//   4. Créer entrée dans master.db
//   5. Créer LocalUser dans la base user
//   6. Retourner JWT
//
// master.db stocke le chemin RELATIF de la base user (ex: "data/alice.db")
// jamais le chemin absolu — portable entre machines et OS.

import fs from "fs";
import { masterDb, getDb, buildDbRelPath, closeUserDb, resolveDbPath } from "../config/db.js";
import { resolveUserMediaDir } from "../utils/storage.js";
import { removeOrSchedule } from "../db/pendingDelete.js";
import { signJwt } from "../utils/jwt.js";
import { getMoodleToken, moodleFetch, checkMoodleReachable as checkMoodleApiReachable } from "../config/moodleApi.js";
import { migrateUserDb } from "../scripts/migrate-user.js";
import type { UserDb } from "../config/db.js";
import type { LocalUser } from "../../prisma/user/generated/index.js";
import type { Role } from "../types/auth.js";
import type { MoodleSiteInfo } from "../types/moodle.js";
import { resolveMoodleRole } from "./moodleRole.service.js";
import { encryptSecret, decryptSecret, needsReencrypt } from "../utils/secretBox.js";
import { hashPassword, verifyPassword } from "../utils/password.js";
import { getProfileBlockReason, PROFILE_UNAVAILABLE_MESSAGE } from "../db/profileHealth.js";
import { recordAudit, purgeOldAudit, type AuditClient } from "./audit.service.js";

export interface CreateProfileInput {
  email: string;
  username: string;
  serverPassword: string;
  clientPassword: string;
}

export interface LoginInput {
  username: string;
  clientPassword: string;
}

/** Utilisateur renvoyé au frontend (sans hash ni token Moodle) */
export type SafeUser = ReturnType<typeof _safeUser>;

export interface AuthResult {
  token: string;
  user: SafeUser;
}
import { HttpError } from "../utils/errors.js";

// ─── JWT de session ──────────────────────────────────────────

/** Signe un JWT pour cet utilisateur, avec sa version de session actuelle */
const issueToken = (user: LocalUser): string =>
  signJwt(
    { id: user.id, email: user.email, username: user.username, role: user.role },
    user.tokenVersion
  );

// ─── createProfile ───────────────────────────────────────────

export const createProfile = async ({
  email,
  username,
  serverPassword,
  clientPassword,
}: CreateProfileInput): Promise<AuthResult> => {
  email = email.trim().toLowerCase();

  // 1. Vérifier unicité AVANT tout appel réseau
  const existing = await masterDb.profile.findFirst({
    where: { OR: [{ email }, { username }] },
  });
  if (existing) {
    const field = existing.email === email ? email : username;
    throw new HttpError(409, `A local profile already exists for '${field}'. Use login instead.`);
  }

  // 2. Valider credentials sur Moodle → obtenir token
  const moodleToken = await getMoodleToken(username, serverPassword);

  // 3. Récupérer infos utilisateur depuis Moodle (valide aussi le token)
  const { data: siteInfo } = await moodleFetch<MoodleSiteInfo>(
    "core_webservice_get_site_info",
    {},
    moodleToken
  );

  // 3b. Rôle réel sur Moodle (admin du site, droits enseignant, sinon étudiant).
  //     Recalculé ensuite à chaque login en ligne et à chaque synchro.
  const { role: resolvedRole, source } = await resolveMoodleRole(moodleToken, siteInfo);
  const detectedRole: Role = resolvedRole ?? "STUDENT";
  if (!resolvedRole) {
    console.warn("[AUTH] Rôle Moodle indéterminé à la création : STUDENT provisoire, recalculé au prochain login/sync");
  } else {
    console.info(`[AUTH] Rôle détecté pour ${username} : ${detectedRole} (${source})`);
  }

  // 4. Préparer le chemin RELATIF de la base user
  const dbRelPath = buildDbRelPath(email);
  const pathTaken = await masterDb.profile.findFirst({ where: { dbPath: dbRelPath } });
  if (pathTaken) {
    throw new HttpError(409, "Another local profile already uses this database file.");
  }
  // Fichiers restés d'un profil supprimé : aucun profil ne référence cette base
  // (vérifié juste au-dessus), on les efface ; 409 seulement si un fichier résiste.
  if (!removeOrphanProfileFiles(email, dbRelPath)) {
    throw new HttpError(409, "The previous files of this profile are still being deleted. Try again in a minute.");
  }

  // 5. Créer la base user chiffrée et appliquer les migrations
  await migrateUserDb(dbRelPath, email);

  // 6. Enregistrer dans master.db (registre des profils)
  await masterDb.profile.create({
    data: {
      email,
      username,
      name:      siteInfo.fullname,
      role:      detectedRole,
      dbPath:    dbRelPath,          
    },
  });

  // 7. Créer LocalUser dans la base dédiée
  const userPrisma = getDb(email, dbRelPath);
  // Mot de passe local : argon2id (sel inclus) puis AES-256-GCM (utils/password.ts)
  const clientPasswordHash = await hashPassword(clientPassword, email);

  const localUser = await userPrisma.localUser.create({
    data: {
      email,
      username,
      name:               siteInfo.fullname,
      serverName:         siteInfo.fullname,
      role:               detectedRole,
      clientPasswordHash,
      moodleToken:        encryptSecret(moodleToken),
      moodleUserId:       siteInfo.userid,
      server_id:          siteInfo.userid,
      sync_status:        "SYNCED",
    },
  });

  return {
    token: issueToken(localUser),
    user: _safeUser(localUser),
  };
};

// ─── login ───────────────────────────────────────────────────

export const login = async ({ username, clientPassword }: LoginInput, client: AuditClient = {}): Promise<AuthResult> => {
  const profile = await masterDb.profile.findFirst({
    where: { OR: [{ username }, { email: username }] },
  });

  if (!profile) {
    throw new HttpError(401, "No local profile found. Create a profile first.");
  }

  if (getProfileBlockReason(profile.email)) {
    throw new HttpError(503, PROFILE_UNAVAILABLE_MESSAGE);
  }

  const userPrisma = getDb(profile.email, profile.dbPath);
  const localUser  = await userPrisma.localUser.findFirst();

  if (!localUser) {
    throw new HttpError(500, "Local profile corrupted. Please recreate your profile.");
  }

  const { valid, needsRehash } = await verifyPassword(
    clientPassword,
    localUser.clientPasswordHash,
    localUser.email
  );
  if (!valid) {
    // Journal du profil visé : une suite d'échecs se voit dans « Journal d'activité »
    await recordAudit(userPrisma, { action: "auth.login_failed", category: "auth", status: "FAILURE", ...client });
    throw new HttpError(401, "Invalid client password");
  }

  // Migration / rotation : token en clair, enc:v1: ou chiffré avec une ancienne clé
  // → rechiffré en enc:v2: avec la clé active. Si la valeur est illisible (clé retirée),
  // on ne touche à rien : l'utilisateur devra renouveler son token Moodle.
  let user = localUser;

  // Mot de passe : ancien hash bcrypt, ancienne clé ou paramètres dépassés
  // → refait en argon2id + clé active, maintenant qu'on connaît le mot de passe.
  if (needsRehash) {
    user = await userPrisma.localUser.update({
      where: { id: user.id },
      data:  { clientPasswordHash: await hashPassword(clientPassword, user.email) },
    });
  }

  if (user.moodleToken && needsReencrypt(user.moodleToken)) {
    const plainToken = decryptSecret(user.moodleToken);
    if (plainToken) {
      user = await userPrisma.localUser.update({
        where: { id: user.id },
        data:  { moodleToken: encryptSecret(plainToken) },
      });
    }
  }

  // Recalcul du rôle si Moodle répond vite ; hors ligne on garde le rôle connu
  user = await refreshRoleIfOnline(userPrisma, user);

  await masterDb.profile.update({
    where: { email: profile.email },
    // Nom et photo recopiés à chaque connexion : répare aussi les profils créés
    // avant que master.db ne garde ces informations.
    data:  { lastLoginAt: new Date(), role: user.role, name: user.name, avatar: user.avatar ?? null },
  });

  await recordAudit(userPrisma, { action: "auth.login", category: "auth", ...client });
  await purgeOldAudit(userPrisma);

  return {
    token: issueToken(user),
    user: _safeUser(user),
  };
};

// ─── Recalcul du rôle (login en ligne, refresh token, sync) ──

const ROLE_REFRESH_TIMEOUT_MS = 4000;

/**
 * Recalcule le rôle depuis Moodle et le persiste (base user + master.db).
 * Ne lève jamais : en cas d'échec ou de délai dépassé, l'utilisateur est renvoyé inchangé.
 */
export const refreshRoleIfOnline = async (
  prisma: UserDb,
  user: LocalUser,
  timeoutMs = ROLE_REFRESH_TIMEOUT_MS
): Promise<LocalUser> => {
  const token = decryptSecret(user.moodleToken);
  if (!token) return user;

  const work = (async () => {
    const { data: siteInfo } = await moodleFetch<MoodleSiteInfo>("core_webservice_get_site_info", {}, token);
    return resolveMoodleRole(token, siteInfo);
  })();

  try {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs));
    const result = await Promise.race([work, timeout]);
    if (!result?.role || result.role === user.role) return user;
    return await applyRole(prisma, user, result.role);
  } catch {
    return user; // hors ligne / token expiré : on garde le rôle connu
  } finally {
    work.catch(() => undefined); // évite un rejet non géré si le délai a gagné
  }
};

/**
 * Recopie le nom et la photo dans master.db, lus par l'écran « Qui se connecte ? ».
 * Ne lève jamais : la base du profil reste la source de vérité.
 */
export const mirrorToMaster = async (user: Pick<LocalUser, "email" | "name" | "avatar">): Promise<void> => {
  await masterDb.profile
    .update({ where: { email: user.email }, data: { name: user.name, avatar: user.avatar ?? null } })
    .catch(() => undefined);
};

/** Persiste un nouveau rôle dans la base user et dans master.db */
export const applyRole = async (prisma: UserDb, user: LocalUser, role: Role): Promise<LocalUser> => {
  console.info(`[AUTH] Rôle mis à jour pour ${user.username} : ${user.role} → ${role}`);
  const updated = await prisma.localUser.update({ where: { id: user.id }, data: { role } });
  await masterDb.profile.update({ where: { email: user.email }, data: { role } }).catch(() => undefined);
  return updated;
};

// ─── getMe ───────────────────────────────────────────────────

export const getMe = async (prisma: UserDb): Promise<SafeUser> => {
  const user = await prisma.localUser.findFirst();
  if (!user) {
    throw new HttpError(404, "Local user not found");
  }
  return _safeUser(user);
};

// ─── updateMe ────────────────────────────────────────────────

export const updateMe = async (prisma: UserDb, { name }: { name?: string }): Promise<SafeUser> => {
  const user = await prisma.localUser.findFirst();
  if (!user) {
    throw new HttpError(404, "Local user not found");
  }

  const newName = name?.trim();
  // Nom inchangé : rien à envoyer à Moodle
  if (!newName || newName === user.name) return _safeUser(user);

  const updated = await prisma.localUser.update({
    where: { id: user.id },
    data: { name: newName, sync_status: "PENDING_PUSH" },
  });
  await mirrorToMaster(updated);

  return _safeUser(updated);
};

// ─── changeClientPassword ────────────────────────────────────
// Mot de passe LOCAL du client (pas celui de Moodle). Fonctionne hors ligne.

export const changeClientPassword = async (
  prisma: UserDb,
  { currentPassword, newPassword }: { currentPassword: string; newPassword: string }
): Promise<{ message: string; token: string }> => {
  const user = await prisma.localUser.findFirst();
  if (!user) throw new HttpError(404, "Local user not found");

  const { valid } = await verifyPassword(currentPassword, user.clientPasswordHash, user.email);
  if (!valid) throw new HttpError(400, "Current password is incorrect");

  // Nouveau mot de passe + toutes les sessions ouvertes fermées (tokenVersion + 1).
  // Un nouveau JWT est renvoyé : l'utilisateur qui vient de changer reste connecté.
  const updated = await prisma.localUser.update({
    where: { id: user.id },
    data:  {
      clientPasswordHash: await hashPassword(newPassword, user.email),
      tokenVersion:       { increment: 1 },
    },
  });
  return { message: "Password updated", token: issueToken(updated) };
};

// ─── Photo de profil ─────────────────────────────────────────
// Stockée dans la base chiffrée du profil, jamais envoyée à Moodle. null = retirée.

export const setAvatar = async (prisma: UserDb, image: string | null): Promise<SafeUser> => {
  const user = await prisma.localUser.findFirst();
  if (!user) throw new HttpError(404, "Local user not found");
  const updated = await prisma.localUser.update({ where: { id: user.id }, data: { avatar: image } });
  await mirrorToMaster(updated);
  return _safeUser(updated);
};

// ─── resetClientPassword ─────────────────────────────────────
// Mot de passe local oublié : il ne peut pas être retrouvé (seul son hash est gardé),
// mais l'utilisateur prouve son identité avec ses identifiants Moodle (internet requis),
// puis choisit un nouveau mot de passe local. Les données du profil sont conservées :
// la base est chiffrée avec la clé du serveur, pas avec le mot de passe.

export const resetClientPassword = async ({
  username,
  serverPassword,
  newPassword,
}: {
  username: string;
  serverPassword: string;
  newPassword: string;
}, client: AuditClient = {}): Promise<AuthResult> => {
  const typed = username.trim();
  const profile = await masterDb.profile.findFirst({
    where: { OR: [{ username: typed }, { email: typed.toLowerCase() }] },
  });
  if (!profile) throw new HttpError(404, "No local profile found for this username.");

  if (getProfileBlockReason(profile.email)) {
    throw new HttpError(503, PROFILE_UNAVAILABLE_MESSAGE);
  }

  const userPrisma = getDb(profile.email, profile.dbPath);
  const fail = (err: unknown) =>
    recordAudit(userPrisma, {
      action: "auth.password_reset", category: "security", status: "FAILURE",
      detail: { http: err instanceof HttpError ? err.statusCode : 500 }, ...client,
    });

  // Moodle refuse les mauvais identifiants (502 invalidlogin, comme à la création)
  let moodleToken: string;
  try {
    moodleToken = await getMoodleToken(profile.username, serverPassword);
  } catch (err) {
    await fail(err);
    throw err;
  }

  const localUser = await userPrisma.localUser.findFirst();
  if (!localUser) throw new HttpError(500, "Local profile corrupted. Please recreate your profile.");

  // Le compte Moodle doit être celui du profil (un identifiant peut être réattribué)
  if (localUser.moodleUserId) {
    const { data: siteInfo } = await moodleFetch<MoodleSiteInfo>("core_webservice_get_site_info", {}, moodleToken);
    if (siteInfo.userid !== localUser.moodleUserId) {
      const err = new HttpError(403, "This Moodle account does not match the local profile.");
      await fail(err);
      throw err;
    }
  }

  // Nouveau mot de passe, token Moodle frais, anciennes sessions fermées
  const updated = await userPrisma.localUser.update({
    where: { id: localUser.id },
    data: {
      clientPasswordHash: await hashPassword(newPassword, localUser.email),
      moodleToken:        encryptSecret(moodleToken),
      tokenVersion:       { increment: 1 },
    },
  });
  await masterDb.profile.update({ where: { email: profile.email }, data: { lastLoginAt: new Date() } });
  await recordAudit(userPrisma, { action: "auth.password_reset", category: "security", ...client });

  return { token: issueToken(updated), user: _safeUser(updated) };
};

// ─── logout ──────────────────────────────────────────────────
// Ferme TOUTES les sessions du profil : tous les JWT déjà émis sont refusés.

export const logout = async (prisma: UserDb, userId: number): Promise<void> => {
  await prisma.localUser.update({
    where: { id: userId },
    data:  { tokenVersion: { increment: 1 } },
  });
};

// ─── removeOrphanProfileFiles ────────────────────────────────
// Base et médias laissés par un profil supprimé : fichier verrouillé sous Windows, ou
// serveur arrêté entre la suppression de l'entrée master.db et celle des fichiers.
// À n'appeler que si AUCUN profil de master.db ne référence dbRelPath.
// @returns true si plus rien ne reste (ou s'il n'y avait rien)

export const removeOrphanProfileFiles = (email: string, dbRelPath: string): boolean => {
  const dbFile = resolveDbPath(dbRelPath);
  if (!fs.existsSync(dbFile)) return true;
  return removeOrSchedule([dbFile, `${dbFile}-wal`, `${dbFile}-shm`, resolveUserMediaDir(email)]).length === 0;
};

// ─── deleteProfile ───────────────────────────────────────────
// Supprime TOUT ce que le client garde pour ce profil : entrée dans master.db, base
// chiffrée (+ fichiers -wal/-shm) et dossier de médias. Rien n'est supprimé sur Moodle.
// Le profil disparaît d'abord de master.db : les JWT encore ouverts sont refusés tout de
// suite (authenticate ne trouve plus le profil), même si un fichier résiste ensuite.

export const deleteProfile = async (
  prisma: UserDb,
  email: string,
  clientPassword: string,
  /** Appelé après la vérification du mot de passe, avant toute suppression (peut lever) */
  beforeDelete?: () => void
): Promise<void> => {
  const user = await prisma.localUser.findFirst();
  if (!user) throw new HttpError(404, "Local user not found");

  const { valid } = await verifyPassword(clientPassword, user.clientPasswordHash, user.email);
  if (!valid) throw new HttpError(400, "Password is incorrect");

  beforeDelete?.();

  const profile = await masterDb.profile.findUnique({ where: { email } });
  if (!profile) throw new HttpError(404, "Profile not found");

  await masterDb.profile.delete({ where: { email } });
  await closeUserDb(email);

  // Sous Windows, un fichier encore ouvert résiste : il est réessayé en arrière-plan
  // puis au prochain démarrage (db/pendingDelete.ts). Il reste chiffré entre-temps.
  const dbFile = resolveDbPath(profile.dbPath);
  const leftovers = removeOrSchedule([dbFile, `${dbFile}-wal`, `${dbFile}-shm`, resolveUserMediaDir(email)]);
  if (leftovers.length) {
    console.warn(`[AUTH] Profile deleted; still locked, will retry: ${leftovers.join(", ")}`);
  }
};

// ─── refreshMoodleToken ──────────────────────────────────────

export const refreshMoodleToken = async (
  prisma: UserDb,
  { serverPassword }: { serverPassword: string }
): Promise<{ message: string }> => {
  const user = await prisma.localUser.findFirst();
  if (!user) {
    throw new HttpError(404, "Local user not found");
  }

  const newToken = await getMoodleToken(user.username, serverPassword);
  const updated = await prisma.localUser.update({
    where: { id: user.id },
    data:  { moodleToken: encryptSecret(newToken) },
  });
  // On est forcément en ligne ici : bon moment pour recalculer le rôle
  await refreshRoleIfOnline(prisma, updated, 15000);

  return { message: "Moodle token refreshed successfully" };
};

// ─── listProfiles ────────────────────────────────────────────

export const listProfiles = async () => {
  return masterDb.profile.findMany({
    orderBy: { lastLoginAt: "desc" },
    // Route PUBLIQUE : ni email ni rôle (visibles par tout le réseau si HOST=true).
    // La photo (≤ 64 Ko) est affichée sur l'écran de choix du profil.
    select: {
      id:          true,
      username:    true,
      name:        true,
      avatar:      true,
      createdAt:   true,
      lastLoginAt: true,
    },
  });
};

// ─── checkMoodleReachable ─────────────────────────────────────

export const checkMoodleReachable = async (): Promise<boolean> => {
  return await checkMoodleApiReachable();
};

// ─── Helper ──────────────────────────────────────────────────

const _safeUser = (user: LocalUser) => ({
  id:           user.id,
  email:        user.email,
  username:     user.username,
  name:         user.name,
  role:         user.role,
  moodleUserId: user.moodleUserId,
  avatar:       user.avatar ?? null,
  syncStatus:   user.sync_status,
  createdAt:    user.createdAt,
});