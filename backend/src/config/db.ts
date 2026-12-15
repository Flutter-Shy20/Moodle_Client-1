// src/config/db.ts
// Pattern identique à ecom-client : new PrismaLibSql({ url }) directement.
//
// Règle URL libsql sur Windows :
//   Accepté  : "file:C:/Users/.../data/master.db"   (chemin absolu, slashes avant)
//   Refusé   : "file:///C:/..."                      (triple slash → double lettre de lecteur)
//   Refusé   : chemins avec espaces encodés %20      (décoder avant usage)
//
// On construit l'URL ainsi :
//   "file:" + path.resolve(...).replace(/\\/g, "/")
// path.resolve() donne le chemin absolu natif, on remplace les \ par / pour libsql.

import path from "path";
import fs from "fs";
import crypto from "crypto";
import { PrismaLibSql } from "@prisma/adapter-libsql";

import { PrismaClient as MasterPrismaClient } from "../../prisma/master/generated/index.js";
import { PrismaClient as UserPrismaClient }   from "../../prisma/user/generated/index.js";

import { env } from "./env.js";

/** Client Prisma de la base centrale (master.db) */
export type MasterDb = MasterPrismaClient;
/** Client Prisma d'une base utilisateur ([email].db) */
export type UserDb = UserPrismaClient;

// ─── URL absolue compatible libsql + Windows ─────────────────
// "file:" + chemin absolu avec slashes avant (pas de triple slash)
// Aucun encodage URL — les espaces restent des espaces (libsql les gère)

const toLibsqlUrl = (filePath: string): string => {
  // filePath peut être un chemin absolu ou relatif
  const abs = path.resolve(filePath); // toujours absolu
  const normalized = abs.replace(/\\/g, "/"); // \ → / pour Windows
  return `file:${normalized}`; // "file:C:/Users/..." ou "file:/home/..."
};

// ─── Helpers de création ─────────────────────────────────────

const createMasterClient = (): MasterDb => {
  const dbPath = path.resolve(env.DATABASE_DIR, "master.db");
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const url     = toLibsqlUrl(dbPath);
  const adapter = new PrismaLibSql({ url });
  return new MasterPrismaClient({ adapter });
};

const createUserClient = (dbRelativePath: string): UserDb => {
  // dbRelativePath : "data/alice_universite_fr.db" (relatif, stocké en base)
  const dbPath = path.resolve(dbRelativePath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const url     = toLibsqlUrl(dbPath);
  const adapter = new PrismaLibSql({ url });
  return new UserPrismaClient({ adapter });
};

// ─── Base master — singleton lazy ────────────────────────────

let _masterInstance: MasterDb | null = null;

const getMasterInstance = (): MasterDb => {
  if (!_masterInstance) _masterInstance = createMasterClient();
  return _masterInstance;
};

export const masterDb: MasterDb = new Proxy({} as MasterDb, {
  get(_, prop) {
    return Reflect.get(getMasterInstance(), prop);
  },
});

// ─── Base user — cache par email ─────────────────────────────

const userClients = new Map<string, UserDb>();

/**
 * Retourne le client Prisma pour la base d'un utilisateur.
 *
 * @param email      - clé du cache
 * @param dbRelPath  - chemin RELATIF de la base (ex: "data/alice.db")
 *                    Si absent, calculé depuis l'email.
 */
export const getDb = (email: string, dbRelPath?: string | null): UserDb => {
  const cached = userClients.get(email);
  if (cached) return cached;

  const resolvedRelPath = dbRelPath ?? buildDbRelPath(email);
  const client = createUserClient(resolvedRelPath);
  userClients.set(email, client);

  return client;
};

/**
 * Construit le chemin RELATIF de la base utilisateur.
 * Placé dans DATABASE_DIR (avant : "data/" codé en dur, DATABASE_DIR était ignoré
 * pour les bases user) : "data/alice_universite_fr_1a2b3c4d.db"
 * C'est cette valeur qui est stockée dans master.db (jamais le chemin absolu).
 *
 * Le suffixe = 8 premiers caractères du SHA-256 de l'email normalisé.
 * Sans lui, "a.b@x.fr" et "a_b@x.fr" donnaient le MÊME fichier "a_b_x_fr.db" :
 * deux profils partageaient alors une seule base locale.
 * Les profils existants gardent le chemin déjà enregistré dans master.db.
 */
export const buildDbRelPath = (email: string): string => {
  const normalized = email.trim().toLowerCase();
  const safeEmail = normalized.replace(/[^a-z0-9]/g, "_");
  const hash = crypto.createHash("sha256").update(normalized).digest("hex").slice(0, 8);
  return path.join(env.RELATIVE_DATABASE_DIR, `${safeEmail}_${hash}.db`).replace(/\\/g, "/");
};

/**
 * Déconnecte tous les clients — appelé à l'arrêt du serveur.
 */
export const disconnectAll = async (): Promise<void> => {
  if (_masterInstance) {
    await _masterInstance.$disconnect();
    _masterInstance = null;
  }
  for (const client of userClients.values()) {
    await client.$disconnect();
  }
  userClients.clear();
};