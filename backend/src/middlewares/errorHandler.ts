// src/middlewares/errorHandler.ts
// Handler global d'erreurs — Express 5 propage les erreurs async automatiquement
// Ce handler est le dernier middleware monté dans app.js

import type { ErrorRequestHandler } from "express";
import multer from "multer";
import { MoodleApiError, isMoodleTokenError } from "../config/moodleApi.js";

/** Forme minimale des erreurs reconnues (y compris celles levées par le code encore en JS) */
interface KnownErrorShape {
  name?: string;
  message?: string;
  statusCode?: number;
  isNetworkError?: boolean;
}

const asKnownError = (err: unknown): KnownErrorShape =>
  typeof err === "object" && err !== null ? (err as KnownErrorShape) : {};

// Express reconnaît un handler d'erreurs à ses 4 paramètres : "next" doit rester
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const errorHandler: ErrorRequestHandler = (err: unknown, req, res, next) => {
  const e = asKnownError(err);

  if (err instanceof multer.MulterError) {
    const isLimitError = err.code === "LIMIT_FILE_SIZE" || err.code === "LIMIT_FILE_COUNT";
    res.status(isLimitError ? 413 : 400).json({
      error: err.code === "LIMIT_FILE_SIZE"
        ? "Fichier trop volumineux."
        : err.code === "LIMIT_FILE_COUNT"
          ? "Nombre maximal de fichiers dépassé."
          : "Requête de fichiers invalide.",
      code: err.code,
    });
    return;
  }

  // Erreur JWT (token local invalide ou expiré)
  if (e.name === "JsonWebTokenError" || e.name === "TokenExpiredError") {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }

  // Token Moodle expiré détecté pendant une opération
  if (isMoodleTokenError(err)) {
    res.status(401).json({
      error: "Moodle token expired or invalid. Please refresh your server token.",
      errorcode: err.errorcode,
    });
    return;
  }

  // Erreur Moodle générique (droits insuffisants, fonction inconnue...)
  if (err instanceof MoodleApiError) {
    res.status(502).json({
      error: `Moodle error: ${err.message}`,
      errorcode: err.errorcode,
    });
    return;
  }

  // Erreur réseau (serveur Moodle inaccessible)
  if (e.isNetworkError) {
    res.status(503).json({ error: e.message });
    return;
  }

  // Erreur métier avec statusCode explicite (HttpError, ou err.statusCode en JS)
  if (e.statusCode) {
    res.status(e.statusCode).json({ error: e.message });
    return;
  }

  // Erreur inconnue
  if (process.env.NODE_ENV !== "production") {
    console.error("[ErrorHandler]", err);
  }

  res.status(500).json({ error: "Internal server error" });
};
