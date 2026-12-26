// src/controllers/file.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { errorMessage } from "../utils/errors.js";
import path from "path";
import * as fileService from "../services/file.service.js";
import { getUserMediaDir } from "../utils/storage.js";
import fs from "fs";
import { createMediaReadStream, readMediaFile } from "../utils/mediaCrypto.js";

const VERIFY_BEFORE_SEND_BYTES = 64 * 1024 * 1024;
import { pipeline } from "stream/promises";

export const getAllLocalFiles: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const files = await auth.prisma.localFile.findMany({ orderBy: { filename: "asc" } });
  const enrichedFiles = files.map(f => fileService.checkFileLocalStatus(f, auth.user.email));
  res.json({ files: enrichedFiles });
};

// GET /api/v1/files/:fileId/serve
export const serveFile: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = Number(req.params.fileId);
  const { email } = auth.user;

  const file = await auth.prisma.localFile.findUnique({ where: { id: fileId } });
  if (!file) {
    return res.status(404).json({ error: "Métadonnées du fichier introuvables", code: "NOT_FOUND" });
  }

  const status = fileService.checkFileLocalStatus(file, email);

  // STRICT SRP : Si absent, on s'arrête là. C'est au front de lancer le download.
  if (!status.isDownloaded) {
    return res.status(404).json({ 
      error: "Fichier non disponible hors-ligne. Veuillez le télécharger.", 
      code: "NOT_DOWNLOADED" 
    });
  }

  const baseDir = getUserMediaDir(email);
  const fullPath = path.join(baseDir, status.localPath);

  res.setHeader("Content-Type", file.mimeType || "application/octet-stream");
  // "inline" essaie d'afficher dans le navigateur (ex: PDF), "attachment" force le téléchargement
  res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(file.filename)}"`);
  
  // Déchiffrement : jusqu'à 64 Mo, le fichier est vérifié (tag GCM) AVANT l'envoi ;
  // au-delà, il est déchiffré à la volée et le flux est coupé s'il a été altéré.
  try {
    if (fs.statSync(fullPath).size <= VERIFY_BEFORE_SEND_BYTES) {
      res.send(await readMediaFile(email, fullPath));
    } else {
      await pipeline(createMediaReadStream(email, fullPath), res);
    }
  } catch (err) {
    console.error(`[FILES] Cannot serve file ${fileId}: ${errorMessage(err)}`);
    if (!res.headersSent) {
      res.status(500).json({ error: "Fichier local illisible", code: "FILE_UNREADABLE" });
    } else {
      res.destroy();
    }
  }
};

// POST /api/v1/files/:fileId/download
export const downloadFile: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const fileId = Number(req.params.fileId);
  const { email } = auth.user;

  const { file, wasAlreadyDownloaded } = await fileService.downloadSingleFile(auth.prisma, fileId, email, auth.moodleToken);
  
  const statusHttp = wasAlreadyDownloaded ? 200 : 201;
  const message = wasAlreadyDownloaded ? "Fichier déjà présent localement" : "Téléchargement réussi";

  res.status(statusHttp).json({ message, file });
};

// POST /api/v1/files/download-bulk
export const bulkDownload: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { fileIds } = req.body; 
  const { email } = auth.user;

  if (!Array.isArray(fileIds) || fileIds.length === 0) {
    return res.status(400).json({ error: "Le tableau fileIds est requis et ne peut être vide" });
  }

  const results: {
    success: { id: number; filename: string }[];
    errors: { id: number; error: string }[];
  } = { success: [], errors: [] };

  for (const id of fileIds) {
    try {
      const { file } = await fileService.downloadSingleFile(auth.prisma, id, email, auth.moodleToken);
      results.success.push({ id, filename: file.filename });
    } catch (err) {
      results.errors.push({ id, error: errorMessage(err) });
    }
  }

  const statusCode = results.errors.length === 0 ? 200 : 207; // 207 Multi-Status
  res.status(statusCode).json(results);
};