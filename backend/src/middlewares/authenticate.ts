// src/middlewares/authenticate.ts
// Vérifie le JWT local (signature, expiration, version de session) et injecte dans req :
//   req.user        → payload { id, email, username, role }
//   req.prisma      → client Prisma pour la base de CET utilisateur
//   req.moodleToken → token Moodle pour les appels API online (null si non disponible)

import type { Request, RequestHandler } from "express";
import { verifyJwt } from "../utils/jwt.js";
import { getDb, masterDb, type UserDb } from "../config/db.js";
import { HttpError } from "../utils/errors.js";
import { decryptSecret } from "../utils/secretBox.js";
import type { AuthUser } from "../types/auth.js";
import { getProfileBlockReason, PROFILE_UNAVAILABLE_MESSAGE } from "../db/profileHealth.js";

export const authenticate: RequestHandler = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith("Bearer ")) {
    res.status(401).json({ error: "Missing or malformed Authorization header" });
    return;
  }

  const token = authHeader.split(" ")[1] ?? "";

  try {
    const payload = verifyJwt(token);
    req.user = payload;

    // Charger le profil depuis master pour obtenir dbPath
    const profile = await masterDb.profile.findUnique({ where: { email: payload.email } });
    if (!profile) {
      res.status(401).json({ error: "Profile not found. Please recreate your profile." });
      return;
    }

    // Base non préparée au démarrage (migration ou déchiffrement en échec)
    if (getProfileBlockReason(profile.email)) {
      res.status(503).json({ error: PROFILE_UNAVAILABLE_MESSAGE, code: "PROFILE_DB_UNAVAILABLE" });
      return;
    }

    req.prisma = getDb(payload.email, profile.dbPath);

    const localUser = await req.prisma.localUser.findFirst();
    if (!localUser) {
      res.status(401).json({ error: "Local profile corrupted. Please recreate your profile." });
      return;
    }

    // Révocation : JWT d'une session fermée (logout, changement de mot de passe)
    // ou JWT signé avant l'ajout de tokenVersion (pas de "tv") → refusé.
    if (payload.tv !== localUser.tokenVersion) {
      res.status(401).json({ error: "Session expired. Please log in again." });
      return;
    }

    // Le rôle fait foi en BASE, pas dans le JWT : un rôle recalculé à la synchro
    // s'applique immédiatement, sans attendre une reconnexion.
    req.user = {
      id:       payload.id,
      email:    payload.email,
      username: payload.username,
      role:     localUser.role,
    };

    // Token Moodle déchiffré pour les routes online (null si absent/illisible)
    req.moodleToken = decryptSecret(localUser.moodleToken);

    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
};

/** Contexte garanti sur une route protégée par authenticate */
export interface AuthContext {
  user: AuthUser;
  prisma: UserDb;
  moodleToken: string | null;
}

/**
 * Récupère user/prisma/moodleToken typés et non nuls dans un contrôleur.
 * Usage : const { user, prisma } = getAuthContext(req);
 * Lève 401 si la route n'est pas passée par authenticate (erreur de câblage).
 */
export const getAuthContext = (req: Request): AuthContext => {
  if (!req.user || !req.prisma) {
    throw new HttpError(401, "Not authenticated");
  }
  return { user: req.user, prisma: req.prisma, moodleToken: req.moodleToken ?? null };
};

/**
 * Token Moodle obligatoire pour les opérations online.
 * Lève 401 s'il est absent (même message que l'errorHandler pour un token expiré).
 */
export const requireMoodleToken = (auth: AuthContext): string => {
  if (!auth.moodleToken) {
    throw new HttpError(401, "Moodle token expired or invalid. Please refresh your server token.");
  }
  return auth.moodleToken;
};
