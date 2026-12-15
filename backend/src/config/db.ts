// src/config/db.ts
// Pattern identique à ecom-client : new PrismaLibSql({ url }) directement.
//
// Règle URL libsql sur Windows :
//   Accepté  : "file:C:/Users/.../data/master.db"   (chemin absolu, slashes avant)
//   Refusé   : "file:///C:/..."                      (triple slash → double lettre de lecteur)
//   Refusé   : chemins avec espaces encodés %20      (décoder avant usage)
//
// Toutes les bases sont CHIFFRÉES (AES-256, libSQL) : la clé de chaque fichier est une
// sous-clé du trousseau (src/db/sqliteFile.ts). Elles sont préparées (chiffrement +
// migrations) au démarrage par src/scripts/migrate-user.ts, avant toute requête.
// Conséquence : "prisma studio" et le CLI sqlite3 ne peuvent plus les ouvrir.

import path from "path";
import fs from "fs";
import crypto from "crypto";
import { PrismaLibSql } from "@prisma/adapter-libsql";
import type { Client, Config } from "@libsql/client";

import { PrismaClient as MasterPrismaClient } from "../../prisma/master/generated/index.js";
import { PrismaClient as UserPrismaClient }   from "../../prisma/user/generated/index.js";

import { env } from "./env.js";
import { BUSY_TIMEOUT_MS, dbKeyFor, profileDbId, toLibsqlUrl } from "../db/sqliteFile.js";

/** Client Prisma de la base centrale (master.db) */
export type MasterDb = MasterPrismaClient;
/** Client Prisma d'une base utilisateur ([email].db) */
export type UserDb = UserPrismaClient;

/** Identifiant de master.db pour la dérivation de sa clé ("db:master") */
export const MASTER_DB_ID = "master";

/** Chemin absolu de master.db */
export const masterDbPath = (): string => path.resolve(env.DATABASE_DIR, "master.db");

/** Chemin absolu d'une base user à partir du chemin RELATIF stocké dans master.db */
export const resolveDbPath = (dbRelativePath: string): string => path.resolve(dbRelativePath);

// ─── Adaptateur libSQL réglé ─────────────────────────────────
// busy_timeout : sans lui, une écriture de l'API pendant la synchro échoue tout de suite
// (SQLITE_BUSY). C'est un réglage PAR CONNEXION, et le client libSQL ouvre une nouvelle
// connexion après chaque transaction : on le repose à ce moment-là.

const BUSY_PRAGMA = `PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`;

class TunedPrismaLibSql extends PrismaLibSql {
  override createClient(config: Config): Client {
    const client = super.createClient(config);
    const setBusyTimeout = () => client.execute(BUSY_PRAGMA).catch(() => undefined);
    void setBusyTimeout();
    const startTransaction = client.transaction.bind(client);
    client.transaction = async (...args: Parameters<Client["transaction"]>) => {
      const tx = await startTransaction(...args);
      await setBusyTimeout(); // ouvre (et règle) la connexion suivante
      return tx;
    };
    return client;
  }
}

const createAdapter = (absPath: string, encryptionKey: string): TunedPrismaLibSql =>
  new TunedPrismaLibSql({ url: toLibsqlUrl(absPath), encryptionKey });

// ─── Helpers de création ─────────────────────────────────────

const createMasterClient = (): MasterDb => {
  const dbPath = masterDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const adapter = createAdapter(dbPath, dbKeyFor(MASTER_DB_ID) as string);
  return new MasterPrismaClient({ adapter });
};

const createUserClient = (dbRelativePath: string, email: string): UserDb => {
  // dbRelativePath : "data/alice_universite_fr_1a2b3c4d.db" (relatif, stocké en base)
  const dbPath = resolveDbPath(dbRelativePath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const adapter = createAdapter(dbPath, dbKeyFor(profileDbId(email)) as string);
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
  const client = createUserClient(resolvedRelPath, email);
  userClients.set(email, client);

  return client;
};

/** Ferme et oublie le client d'un profil (avant de supprimer ou remplacer son fichier) */
export const closeUserDb = async (email: string): Promise<void> => {
  const client = userClients.get(email);
  if (!client) return;
  userClients.delete(email);
  await client.$disconnect();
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