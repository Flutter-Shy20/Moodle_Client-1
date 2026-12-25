// src/controllers/auth.controller.ts
// Express 5 — les erreurs async se propagent automatiquement vers errorHandler
// Pas de try/catch ici — laisser les erreurs remonter

import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as authService from "../services/auth.service.js";
import {
  validateCreateProfile,
  validateLogin,
  validateUpdateMe,
  validateRefreshToken,
  validateChangePassword,
  validateDeleteProfile,
} from "../validators/auth.validator.js";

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

  const result = await authService.login({ username, clientPassword });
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

// DELETE /api/auth/profile — Supprime le profil local de l'utilisateur connecté
// DELETE /api/v1/auth/me — Suppression définitive du profil local
export const deleteProfile: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { currentPassword, confirmation, discardPending } = req.body;

  const { errors } = validateDeleteProfile({
    currentPassword,
    confirmation,
    discardPending,
  });

  if (errors.length) {
    return res.status(400).json({ errors });
  }

  const result = await authService.deleteProfile(
    auth.prisma,
    auth.user.email,
    {
      currentPassword,
      discardPending,
    }
  );

  res.status(200).json(result);
};
// };