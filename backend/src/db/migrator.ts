// src/db/migrator.ts
// ─────────────────────────────────────────────────────────────
// MIGRATIONS PRISMA APPLIQUÉES SANS LE CLI
//
// Avant : "npx prisma migrate deploy" lancé par execSync, une fois par profil, à chaque
// démarrage. Lent (un processus npx par base), dépendant de npx à l'exécution, et
// impossible sur une base chiffrée (le moteur du CLI ne connaît pas la clé).
//
// Ici : on lit les mêmes dossiers prisma/<cible>/migrations/<nom>/migration.sql et on
// tient la même table _prisma_migrations que le CLI (même schéma, même checksum
// SHA-256, dates en millisecondes). Une base déjà migrée par le CLI est donc reconnue
// telle quelle, et "prisma migrate dev" reste l'outil pour CRÉER une migration.
//
// Chaque migration est appliquée dans UNE transaction avec son enregistrement :
// soit tout passe, soit rien n'est écrit. Les clés étrangères sont vérifiées avant
// le COMMIT (PRAGMA foreign_key_check).
// ─────────────────────────────────────────────────────────────

import fs from "fs";
import path from "path";
import crypto from "crypto";
import type { Client } from "@libsql/client";

const MIGRATIONS_TABLE_SQL = `CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id"                    TEXT PRIMARY KEY NOT NULL,
    "checksum"              TEXT NOT NULL,
    "finished_at"           DATETIME,
    "migration_name"        TEXT NOT NULL,
    "logs"                  TEXT,
    "rolled_back_at"        DATETIME,
    "started_at"            DATETIME NOT NULL DEFAULT current_timestamp,
    "applied_steps_count"   INTEGER UNSIGNED NOT NULL DEFAULT 0
)`;

interface MigrationFile {
  name: string;
  sql: string;
  checksum: string;
}

/** Migrations du dossier, dans l'ordre (le nom commence par un horodatage) */
const readMigrations = (migrationsDir: string): MigrationFile[] =>
  fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(migrationsDir, d.name, "migration.sql")))
    .map((d) => d.name)
    .sort()
    .map((name) => {
      const sql = fs.readFileSync(path.join(migrationsDir, name, "migration.sql"));
      return {
        name,
        sql: sql.toString("utf8"),
        checksum: crypto.createHash("sha256").update(sql).digest("hex"),
      };
    });

/**
 * Applique les migrations manquantes sur une base ouverte.
 * @returns les noms des migrations appliquées pendant cet appel
 * @throws si une migration échoue (rien n'est écrit pour elle) ou si une migration
 *         précédente est restée en échec dans _prisma_migrations
 */
export const applyMigrations = async (client: Client, migrationsDir: string): Promise<string[]> => {
  await client.execute(MIGRATIONS_TABLE_SQL);

  const rows = (
    await client.execute(
      'SELECT "migration_name", "checksum", "finished_at", "rolled_back_at" FROM "_prisma_migrations"'
    )
  ).rows;

  const failed = rows.find((r) => r.finished_at === null && r.rolled_back_at === null);
  if (failed) {
    throw new Error(
      `Migration "${String(failed.migration_name)}" previously failed on this database. ` +
        `Fix the database, then delete its row from _prisma_migrations.`
    );
  }

  const done = new Map<string, string>();
  for (const r of rows) {
    if (r.finished_at !== null && r.rolled_back_at === null) {
      done.set(String(r.migration_name), String(r.checksum));
    }
  }

  const applied: string[] = [];
  for (const migration of readMigrations(migrationsDir)) {
    const knownChecksum = done.get(migration.name);
    if (knownChecksum !== undefined) {
      if (knownChecksum !== migration.checksum) {
        console.warn(`[MIGRATION] ${migration.name} was modified after being applied (checksum differs).`);
      }
      continue;
    }

    // PRAGMA foreign_keys est sans effet dans une transaction : on le coupe AVANT,
    // sur la connexion que la transaction va reprendre. Sinon, recréer une table
    // (DROP TABLE) déclencherait les ON DELETE CASCADE des tables liées.
    await client.execute("PRAGMA foreign_keys=OFF");
    const tx = await client.transaction("write");
    const startedAt = Date.now();
    try {
      await tx.executeMultiple(migration.sql);

      const violations = await tx.execute("PRAGMA foreign_key_check");
      if (violations.rows.length > 0) {
        const tables = [...new Set(violations.rows.map((v) => String(v.table)))].join(", ");
        throw new Error(`foreign key violations after migration in: ${tables}`);
      }

      await tx.execute({
        sql: `INSERT INTO "_prisma_migrations"
                ("id", "checksum", "migration_name", "started_at", "finished_at", "applied_steps_count")
              VALUES (?, ?, ?, ?, ?, 1)`,
        args: [crypto.randomUUID(), migration.checksum, migration.name, startedAt, Date.now()],
      });
      await tx.commit();
      applied.push(migration.name);
    } catch (err) {
      await tx.rollback().catch(() => undefined);
      throw new Error(`Migration ${migration.name} failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      tx.close();
    }
  }
  return applied;
};
