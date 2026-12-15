// src/scripts/migrate-user.ts
// Prépare les bases SQLite avant toute requête : chiffrement (AES-256, libSQL) puis
// migrations Prisma, appliquées dans le processus du serveur (src/db/migrator.ts).
//
// Plus de "npx prisma migrate deploy" par execSync : c'était un processus par profil
// à chaque démarrage, impossible sur une base chiffrée, et un profil en échec restait
// servi. Désormais un profil en échec est BLOQUÉ (503) jusqu'à correction.
//
// Pour CRÉER une migration, rien ne change : npm run db:migrate:user (prisma migrate dev).

import path from "path";
import { fileURLToPath } from "url";
import { errorMessage } from "../utils/errors.js";
import { applyMigrations } from "../db/migrator.js";
import { ensureEncrypted, profileDbId, type EncryptionOutcome } from "../db/sqliteFile.js";
import { blockProfile, unblockProfile } from "../db/profileHealth.js";
import { resolveDbPath, MASTER_DB_ID, masterDbPath } from "../config/db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../.."); // racine du backend
const USER_MIGRATIONS = path.join(ROOT, "prisma/user/migrations");
const MASTER_MIGRATIONS = path.join(ROOT, "prisma/master/migrations");

export interface PrepareResult {
  encryption: EncryptionOutcome;
  applied: string[];
}

const prepareDb = async (absPath: string, dbId: string, migrationsDir: string): Promise<PrepareResult> => {
  const { client, outcome } = await ensureEncrypted(absPath, dbId);
  try {
    // WAL : la synchro peut écrire pendant que l'API lit (réglage persistant dans le fichier)
    await client.execute("PRAGMA journal_mode=WAL");
    const applied = await applyMigrations(client, migrationsDir);
    return { encryption: outcome, applied };
  } finally {
    client.close();
  }
};

/**
 * Chiffre (si besoin) et migre la base d'un profil.
 * @param dbRelPath - chemin RELATIF stocké dans master.db ("data/alice_x_fr_1a2b3c4d.db")
 * @param email     - email du profil (sert à dériver la clé de la base)
 * @throws Error si la base ne peut pas être préparée
 */
export const migrateUserDb = async (dbRelPath: string, email: string): Promise<PrepareResult> => {
  try {
    return await prepareDb(resolveDbPath(dbRelPath), profileDbId(email), USER_MIGRATIONS);
  } catch (err) {
    throw new Error(`Database preparation failed for ${path.basename(dbRelPath)}: ${errorMessage(err)}`);
  }
};

/**
 * Chiffre (si besoin) et migre master.db (registre des profils).
 * @throws Error si la migration échoue (le serveur ne peut pas fonctionner sans master.db)
 */
export const migrateMasterDb = async (): Promise<PrepareResult> => {
  try {
    return await prepareDb(masterDbPath(), MASTER_DB_ID, MASTER_MIGRATIONS);
  } catch (err) {
    throw new Error(`Database preparation failed for master.db: ${errorMessage(err)}`);
  }
};

/**
 * Prépare TOUTES les bases de profils au démarrage.
 * Un profil en échec est journalisé et bloqué (503 au login et sur l'API) ; les autres
 * continuent normalement.
 */
export const migrateAllUserDbs = async (
  profiles: { email: string; dbPath: string }[]
): Promise<{ migrated: number; encrypted: number; failed: string[] }> => {
  const failed: string[] = [];
  let encrypted = 0;
  for (const profile of profiles) {
    try {
      const result = await migrateUserDb(profile.dbPath, profile.email);
      if (result.encryption === "encrypted" || result.encryption === "rekeyed") encrypted++;
      unblockProfile(profile.email);
    } catch (err) {
      failed.push(profile.dbPath);
      blockProfile(profile.email, errorMessage(err));
      console.error(`[MIGRATION] ${errorMessage(err)} → profile blocked until fixed`);
    }
  }
  return { migrated: profiles.length - failed.length, encrypted, failed };
};
