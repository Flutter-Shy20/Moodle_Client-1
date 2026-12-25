
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { PrismaLibSql } from "@prisma/adapter-libsql";

import { PrismaClient as MasterPrismaClient } from "../../prisma/master/generated/index.js";
import { PrismaClient as UserPrismaClient } from "../../prisma/user/generated/index.js";

import { env } from "./env.js";

export type MasterDb = MasterPrismaClient;
export type UserDb = UserPrismaClient;

const toLibsqlUrl = (filePath: string): string => {
  const abs = path.resolve(filePath);
  return `file:${abs.replace(/\\/g, "/")}`;
};

/**
 * Résout un chemin de base utilisateur.
 * Les chemins relatifs historiques sont interprétés depuis DATABASE_DIR.
 * Les chemins absolus historiques restent acceptés.
 */
export const resolveUserDbPath = (dbPath: string): string => {
  if (typeof dbPath !== "string" || !dbPath.trim()) {
    throw new Error("Chemin de base utilisateur vide.");
  }

  // Les chemins absolus historiques restent acceptés.
  if (path.isAbsolute(dbPath)) {
    return path.resolve(dbPath);
  }

  // Les chemins relatifs sont toujours résolus depuis
  // la racine du backend, jamais depuis process.cwd().
  return path.resolve(env.BACKEND_ROOT, dbPath);
};

const createMasterClient = (): MasterDb => {
  const dbPath = path.resolve(env.DATABASE_DIR, "master.db");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  return new MasterPrismaClient({
    adapter: new PrismaLibSql({ url: toLibsqlUrl(dbPath) }),
  });
};

const createUserClient = (dbPath: string): UserDb => {
  const absolutePath = resolveUserDbPath(dbPath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });

  return new UserPrismaClient({
    adapter: new PrismaLibSql({ url: toLibsqlUrl(absolutePath) }),
  });
};

let masterInstance: MasterDb | null = null;

const getMasterInstance = (): MasterDb => {
  if (!masterInstance) masterInstance = createMasterClient();
  return masterInstance;
};

export const masterDb: MasterDb = new Proxy({} as MasterDb, {
  get(_, prop) {
    const instance = getMasterInstance();
    const value = Reflect.get(instance, prop);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

const userClients = new Map<string, UserDb>();

const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();

export const getDb = (email: string, dbRelPath?: string | null): UserDb => {
  const key = normalizeEmail(email);
  const cached = userClients.get(key);
  if (cached) return cached;

  const client = createUserClient(dbRelPath ?? buildDbRelPath(key));
  userClients.set(key, client);
  return client;
};

/**
 * Ferme et retire le client Prisma d'un profil.
 * La base SQLite n'est pas supprimée ici.
 */
export const disconnectUserDb = async (email: string): Promise<void> => {
  const key = normalizeEmail(email);
  const client = userClients.get(key);

  if (!client) return;

  await client.$disconnect();
  userClients.delete(key);
};

export const buildDbRelPath = (email: string): string => {
  const normalized = normalizeEmail(email);
  const safeEmail = normalized.replace(/[^a-z0-9]/g, "_");
  const hash = crypto
    .createHash("sha256")
    .update(normalized)
    .digest("hex")
    .slice(0, 8);

  return path
    .join(env.RELATIVE_DATABASE_DIR, `${safeEmail}_${hash}.db`)
    .replace(/\\/g, "/");
};

export const disconnectAll = async (): Promise<void> => {
  const clients = [...userClients.values()];
  userClients.clear();

  await Promise.all(clients.map((client) => client.$disconnect()));

  if (masterInstance) {
    const instance = masterInstance;
    masterInstance = null;
    await instance.$disconnect();
  }
};
