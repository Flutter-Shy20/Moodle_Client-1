// src/controllers/file.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { errorMessage } from "../utils/errors.js";
import fs from "fs";
import * as fileService from "../services/file.service.js";
import { resolveUserMediaPath } from "../utils/storage.js";
import { decryptMediaBuffer } from "../utils/mediaCrypto.js";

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

 let fullPath: string;

try {
  if (!status.localPath) {
    return res.status(404).json({
      error: "Chemin du fichier local indisponible.",
      code: "FILE_PATH_INVALID",
    });
  }

  fullPath = resolveUserMediaPath(email, status.localPath);
} catch (error) {
  console.error("[FILE SECURITY] Chemin de fichier refusé :", error);

  return res.status(400).json({
    error: "Chemin du fichier local invalide.",
    code: "FILE_PATH_INVALID",
  });
}

if (!fs.existsSync(fullPath)) {
  return res.status(404).json({
    error: "Fichier physique introuvable.",
    code: "FILE_NOT_FOUND",
  });
}
    try {
    const encryptedBuffer = fs.readFileSync(fullPath);

    const plainBuffer = decryptMediaBuffer(
      encryptedBuffer,
      email
    );

    res.setHeader(
      "Content-Type",
      file.mimeType || "application/octet-stream"
    );

    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(file.filename)}"`
    );

    res.setHeader("Content-Length", String(plainBuffer.length));
    return res.status(200).send(plainBuffer);
  } catch (error) {
    console.error(
      "[FILE SECURITY] Impossible de déchiffrer le fichier :",
      errorMessage(error)
    );

    return res.status(500).json({
      error: "Le fichier est illisible ou son intégrité ne peut pas être vérifiée.",
      code: "FILE_DECRYPTION_FAILED",
    });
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