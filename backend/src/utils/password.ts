// src/utils/password.ts
// ─────────────────────────────────────────────────────────────
// MOT DE PASSE LOCAL : hash + sel + AES
// ─────────────────────────────────────────────────────────────
//   1. argon2id hache le mot de passe (le sel aléatoire est inclus dans le hash) ;
//   2. ce hash est chiffré en AES-256-GCM avec la sous-clé "password" du trousseau.
//
// Format stocké (colonne LocalUser.clientPasswordHash) :
//   "pw:<id de clé>:<iv base64>:<tag base64>:<hash chiffré base64>"
//
// Donnée associée GCM = "local-user:<email>" : un hash copié d'un profil vers un
// autre ne se déchiffre pas (le login échoue).
//
// Anciens formats, encore acceptés à la vérification puis remplacés (needsRehash) :
//   - hash bcrypt en clair "$2b$..." (avant cette étape) ;
//   - "pw:" contenant un hash bcrypt (après la migration du démarrage) ;
//   - "pw:" chiffré avec une ancienne clé (rotation) ou des paramètres argon2 dépassés.
//
// On ne chiffre jamais le mot de passe lui-même, seulement son hash.

import crypto from "crypto";
import argon2 from "argon2";
import bcrypt from "bcrypt";
import { getActiveKeyId, getActiveSubKey, getSubKey } from "../config/keys.js";

const PURPOSE = "password";
const PREFIX = "pw:";

/** Paramètres argon2id : minimum recommandé par l'OWASP (19 Mio, 2 passes, 1 fil) */
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456, // Kio
  timeCost: 2,
  parallelism: 1,
} as const;

const aadFor = (email: string): Buffer =>
  Buffer.from(`local-user:${email.trim().toLowerCase()}`, "utf8");

// ─── Chiffrement du hash ─────────────────────────────────────

/** Chiffre un hash (argon2id ou ancien bcrypt) avec la clé active. */
export const sealHash = (hash: string, email: string): string => {
  const { id, key } = getActiveSubKey(PURPOSE);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aadFor(email));
  const enc = Buffer.concat([cipher.update(hash, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${id}:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
};

/** true si la valeur est déjà au format chiffré "pw:" */
export const isSealed = (stored: string | null | undefined): boolean =>
  !!stored && stored.startsWith(PREFIX);

interface Opened {
  hash: string;
  keyId: string | null; // null = hash stocké en clair (ancien format)
}

/**
 * Déchiffre une valeur stockée. Retourne null si elle est illisible :
 * clé retirée du trousseau, valeur altérée, ou hash copié depuis un autre profil.
 */
const openHash = (stored: string, email: string): Opened | null => {
  if (!isSealed(stored)) return { hash: stored, keyId: null };

  const [keyId, ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(":");
  if (!keyId || !ivB64 || !tagB64 || !dataB64) return null;

  const key = getSubKey(PURPOSE, keyId);
  if (!key) {
    console.error(`[PASSWORD] Clé "${keyId}" absente du trousseau : mot de passe illisible`);
    return null;
  }
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
    decipher.setAAD(aadFor(email));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    const hash = Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
    return { hash, keyId };
  } catch {
    return null;
  }
};

// ─── API publique ────────────────────────────────────────────

/** Valeur à stocker pour un nouveau mot de passe : argon2id puis AES-256-GCM. */
export const hashPassword = async (plain: string, email: string): Promise<string> =>
  sealHash(await argon2.hash(plain, ARGON2_OPTIONS), email);

export interface VerifyResult {
  valid: boolean;
  /** true si le mot de passe est bon mais stocké dans un format à remplacer */
  needsRehash: boolean;
}

/**
 * Vérifie un mot de passe contre la valeur stockée.
 * Si valid && needsRehash : appeler hashPassword() et enregistrer le résultat.
 */
export const verifyPassword = async (
  plain: string,
  stored: string | null | undefined,
  email: string
): Promise<VerifyResult> => {
  const invalid: VerifyResult = { valid: false, needsRehash: false };
  if (!stored) return invalid;

  const opened = openHash(stored, email);
  if (!opened) return invalid;
  const { hash, keyId } = opened;

  if (hash.startsWith("$argon2")) {
    const valid = await argon2.verify(hash, plain).catch(() => false);
    if (!valid) return invalid;
    const outdated =
      keyId !== getActiveKeyId() || argon2.needsRehash(hash, ARGON2_OPTIONS);
    return { valid: true, needsRehash: outdated };
  }

  if (/^\$2[aby]\$/.test(hash)) {
    // Ancien hash bcrypt : toujours à convertir en argon2id après un login réussi
    const valid = await bcrypt.compare(plain, hash).catch(() => false);
    return valid ? { valid: true, needsRehash: true } : invalid;
  }

  return invalid; // format inconnu
};
