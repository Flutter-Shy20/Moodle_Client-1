import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@libsql/client";
import { env } from "../../src/config/env.js";
import { masterDb, getDb, buildDbRelPath, type UserDb } from "../../src/config/db.js";
import { signJwt } from "../../src/utils/jwt.js";
import { hashPassword } from "../../src/utils/password.js";
import { encryptSecret } from "../../src/utils/secretBox.js";
import type { Role } from "../../src/types/auth.js";

const PRISMA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../prisma");

/** Sécurité : on ne touche JAMAIS à une base hors du dossier temporaire de test. */
const assertTestDir = (target: string): void => {
  const inTestDir = path.resolve(target).startsWith(path.resolve(env.DATABASE_DIR));
  if (!env.isTest || !inTestDir || !path.basename(env.DATABASE_DIR).startsWith("moodle-client-test-")) {
    throw new Error(`Refusing to touch a database outside the test directory: ${target}`);
  }
};

/** Applique les migration.sql dans l'ordre (les noms de dossiers sont horodatés). */
const applySqlMigrations = async (dbFile: string, migrationsDir: string): Promise<void> => {
  assertTestDir(dbFile);
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });
  const dirs = fs
    .readdirSync(migrationsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const client = createClient({ url: `file:${dbFile.replace(/\\/g, "/")}` });
  try {
    for (const dir of dirs) {
      const sql = fs.readFileSync(path.join(migrationsDir, dir, "migration.sql"), "utf8");
      await client.executeMultiple(sql);
    }
  } finally {
    client.close();
  }
};

let masterReady = false;
export const initTestDb = async (): Promise<void> => {
  if (masterReady) return;
  await applySqlMigrations(path.join(env.DATABASE_DIR, "master.db"), path.join(PRISMA_DIR, "master/migrations"));
  masterReady = true;
};

export interface TestProfile {
  id: number;
  email: string;
  username: string;
  password: string;
  role: Role;
  dbPath: string;
  tokenVersion: number;
  token: string;
}

let counter = 0;

export const createTestProfile = async (
  opts: { role?: Role; password?: string } = {},
): Promise<TestProfile> => {
  await initTestDb();
  const n = ++counter;
  const email = `user${n}@example.com`;
  const username = `user${n}`;
  const password = opts.password ?? "Password-123";
  const role: Role = opts.role ?? "STUDENT";
  const dbPath = buildDbRelPath(email);

  await applySqlMigrations(path.resolve(dbPath), path.join(PRISMA_DIR, "user/migrations"));
  await masterDb.profile.create({ data: { email, username, name: `User ${n}`, role, dbPath } });

  const localUser = await getDb(email, dbPath).localUser.create({
    data: {
      email,
      username,
      name: `User ${n}`,
      role,
      clientPasswordHash: await hashPassword(password, email),
      moodleToken: encryptSecret("test-moodle-token"),
      moodleUserId: 1000 + n,
      server_id: 1000 + n,
      sync_status: "SYNCED",
    },
  });

  const token = signJwt({ id: localUser.id, email, username, role }, localUser.tokenVersion);
  return { id: localUser.id, email, username, password, role, dbPath, tokenVersion: localUser.tokenVersion, token };
};

export const authHeader = (p: Pick<TestProfile, "token">): { Authorization: string } => ({
  Authorization: `Bearer ${p.token}`,
});

/** JWT valide pour ce profil, avec des valeurs imposées (pour tester un JWT « menteur »). */
export const signTokenFor = (
  p: TestProfile,
  overrides: Partial<{ role: Role; tokenVersion: number }> = {},
): string =>
  signJwt(
    { id: p.id, email: p.email, username: p.username, role: overrides.role ?? p.role },
    overrides.tokenVersion ?? p.tokenVersion,
  );

/** Client Prisma de la base d'un profil de test (pour modifier ou lire des données). */
export const dbOf = (p: TestProfile): UserDb => getDb(p.email, p.dbPath);