// src/utils/storage.ts
// Dossier de médias d'un profil : <DATABASE_DIR>/media/<même nom que sa base, sans .db>
//   ex. base  data/a_b_x_fr_7cb4bd60.db
//       média data/media/a_b_x_fr_7cb4bd60/
//
// Avant : "data/media/<email nettoyé>" sans hash, et "data/" codé en dur.
// "a.b@x.fr" et "a_b@x.fr" partageaient alors le MÊME dossier (même bug que celui
// corrigé pour les bases) : un profil voyait les fichiers de l'autre comme téléchargés.
// Les anciens dossiers sont déplacés au démarrage (src/scripts/migrate-media.ts).
//
// Les fichiers eux-mêmes sont chiffrés : lire/écrire UNIQUEMENT via utils/mediaCrypto.ts.

import path from "path";
import fs from "fs";
import { buildDbRelPath } from "../config/db.js";
import { env } from "../config/env.js";

/** Racine des dossiers de médias : <DATABASE_DIR>/media */
export const getMediaRoot = (): string => path.resolve(env.DATABASE_DIR, "media");

/**
 * Nom du dossier de médias d'un profil : email normalisé + 8 caractères du SHA-256,
 * exactement comme le nom de sa base (buildDbRelPath). Unique par email.
 */
export const getSafeUserFolderName = (email: string): string =>
  path.basename(buildDbRelPath(email), ".db");

/**
 * Ancien emplacement (avant ce correctif) : data/media/<email nettoyé>, relatif au
 * dossier de lancement. Sert uniquement à la migration des dossiers existants.
 */
export const getLegacyUserMediaDir = (email: string): string =>
  path.resolve("data", "media", email.replace(/[^a-z0-9]/gi, "_").toLowerCase());

/** Chemin absolu du dossier média SANS le créer */
export const resolveUserMediaDir = (email: string): string =>
  path.join(getMediaRoot(), getSafeUserFolderName(email));

/**
 * Retourne le chemin absolu du dossier média de l'utilisateur.
 * Crée le dossier s'il n'existe pas encore.
 */
export const getUserMediaDir = (email: string): string => {
  const absPath = resolveUserMediaDir(email);
  if (!fs.existsSync(absPath)) {
    fs.mkdirSync(absPath, { recursive: true });
  }
  return absPath;
};

/** Dossier dédié aux copies (devoirs) de l'utilisateur */
export const getUserSubmissionsDir = (email: string): string => {
  const submissionsDir = path.join(getUserMediaDir(email), "submissions");
  if (!fs.existsSync(submissionsDir)) {
    fs.mkdirSync(submissionsDir, { recursive: true });
  }
  return submissionsDir;
};
