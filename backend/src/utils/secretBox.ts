// src/utils/secretBox.ts
// Chiffrement symétrique des secrets stockés en base locale (ex : token Moodle).
// AES-256-GCM, clé issue de TOKEN_ENCRYPTION_KEY (ou dérivée de JWT_SECRET via HKDF
// si TOKEN_ENCRYPTION_KEY n'est pas défini).
//
// Format stocké : "enc:v1:<iv base64>:<tag base64>:<chiffré base64>"
// Une valeur sans préfixe "enc:" est considérée comme un ancien token en clair :
// elle reste lisible (compatibilité) et est rechiffrée au prochain login.

import crypto from "crypto";
import { env } from "../config/env.js";

const PREFIX = "enc:v1:";

const deriveKey = (): Buffer => {
  if (env.TOKEN_ENCRYPTION_KEY) {
    // Clé fournie : on la normalise en 32 octets
    return crypto.createHash("sha256").update(env.TOKEN_ENCRYPTION_KEY).digest();
  }
  return Buffer.from(
    crypto.hkdfSync("sha256", env.JWT_SECRET, "moodle-client", "moodle-token-encryption", 32)
  );
};

let _key: Buffer | null = null;
const key = (): Buffer => (_key ??= deriveKey());

export const isEncrypted = (value: string): boolean => value.startsWith(PREFIX);

export const encryptSecret = (plain: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
};

/**
 * Déchiffre une valeur stockée. Retourne null si elle est vide ou illisible
 * (clé changée, donnée corrompue) : l'utilisateur devra renouveler son token Moodle.
 */
export const decryptSecret = (stored: string | null | undefined): string | null => {
  if (!stored) return null;
  if (!isEncrypted(stored)) return stored; // ancien format en clair
  try {
    const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(":");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(ivB64, "base64"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataB64, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    return null;
  }
};
