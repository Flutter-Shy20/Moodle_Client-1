// backend/src/utils/storage.ts

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { env } from "../config/env.js";

/**
 * Normalise l'email de la même manière que buildDbRelPath().
 */
const normalizeEmail = (email: string): string => {
  const normalized = email.trim().toLowerCase();

  if (!normalized || !normalized.includes("@")) {
    throw new Error("Adresse email invalide pour le stockage utilisateur.");
  }

  return normalized;
};

/**
 * Génère un identifiant de dossier stable et unique.
 *
 * Exemple :
 * prof.test@gmail.com
 * devient :
 * prof_test_gmail_com_<8 caractères SHA-256>
 */
export const getSafeUserFolderName = (email: string): string => {
  const normalized = normalizeEmail(email);

  const safeEmail = normalized.replace(/[^a-z0-9]/g, "_");

  const hash = crypto
    .createHash("sha256")
    .update(normalized)
    .digest("hex")
    .slice(0, 8);

  return `${safeEmail}_${hash}`;
};

/**
 * Racine de stockage des médias.
 * Elle suit exactement DATABASE_DIR défini dans env.ts.
 */
const getMediaRootDir = (): string => {
  return path.resolve(env.DATABASE_DIR, "media");
};

/**
 * Vérifie qu'un chemin est bien contenu dans un dossier parent.
 */
const isPathInside = (parent: string, target: string): boolean => {
  const relative = path.relative(parent, target);

  return (
    relative !== "" &&
    !relative.startsWith(`..${path.sep}`) &&
    relative !== ".." &&
    !path.isAbsolute(relative)
  );
};

/**
 * Vérifie qu'aucun élément existant du chemin ne soit un lien symbolique.
 *
 * Cela évite qu'un dossier situé dans le répertoire média redirige
 * vers un emplacement extérieur.
 */
const rejectSymlinks = (rootDir: string, targetPath: string): void => {
  const relative = path.relative(rootDir, targetPath);
  const segments = relative.split(path.sep).filter(Boolean);

  let current = rootDir;

  for (const segment of segments) {
    current = path.join(current, segment);

    try {
      const stats = fs.lstatSync(current);

      if (stats.isSymbolicLink()) {
        throw new Error(`Lien symbolique interdit dans le stockage : ${current}`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        break;
      }

      throw error;
    }
  }
};

/**
 * Retourne le chemin absolu du dossier média d'un utilisateur.
 * Le dossier est créé s'il n'existe pas.
 */
export const getUserMediaDir = (email: string): string => {
  const rootDir = getMediaRootDir();
  const userFolder = getSafeUserFolderName(email);
  const userDir = path.resolve(rootDir, userFolder);

  if (!isPathInside(rootDir, userDir)) {
    throw new Error("Chemin de stockage utilisateur invalide.");
  }

  fs.mkdirSync(userDir, { recursive: true });

  rejectSymlinks(rootDir, userDir);

  return userDir;
};

/**
 * Résout un chemin relatif enregistré en base de données.
 *
 * IMPORTANT :
 * - les chemins absolus sont refusés ;
 * - les traversées ../ sont refusées ;
 * - les chemins sortant du dossier utilisateur sont refusés ;
 * - les liens symboliques sont refusés.
 */
export const resolveUserMediaPath = (
  email: string,
  relativePath: string
): string => {
  if (typeof relativePath !== "string" || !relativePath.trim()) {
    throw new Error("Chemin de fichier local invalide.");
  }

  const normalizedPath = relativePath.replace(/\\/g, "/");

  if (
    normalizedPath.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalizedPath) ||
    normalizedPath.includes("\0")
  ) {
    throw new Error("Les chemins absolus ne sont pas autorisés.");
  }

  const segments = normalizedPath.split("/");

  if (segments.some((segment) => segment === ".." || segment === "." || !segment)) {
    throw new Error("Tentative de traversée de répertoire détectée.");
  }

  const baseDir = getUserMediaDir(email);
  const fullPath = path.resolve(baseDir, ...segments);

  if (!isPathInside(baseDir, fullPath)) {
    throw new Error("Le fichier demandé sort du dossier utilisateur.");
  }

  rejectSymlinks(baseDir, fullPath);

  return fullPath;
};

/**
 * Retourne le dossier des remises de devoirs.
 */
export const getUserSubmissionsDir = (email: string): string => {
  const baseDir = getUserMediaDir(email);
  const submissionsDir = resolveUserMediaPath(email, "submissions");

  fs.mkdirSync(submissionsDir, { recursive: true });
  rejectSymlinks(baseDir, submissionsDir);

  return submissionsDir;
};