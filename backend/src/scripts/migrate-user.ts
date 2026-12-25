// src/scripts/migrate-user.ts
// Applique les migrations du schéma user sur une base SQLite nouvellement créée.
// Appelé par createProfile() avant toute écriture en base.
//
// Utilise "prisma migrate deploy" :
//   - Applique les migrations existantes dans prisma/user/migrations/
//   - Ne crée pas de nouvelle migration (contrairement à migrate dev)
//   - Ne pose pas de questions interactives
//
// cross-env n'est pas utilisé ici — on passe les variables via env: {} de execSync,
// ce qui fonctionne sur tous les OS sans passer par le shell.

import { execSync } from "child_process";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { errorMessage } from "../utils/errors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../.."); // racine du projet

/**
 * Applique les migrations user sur une nouvelle base SQLite.
 *
 * @param dbRelPath - chemin RELATIF de la base : "data/alice_universite_fr.db"
 *                    Relatif à la racine du projet.
 * @throws Error si la migration échoue
 */
export const migrateUserDb = (dbRelPath: string): void => {
  // Résoudre en chemin absolu pour execSync
  const dbAbsPath = path.isAbsolute(dbRelPath)
  ? path.resolve(dbRelPath)
  : path.resolve(ROOT, dbRelPath);

  // Créer le dossier data/ si nécessaire (sans URL, juste le chemin FS)
  const dbDir = path.dirname(dbAbsPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // URL libsql pour Prisma : "file:" + chemin absolu avec slashes avant
  const dbUrl = "file:" + dbAbsPath.replace(/\\/g, "/");

  try {
    execSync("npx prisma migrate deploy", {
      cwd: ROOT,
      env: {
        ...process.env,
        PRISMA_TARGET:         "user",
        USER_MIGRATION_DB_URL: dbUrl,
      },
      stdio: "pipe",
    });
  } catch (err) {
    // execSync attache la sortie du processus à l'erreur
    const { stderr, stdout } = err as { stderr?: Buffer; stdout?: Buffer };
    const errOutput = stderr?.toString() ?? "";
    const stdOutput = stdout?.toString() ?? "";
    throw new Error(
      `Migration failed for ${path.basename(dbRelPath)}:\n${errOutput || stdOutput || errorMessage(err)}`
    );
  }
};
/**
 * Applique les migrations en attente sur master.db (registre des profils).
 * Sur un clone neuf, master.db n'a aucune table : sans ça → "no such table: Profile".
 * @throws Error si la migration échoue (le serveur ne peut pas fonctionner sans master.db)
 */
export const migrateMasterDb = (): void => {
  try {
    execSync("npx prisma migrate deploy", {
      cwd: ROOT,
      env: { ...process.env, PRISMA_TARGET: "master" },
      stdio: "pipe",
    });
  } catch (err) {
    const { stderr, stdout } = err as { stderr?: Buffer; stdout?: Buffer };
    throw new Error(
      `Migration failed for master.db:\n${stderr?.toString() || stdout?.toString() || errorMessage(err)}`
    );
  }
};


/**
 * Applique les migrations en attente sur toutes les bases utilisateur.
 *
 * Une erreur sur une base est conservée dans le rapport.
 * Le serveur décidera ensuite s'il peut démarrer.
 */
export interface UserMigrationResult {
  succeeded: number;
  failed: Array<{
    dbPath: string;
    error: string;
  }>;
}

export const migrateAllUserDbs = (
  dbRelPaths: string[]
): UserMigrationResult => {
  let succeeded = 0;

  const failed: UserMigrationResult["failed"] = [];

  for (const dbRelPath of dbRelPaths) {
    try {
      migrateUserDb(dbRelPath);
      succeeded++;

      console.info(`[MIGRATION] OK: ${dbRelPath}`);
    } catch (err) {
      const message = errorMessage(err);

      failed.push({
        dbPath: dbRelPath,
        error: message,
      });

      console.error(
        `[MIGRATION] FAILED: ${dbRelPath}\n${message}`
      );
    }
  }

  return {
    succeeded,
    failed,
  };
};
