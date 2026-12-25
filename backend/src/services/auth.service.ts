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

import { masterDb, getDb, buildDbRelPath, resolveUserDbPath } from "../config/db.js";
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
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

import { env } from "../config/env.js";
import { disconnectUserDb } from "../config/db.js";
import { getSafeUserFolderName } from "../utils/storage.js";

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

  // 5. Appliquer les migrations sur la nouvelle base user
  migrateUserDb(dbRelPath);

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

export const login = async ({ username, clientPassword }: LoginInput): Promise<AuthResult> => {
  const profile = await masterDb.profile.findFirst({
    where: { OR: [{ username }, { email: username }] },
  });

  if (!profile) {
    throw new HttpError(401, "No local profile found. Create a profile first.");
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

  await syncMasterProfile(profile.email, {
    lastLoginAt: new Date(),
    role: user.role,
  });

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
 * Synchronise le rôle et les métadonnées du profil central.
 * LocalUser.role reste la source de vérité.
 */
const syncMasterProfile = async (
  email: string,
  data: { role?: Role; lastLoginAt?: Date }
): Promise<void> => {
  try {
    await masterDb.profile.update({
      where: { email },
      data,
    });
  } catch (error) {
    console.error(
      `[AUTH] Échec de synchronisation du profil central pour ${email}. ` +
      `La base utilisateur reste prioritaire.`,
      error
    );
  }
};
/**
 * Persiste le nouveau rôle.
 * LocalUser.role est la source de vérité.
 * Profile.role est uniquement un miroir dans master.db.
 */
export const applyRole = async (
  prisma: UserDb,
  user: LocalUser,
  role: Role
): Promise<LocalUser> => {
  console.info(
    `[AUTH] Rôle mis à jour pour ${user.username} : ${user.role} → ${role}`
  );

  // Mise à jour prioritaire de la base utilisateur
  const updated = await prisma.localUser.update({
    where: { id: user.id },
    data: { role },
  });

  // Synchronisation secondaire du registre central
  await syncMasterProfile(user.email, { role });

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

  const updated = await prisma.localUser.update({
    where: { id: user.id },
    data: {
      ...(name && { name: name.trim() }),
      sync_status: "PENDING_PUSH",
    },
  });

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

// ─── logout ──────────────────────────────────────────────────
// Ferme TOUTES les sessions du profil : tous les JWT déjà émis sont refusés.

export const logout = async (prisma: UserDb, userId: number): Promise<void> => {
  await prisma.localUser.update({
    where: { id: userId },
    data:  { tokenVersion: { increment: 1 } },
  });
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
    // Route PUBLIQUE : ni email ni rôle (visibles par tout le réseau si HOST=true)
    select: {
      id:          true,
      username:    true,
      name:        true,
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
  syncStatus:   user.sync_status,
  createdAt:    user.createdAt,
});
// ─── deleteProfile ──────────────────────────────────────────
// Suppression définitive du profil local, de sa base SQLite et de ses médias.
// Les données non synchronisées nécessitent une confirmation explicite.

export const deleteProfile = async (
  prisma: UserDb,
  email: string,
  {
    currentPassword,
    discardPending = false,
  }: {
    currentPassword: string;
    discardPending?: boolean;
  }
): Promise<{ message: string }> => {
  const normalizedEmail = email.trim().toLowerCase();

  // 1. Vérifier l'utilisateur local et son mot de passe
  const user = await prisma.localUser.findFirst({
    where: { email: normalizedEmail },
  });

  if (!user) {
    throw new HttpError(404, "Local user not found");
  }

  const passwordCheck = await verifyPassword(
    currentPassword,
    user.clientPasswordHash,
    normalizedEmail
  );

  if (!passwordCheck.valid) {
    throw new HttpError(401, "Current password is incorrect");
  }

  // 2. Récupérer le profil dans master.db
  const profile = await masterDb.profile.findUnique({
    where: { email: normalizedEmail },
  });

  if (!profile) {
    throw new HttpError(404, "Profile not found");
  }

  // 3. Vérifier que la base n'est pas utilisée par un autre profil
  const otherProfile = await masterDb.profile.findFirst({
    where: {
      dbPath: profile.dbPath,
      email: { not: normalizedEmail },
    },
  });

  if (otherProfile) {
    throw new HttpError(
      409,
      "This database is shared by another profile. Deletion aborted."
    );
  }

  // 4. Vérifier les données non synchronisées
  const pendingCounts = await Promise.all([
    prisma.localUser.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.grade.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.course.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.section.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.module.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.fileResource.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.folderResource.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.externalUrl.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.assignment.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.assignmentSubmission.count({
      where: { sync_status: { not: "SYNCED" } },
    }),
    prisma.localFile.count({ where: { sync_status: { not: "SYNCED" } } }),
    prisma.calendarEvent.count({ where: { sync_status: { not: "SYNCED" } } }),
  ]);

  const pendingTotal = pendingCounts.reduce((sum, count) => sum + count, 0);

  if (pendingTotal > 0 && !discardPending) {
    throw new HttpError(
      409,
      `Deletion blocked: ${pendingTotal} unsynchronized item(s) found. ` +
      'Send discardPending: true to explicitly confirm their permanent loss.'
    );
  }

  // 5. Résoudre et sécuriser les chemins
  const databaseRoot = path.resolve(env.DATABASE_DIR);
  const databasePath = resolveUserDbPath(profile.dbPath);
  const mediaRoot = path.resolve(databaseRoot, "media");
  const mediaPath = path.resolve(
    mediaRoot,
    getSafeUserFolderName(normalizedEmail)
  );

  const assertInside = (parent: string, target: string): void => {
    const relative = path.relative(parent, target);

    if (
      !relative ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      throw new HttpError(400, "Unsafe storage path. Deletion aborted.");
    }
  };

  assertInside(databaseRoot, databasePath);
  assertInside(mediaRoot, mediaPath);

  // La base doit exister et ne doit pas être un lien symbolique.
  const dbStat = await fs.lstat(databasePath).catch(() => null);

  if (!dbStat || !dbStat.isFile() || dbStat.isSymbolicLink()) {
    throw new HttpError(409, "User database is missing or unsafe. Deletion aborted.");
  }

  // Le répertoire média peut ne pas exister.
  const mediaStat = await fs.lstat(mediaPath).catch(() => null);

  if (mediaStat && (!mediaStat.isDirectory() || mediaStat.isSymbolicLink())) {
    throw new HttpError(409, "User media directory is unsafe. Deletion aborted.");
  }

  // Vérifier que les racines de stockage ne sont pas des liens symboliques.
  const rootStat = await fs.lstat(databaseRoot).catch(() => null);

  if (!rootStat || !rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new HttpError(409, "Database storage directory is unsafe.");
  }

  if (mediaStat) {
    const mediaRootStat = await fs.lstat(mediaRoot).catch(() => null);

    if (
      !mediaRootStat ||
      !mediaRootStat.isDirectory() ||
      mediaRootStat.isSymbolicLink()
    ) {
      throw new HttpError(409, "Media storage directory is unsafe.");
    }
  }

  // 6. Préparer une zone temporaire sur le même volume.
  const quarantine = path.join(
    databaseRoot,
    ".deletion-quarantine",
    randomUUID()
  );

  await fs.mkdir(quarantine, { recursive: true });

  const moved: Array<{ original: string; backup: string }> = [];
  let profileDeleted = false;

  const moveToQuarantine = async (original: string, name: string) => {
    const stat = await fs.lstat(original).catch(() => null);
    if (!stat) return;

    if (stat.isSymbolicLink()) {
      throw new HttpError(409, "Unsafe symbolic link detected.");
    }

    const backup = path.join(quarantine, name);
    await fs.rename(original, backup);
    moved.push({ original, backup });
  };

  try {
    // 7. Fermer la connexion SQLite avant de déplacer les fichiers.
    await disconnectUserDb(normalizedEmail);

    // 8. Déplacer la base et ses fichiers SQLite associés.
    await moveToQuarantine(databasePath, "user.db");
    await moveToQuarantine(`${databasePath}-wal`, "user.db-wal");
    await moveToQuarantine(`${databasePath}-shm`, "user.db-shm");

    // 9. Déplacer les médias de ce profil uniquement.
    if (mediaStat) {
      await moveToQuarantine(mediaPath, "media");
    }

    // 10. Supprimer le profil du registre central.
    await masterDb.profile.delete({
      where: { email: normalizedEmail },
    });

    profileDeleted = true;

    // 11. Supprimer définitivement la zone temporaire.
    await fs.rm(quarantine, { recursive: true, force: true }).catch((error) => {
      console.error(
        "[AUTH] Profile deleted, but quarantine cleanup failed:",
        error
      );
    });

    return { message: "Profile and local data deleted successfully." };
  } catch (error) {
    // Si le profil existe encore dans master.db, restaurer les fichiers.
    if (!profileDeleted) {
      for (const item of [...moved].reverse()) {
        await fs.mkdir(path.dirname(item.original), { recursive: true });
        await fs.rename(item.backup, item.original).catch((restoreError) => {
          console.error("[AUTH] Failed to restore:", item.original, restoreError);
        });
      }

      await fs.rm(quarantine, { recursive: true, force: true }).catch(() => {});
    }

    throw error;
  }
};