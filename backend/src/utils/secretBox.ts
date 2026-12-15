// src/utils/secretBox.ts
// Chiffrement symétrique des secrets stockés en base locale (ex : token Moodle).
// AES-256-GCM, clés fournies par le trousseau (config/keys.ts).
//
// Formats :
//   enc:v2:<id clé>:<iv b64>:<tag b64>:<chiffré b64>   ← écrit aujourd'hui
//   enc:v1:<iv b64>:<tag b64>:<chiffré b64>            ← ancien, lecture seule
//   (sans préfixe "enc:")                              ← ancien token en clair, lisible
// Toute valeur qui n'est pas en v2 avec la clé active doit être rechiffrée au login
// (voir needsReencrypt).

import crypto from "crypto";
import { getActiveSubKey, getLegacyV1Key, getSubKey } from "../config/keys.js";

const PREFIX_V1 = "enc:v1:";
const PREFIX_V2 = "enc:v2:";
const PURPOSE = "moodle-token";

export const isEncrypted = (value: string): boolean =>
  value.startsWith(PREFIX_V1) || value.startsWith(PREFIX_V2);

export const encryptSecret = (plain: string): string => {
  const { id, key } = getActiveSubKey(PURPOSE);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX_V2}${id}:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
};

const decryptWith = (key: Buffer, ivB64: string, tagB64: string, dataB64: string): string => {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]).toString("utf8");
};

/**
 * Déchiffre une valeur stockée. Retourne null si elle est vide ou illisible
 * (clé retirée, donnée corrompue) : l'utilisateur devra renouveler son token Moodle.
 */
export const decryptSecret = (stored: string | null | undefined): string | null => {
  if (!stored) return null;
  try {
    if (stored.startsWith(PREFIX_V2)) {
      const [keyId, iv, tag, data] = stored.slice(PREFIX_V2.length).split(":");
      if (!keyId || !iv || !tag || !data) return null;
      const key = getSubKey(PURPOSE, keyId);
      return key ? decryptWith(key, iv, tag, data) : null;
    }
    if (stored.startsWith(PREFIX_V1)) {
      const [iv, tag, data] = stored.slice(PREFIX_V1.length).split(":");
      if (!iv || !tag || !data) return null;
      return decryptWith(getLegacyV1Key(), iv, tag, data);
    }
    return stored; // ancien format en clair
  } catch {
    return null;
  }
};

/**
 * true si la valeur n'est pas en enc:v2: avec la clé ACTIVE
 * (clair, enc:v1:, ou v2 chiffrée avec une ancienne clé) → à rechiffrer au login.
 */
export const needsReencrypt = (stored: string): boolean =>
  !stored.startsWith(`${PREFIX_V2}${getActiveSubKey(PURPOSE).id}:`);
