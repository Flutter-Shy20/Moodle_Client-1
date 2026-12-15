// src/db/sqliteFile.ts
// ─────────────────────────────────────────────────────────────
// FICHIERS SQLITE CHIFFRÉS (AES-256, libSQL)
//
// Chaque base est chiffrée page par page par libSQL (option encryptionKey, chiffre
// AES-256-CBC de SQLite3 Multiple Ciphers). Sans la clé, le fichier est illisible :
// copier le dossier data/ ne donne plus accès aux notes, copies ni emails.
//
// Clé d'une base = sous-clé du trousseau (config/keys.ts) :
//   master.db         → getSubKey("db:master")
//   base d'un profil  → getSubKey("db:<email du profil en minuscules>")
// La clé n'est jamais écrite sur le disque : elle est recalculée depuis ENCRYPTION_KEYS.
//
// ensureEncrypted() est appelé au démarrage (et à la création d'un profil). Il :
//   - crée la base chiffrée si le fichier n'existe pas ;
//   - chiffre une base encore EN CLAIR (installations antérieures) ;
//   - rechiffre avec la clé active une base chiffrée avec une ancienne clé (rotation).
// ─────────────────────────────────────────────────────────────

import fs from "fs";
import path from "path";
import { createClient, type Client } from "@libsql/client";
import { getActiveKeyId, getSubKey, listKeyIds } from "../config/keys.js";

/** Attente maximale quand une autre connexion écrit (synchro pendant une requête API) */
export const BUSY_TIMEOUT_MS = 5000;

/** Identifiant stable d'une base de profil pour la dérivation de clé */
export const profileDbId = (email: string): string => email.trim().toLowerCase();

/**
 * Clé libSQL (64 caractères hex = 32 octets) de la base `dbId`, dérivée de la clé maître
 * `keyId` (défaut : clé active). null si cette clé n'est plus dans le trousseau.
 */
export const dbKeyFor = (dbId: string, keyId: string = getActiveKeyId()): string | null =>
  getSubKey(`db:${dbId}`, keyId)?.toString("hex") ?? null;

/**
 * URL libsql : "file:" + chemin absolu avec slashes avant (Windows : "file:C:/...").
 * Pas de triple slash, pas d'encodage des espaces.
 */
export const toLibsqlUrl = (filePath: string): string =>
  `file:${path.resolve(filePath).replace(/\\/g, "/")}`;

/** Ouvre un client libSQL brut (hors Prisma) sur un fichier, chiffré si `key` est fourni */
export const openSqlite = (absPath: string, key?: string | null): Client =>
  createClient({ url: toLibsqlUrl(absPath), ...(key ? { encryptionKey: key } : {}) });

/** Ouvre et lit le schéma : null si la clé ne correspond pas (SQLITE_NOTADB) */
const tryOpen = async (absPath: string, key: string | null): Promise<Client | null> => {
  let client: Client | null = null;
  try {
    client = openSqlite(absPath, key);
    await client.execute("SELECT count(*) FROM sqlite_master");
    return client;
  } catch {
    client?.close();
    return null;
  }
};

/**
 * Change la clé d'une base ouverte (en clair → chiffrée, ou ancienne clé → clé active).
 * SQLite3MC refuse le rekey en mode WAL : on repasse en DELETE le temps de l'opération.
 * `newKey` est toujours de l'hexadécimal produit par dbKeyFor (pas d'injection possible).
 */
const rekey = async (client: Client, newKey: string): Promise<void> => {
  if (!/^[0-9a-f]{64}$/.test(newKey)) throw new Error("Invalid database key format");
  try {
    await client.execute("PRAGMA wal_checkpoint(TRUNCATE)");
    await client.execute("PRAGMA journal_mode=DELETE");
    await client.execute(`PRAGMA rekey='${newKey}'`);
    await client.execute("PRAGMA journal_mode=WAL");
  } catch (err) {
    if (String(err).includes("SQLITE_BUSY")) {
      throw new Error(
        "database is in use by another process (is another server instance still running?). " +
          "Stop it and restart: encryption will be retried."
      );
    }
    throw err;
  }
};

export type EncryptionOutcome =
  | "created"    // nouveau fichier, chiffré dès le départ
  | "ok"         // déjà chiffré avec la clé active
  | "encrypted"  // était en clair, maintenant chiffré
  | "rekeyed";   // était chiffré avec une ancienne clé, rechiffré avec la clé active

/**
 * Garantit que le fichier `absPath` est une base chiffrée avec la clé active de `dbId`,
 * et renvoie un client libSQL ouvert dessus (à fermer par l'appelant).
 * Lève une erreur si la base est illisible (clé retirée du trousseau, fichier corrompu).
 */
export const ensureEncrypted = async (
  absPath: string,
  dbId: string
): Promise<{ client: Client; outcome: EncryptionOutcome }> => {
  const activeKey = dbKeyFor(dbId) as string;

  const exists = fs.existsSync(absPath) && fs.statSync(absPath).size > 0;
  if (!exists) {
    fs.mkdirSync(path.dirname(absPath), { recursive: true });
    const client = openSqlite(absPath, activeKey);
    await client.execute("PRAGMA journal_mode=WAL");
    return { client, outcome: "created" };
  }

  // 1. Cas normal : déjà chiffrée avec la clé active
  const current = await tryOpen(absPath, activeKey);
  if (current) return { client: current, outcome: "ok" };

  // 2. Rotation : chiffrée avec une autre clé encore présente dans ENCRYPTION_KEYS
  for (const keyId of listKeyIds().slice(1)) {
    const old = await tryOpen(absPath, dbKeyFor(dbId, keyId));
    if (old) {
      await rekey(old, activeKey);
      old.close();
      return { client: openSqlite(absPath, activeKey), outcome: "rekeyed" };
    }
  }

  // 3. Base créée avant le chiffrement : encore en clair
  const plain = await tryOpen(absPath, null);
  if (plain) {
    await rekey(plain, activeKey);
    plain.close();
    return { client: openSqlite(absPath, activeKey), outcome: "encrypted" };
  }

  throw new Error(
    `${path.basename(absPath)} cannot be decrypted with any key of ENCRYPTION_KEYS ` +
      `(key removed too early, or file corrupted).`
  );
};
