// src/config/keys.ts
// ─────────────────────────────────────────────────────────────
// TROUSSEAU DE CLÉS — seul module qui lit des clés de chiffrement.
//
//   ENCRYPTION_KEYS = "v1:<base64 de 32 octets>[,v2:<base64>...]"
//   ACTIVE_KEY_ID   = "v1"   (clé utilisée pour chiffrer ; les autres ne servent qu'à déchiffrer)
//
// Chaque usage (token Moodle, mot de passe, base d'un profil, médias...) reçoit une
// SOUS-CLÉ dérivée de la clé maître par HKDF + un nom d'usage : une même clé maître
// ne sert jamais directement à deux choses.
//
// Le module est évalué au démarrage : toute erreur de configuration lève ici.
// Aucun message d'erreur ne contient de matériel de clé.
// ─────────────────────────────────────────────────────────────

import crypto from "crypto";
import { env } from "./env.js";

const KEY_BYTES = 32;
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/; // pas de ":" ni "," : ils servent de séparateurs
// 32 octets en base64 standard = 43 caractères + "="
const KEY_B64_PATTERN = /^[A-Za-z0-9+/]{43}=$/;
const HKDF_SALT = "moodle-client:keyring:v1";

const GENERATE_HINT =
  `Generate a key with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`;

// ─── Lecture et validation (au chargement du module) ─────────

const parseKeys = (raw: string): Map<string, Buffer> => {
  const keys = new Map<string, Buffer>();
  const entries = raw.split(",").map((e) => e.trim()).filter(Boolean);

  if (entries.length === 0) {
    throw new Error(`ENCRYPTION_KEYS is empty. Expected "v1:<base64 key>". ${GENERATE_HINT}`);
  }

  for (const entry of entries) {
    const sep = entry.indexOf(":");
    const id = sep === -1 ? "" : entry.slice(0, sep);
    const b64 = sep === -1 ? "" : entry.slice(sep + 1);

    if (!KEY_ID_PATTERN.test(id)) {
      throw new Error(
        `ENCRYPTION_KEYS: invalid entry (expected "<id>:<base64>", id = letters, digits, "-" or "_", max 32).`
      );
    }
    if (keys.has(id)) {
      throw new Error(`ENCRYPTION_KEYS: duplicate key id "${id}".`);
    }
    if (!KEY_B64_PATTERN.test(b64)) {
      throw new Error(
        `ENCRYPTION_KEYS: key "${id}" is not valid base64 of exactly ${KEY_BYTES} bytes. ${GENERATE_HINT}`
      );
    }
    const key = Buffer.from(b64, "base64");
    if (key.length !== KEY_BYTES) {
      throw new Error(`ENCRYPTION_KEYS: key "${id}" must decode to exactly ${KEY_BYTES} bytes.`);
    }
    keys.set(id, key);
  }
  return keys;
};

const MASTER_KEYS = parseKeys(env.ENCRYPTION_KEYS);
const ACTIVE_KEY_ID = env.ACTIVE_KEY_ID.trim();

if (!MASTER_KEYS.has(ACTIVE_KEY_ID)) {
  throw new Error(
    `ACTIVE_KEY_ID "${ACTIVE_KEY_ID}" does not match any key id in ENCRYPTION_KEYS ` +
      `(available: ${[...MASTER_KEYS.keys()].join(", ")}).`
  );
}

// ─── Services du trousseau ───────────────────────────────────

/** Identifiant de la clé utilisée pour chiffrer les nouvelles valeurs. */
export const getActiveKeyId = (): string => ACTIVE_KEY_ID;

/** Identifiants de toutes les clés du trousseau (la clé active en premier). */
export const listKeyIds = (): string[] => [
  ACTIVE_KEY_ID,
  ...[...MASTER_KEYS.keys()].filter((id) => id !== ACTIVE_KEY_ID),
];

/** true si une clé maître porte cet identifiant (sert à savoir si une valeur est encore lisible). */
export const hasKey = (keyId: string): boolean => MASTER_KEYS.has(keyId);

const subKeyCache = new Map<string, Buffer>();

/**
 * Sous-clé de 32 octets pour un usage donné ("moodle-token", "password",
 * "db:<profil>", "media:<profil>"...), dérivée de la clé maître `keyId` (défaut : clé active).
 * Retourne null si cette clé n'est plus dans le trousseau.
 */
export const getSubKey = (purpose: string, keyId: string = ACTIVE_KEY_ID): Buffer | null => {
  const master = MASTER_KEYS.get(keyId);
  if (!master) return null;

  const cacheKey = `${keyId}\u0000${purpose}`;
  let sub = subKeyCache.get(cacheKey);
  if (!sub) {
    sub = Buffer.from(crypto.hkdfSync("sha256", master, HKDF_SALT, purpose, KEY_BYTES));
    subKeyCache.set(cacheKey, sub);
  }
  return sub;
};

/** Clé active + son identifiant, pour chiffrer : { id, key } où key = sous-clé de l'usage. */
export const getActiveSubKey = (purpose: string): { id: string; key: Buffer } => ({
  id: ACTIVE_KEY_ID,
  key: getSubKey(purpose, ACTIVE_KEY_ID) as Buffer,
});

// ─── Ancienne clé enc:v1: (lecture seule, période de transition) ───
// L'ancien format ne portait pas d'identifiant de clé : on reproduit son calcul à
// l'identique pour pouvoir relire les tokens existants, puis les rechiffrer en v2.
// À supprimer (avec TOKEN_ENCRYPTION_KEY) quand plus aucun profil n'a de enc:v1:.

let legacyV1Key: Buffer | undefined;
export const getLegacyV1Key = (): Buffer => {
  legacyV1Key ??= env.TOKEN_ENCRYPTION_KEY
    ? crypto.createHash("sha256").update(env.TOKEN_ENCRYPTION_KEY).digest()
    : Buffer.from(
        crypto.hkdfSync("sha256", env.JWT_SECRET, "moodle-client", "moodle-token-encryption", KEY_BYTES)
      );
  return legacyV1Key;
};
