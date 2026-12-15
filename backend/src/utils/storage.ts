// src/utils/storage.ts
import path from "path";
import fs from "fs";

/**
 * Reconstruit le nom de dossier sécurisé à partir de l'email (même logique que db.js)
 */
export const getSafeUserFolderName = (email: string): string => {
  return email.replace(/[^a-z0-9]/gi, "_").toLowerCase();
};

/**
 * Retourne le chemin absolu du dossier média de l'utilisateur
 * Crée le dossier s'il n'existe pas encore.
 */
export const getUserMediaDir = (email: string): string => {
  const userFolder = getSafeUserFolderName(email);
  const absPath = path.resolve("data", "media", userFolder);
  
  if (!fs.existsSync(absPath)) {
    fs.mkdirSync(absPath, { recursive: true });
  }
  return absPath;
};

// NOUVEAU : Dossier dédié pour les devoirs de l'élève
export const getUserSubmissionsDir = (email: string): string => {
  const baseDir = getUserMediaDir(email);
  const submissionsDir = path.join(baseDir, "submissions");
  
  if (!fs.existsSync(submissionsDir)) {
    fs.mkdirSync(submissionsDir, { recursive: true });
  }
  return submissionsDir;
};