// src/controllers/auth.controller.ts
// Express 5 — les erreurs async se propagent automatiquement vers errorHandler
// Pas de try/catch ici — laisser les erreurs remonter

import type { RequestHandler } from "express";
import { clientOf } from "../services/audit.service.js";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as authService from "../services/auth.service.js";
import {
  validateCreateProfile,
  validateLogin,
  validateUpdateMe,
  validateRefreshToken,
  validateChangePassword,
  validateDeleteMe,
  validateAvatar,
  validateResetPassword,
} from "../validators/auth.validator.js";
import { beginProfileDeletion, endProfileDeletion, isSyncRunning } from "./sync.controller.js";
import { HttpError } from "../utils/errors.js";
import { autoSync } from "../sync/autoSync.js";

// POST /api/v1/auth/profile — Création de profil (internet requis)
export const createProfile: RequestHandler = async (req, res) => {
  const { email, username, serverPassword, clientPassword } = req.body;

  const { errors } = validateCreateProfile({ email, username, serverPassword, clientPassword });
  if (errors.length) return res.status(400).json({ errors });

  const result = await authService.createProfile({ email, username, serverPassword, clientPassword });
  res.status(201).json(result);
};

// POST /api/v1/auth/login — Connexion locale (fonctionne hors ligne)
export const login: RequestHandler = async (req, res) => {
  const { username: userUsername, email: userEmail, clientPassword } = req.body;

  const { errors } = validateLogin({ username: userUsername, email: userEmail, clientPassword });
  if (errors.length) return res.status(400).json({ errors });

  const username = userUsername ?? userEmail;
  // console.log(`Username or email : ${usernameOrEmail}`);

  const result = await authService.login({ username, clientPassword }, clientOf(req));
  res.json(result);
};

// GET /api/v1/auth/me — Profil de l'utilisateur connecté
export const getMe: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const user = await authService.getMe(auth.prisma);
  res.json({ user });
};

// PATCH /api/v1/auth/me — Mise à jour du profil (hors ligne OK, sync au prochain run)
export const updateMe: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { name } = req.body;

  const { errors } = validateUpdateMe({ name });
  if (errors.length) return res.status(400).json({ errors });

  const user = await authService.updateMe(auth.prisma, { name });
  res.json({ user });
};

// POST /api/v1/auth/logout — Ferme toutes les sessions du profil (JWT révoqués)
export const logout: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  autoSync.stop(auth.user.email); // plus de synchro automatique pour ce profil
  await authService.logout(auth.prisma, auth.user.id);
  res.status(204).end();
};

// PATCH /api/v1/auth/me/password — Changer le mot de passe local (hors ligne OK)
export const changePassword: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { currentPassword, newPassword } = req.body;

  const { errors } = validateChangePassword({ currentPassword, newPassword });
  if (errors.length) return res.status(400).json({ errors });

  const result = await authService.changeClientPassword(auth.prisma, { currentPassword, newPassword });
  res.json(result);
};

// POST /api/v1/auth/server-token/refresh — Renouvelle le token Moodle (internet requis)
export const refreshMoodleToken: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { serverPassword } = req.body;

  const { errors } = validateRefreshToken({ serverPassword });
  if (errors.length) return res.status(400).json({ errors });

  const result = await authService.refreshMoodleToken(auth.prisma, { serverPassword });
  // Token renouvelé : la synchro automatique mise en pause (token expiré) repart aussitôt
  autoSync.trigger(auth.user.email, "login");
  res.json(result);
};

// GET /api/v1/auth/profiles — Liste tous les profils locaux
export const listProfiles: RequestHandler = async (req, res) => {
  const profiles = await authService.listProfiles();
  res.json({ profiles });
};

// GET /api/v1/auth/moodle-status — Vérifie si le serveur Moodle est joignable
export const getMoodleStatus: RequestHandler = async (req, res) => {
  const isReachable = await authService.checkMoodleReachable();
  res.json({ reachable: isReachable });
};

// DELETE /api/v1/auth/me — Supprime le profil local : base, médias, entrée dans master.db.
// Rien n'est supprimé sur Moodle. Body : { clientPassword } (confirmation).
export const deleteMe: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { clientPassword } = req.body ?? {};

  const { errors } = validateDeleteMe({ clientPassword });
  if (errors.length) return res.status(400).json({ errors });

  if (isSyncRunning(auth.user.email)) {
    return res.status(409).json({ error: "Une synchronisation est en cours. Réessayez quand elle est terminée." });
  }

  // Le mot de passe est vérifié (argon2, ~100 ms) avant de poser le verrou : une synchro
  // a pu démarrer entre-temps, on revérifie au moment de bloquer les synchros.
  const email = auth.user.email;
  try {
    await authService.deleteProfile(auth.prisma, email, clientPassword, () => {
      if (!beginProfileDeletion(email)) {
        throw new HttpError(409, "Une synchronisation est en cours. Réessayez quand elle est terminée.");
      }
      // Plus de synchro automatique : elle rouvrirait la base pendant ou après sa suppression
      autoSync.stop(email);
    });
  } finally {
    endProfileDeletion(email);
  }
  res.status(204).end();
};
// PUT /api/v1/auth/me/avatar — Photo de profil locale (data URL, 64 Ko max)
export const putAvatar: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { image } = req.body ?? {};
  const { errors } = validateAvatar({ image });
  if (errors.length) return res.status(400).json({ errors });
  const user = await authService.setAvatar(auth.prisma, image);
  res.json({ user });
};

// DELETE /api/v1/auth/me/avatar — Retirer la photo (retour aux initiales)
export const deleteAvatar: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const user = await authService.setAvatar(auth.prisma, null);
  res.json({ user });
};

// POST /api/v1/auth/profiles/reset-password — Mot de passe local oublié (internet requis)
export const resetPassword: RequestHandler = async (req, res) => {
  const { username, serverPassword, newPassword } = req.body ?? {};
  const { errors } = validateResetPassword({ username, serverPassword, newPassword });
  if (errors.length) return res.status(400).json({ errors });
  const result = await authService.resetClientPassword({ username, serverPassword, newPassword }, clientOf(req));
  res.json(result);
};
