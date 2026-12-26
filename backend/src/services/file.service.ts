// src/services/file.service.ts
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { getUserMediaDir, getUserSubmissionsDir } from "../utils/storage.js";
import { writeMediaStream } from "../utils/mediaCrypto.js";
import type { ReadableStream as NodeReadableStream } from "stream/web";
import { HttpError, errorMessage } from "../utils/errors.js";
import type { UserDb } from "../config/db.js";
import type { LocalFile } from "../../prisma/user/generated/index.js";

/**
 * Fichier enrichi avec sa disponibilité hors ligne.
 * Si isDownloaded est true, localPath est garanti non nul.
 */
export type FileWithLocalStatus<F> =
  | (Omit<F, "localPath"> & { isDownloaded: true; localPath: string })
  | (Omit<F, "localPath"> & { isDownloaded: false; localPath: string | null });

export interface DownloadResult {
  file: FileWithLocalStatus<LocalFile>;
  wasAlreadyDownloaded: boolean;
}

export const checkFileLocalStatus = <F extends { localPath: string | null }>(
  file: F,
  userEmail: string
): FileWithLocalStatus<F> => {
  if (!file.localPath) {
    return { ...file, isDownloaded: false, localPath: file.localPath };
  }

  // Astuce : getUserMediaDir pointe sur "data/media/email/"
  // Si localPath vaut "submissions/mon_fichier.pdf", path.join va 
  // naturellement résoudre vers "data/media/email/submissions/mon_fichier.pdf".
  // Donc cette fonction marche nativement pour les deux cas !
  const baseDir = getUserMediaDir(userEmail);
  const fullPath = path.join(baseDir, file.localPath);
  const exists = fs.existsSync(fullPath);

  return exists
    ? { ...file, isDownloaded: true, localPath: file.localPath }
    : { ...file, isDownloaded: false, localPath: null };
};

export const downloadSingleFile = async (
  prisma: UserDb,
  fileId: number,
  userEmail: string,
  moodleToken: string | null
): Promise<DownloadResult> => {
  const file = await prisma.localFile.findUnique({ where: { id: fileId } });
  if (!file) {
    throw new HttpError(404, "File not found in local database metadata");
  }

  const baseDir = getUserMediaDir(userEmail);
  const safeName = file.filename.replace(/[^a-zA-Z0-9.-]/g, "_");
  
  // ─── L'INTELLIGENCE DU ROUTAGE EST ICI ───────────────────────
  let relativePath = "";
  
  if (file.submissionId) {
    // S'assurer que le dossier submissions existe (au cas où c'est un nouvel appareil)
    getUserSubmissionsDir(userEmail);
    // On force le chemin relatif dans le sous-dossier
    relativePath = path.join("submissions", `sub_${file.submissionId}_${file.id}_${safeName}`).replace(/\\/g, "/");
  } else {
    // Fichier classique du prof (cours)
    relativePath = `file_${file.id}_${safeName}`;
  }
  // ─────────────────────────────────────────────────────────────

  const fullPath = path.join(baseDir, relativePath);

  // GESTION DU DOUBLON : Si le fichier existe physiquement, on renvoie un statut spécifique
  if (fs.existsSync(fullPath)) {
    if (file.localPath !== relativePath) {
      await prisma.localFile.update({ where: { id: fileId }, data: { localPath: relativePath } });
    }
    return { 
      file: checkFileLocalStatus({ ...file, localPath: relativePath }, userEmail), 
      wasAlreadyDownloaded: true 
    };
  }

  if (!moodleToken) {
    throw new HttpError(401, "Token Moodle manquant. Impossible de télécharger.");
  }

  // Utilisation de votre excellente correction avec l'objet URL
  if (!file.moodleUrl) {
    throw new HttpError(404, "Ce fichier n'a pas d'URL Moodle : téléchargement impossible.");
  }

  const urlObj = new URL(file.moodleUrl);
  urlObj.searchParams.delete('forcedownload');
  urlObj.searchParams.append('token', moodleToken);
  const authenticatedUrl = urlObj.toString();

  try {
    const response = await fetch(authenticatedUrl);
    if (!response.ok) {
      throw new Error(`Erreur serveur Moodle (HTTP ${response.status})`);
    }

    if (!response.body) {
      throw new Error("Réponse vide du serveur Moodle");
    }

    // Chiffré au fil du téléchargement (AES-256-GCM, clé du profil), écrit via un .tmp.
    // Le ReadableStream de fetch (DOM) et celui de node:stream/web sont identiques à l'exécution
    await writeMediaStream(userEmail, fullPath, Readable.fromWeb(response.body as NodeReadableStream));

    const updatedFile = await prisma.localFile.update({
      where: { id: fileId },
      data: { localPath: relativePath },
    });

    return { 
      file: checkFileLocalStatus(updatedFile, userEmail), 
      wasAlreadyDownloaded: false 
    };
  } catch (error) {
    if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath); 
    throw new HttpError(502, `Échec du téléchargement : ${errorMessage(error)}`);
  }
};