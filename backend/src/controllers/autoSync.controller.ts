// src/controllers/autoSync.controller.ts
// Endpoints de la synchronisation automatique. Le backend décide QUAND synchroniser ;
// le frontend l'active, signale des événements (retour réseau...) et affiche l'état.

import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { autoSync, autoSyncEnabled } from "../sync/autoSync.js";
import { AUTO_REASONS, type AutoReason } from "../sync/autoSyncScheduler.js";

// POST /api/v1/sync/auto/start — appelé par le frontend après la connexion
export const startAutoSync: RequestHandler = (req, res) => {
  if (!autoSyncEnabled) return res.json({ enabled: false });
  const auth = getAuthContext(req);
  autoSync.start(auth.user.email, auth.prisma);
  autoSync.trigger(auth.user.email, "login");
  res.json({ enabled: true });
};

// POST /api/v1/sync/auto/stop — appelé à la déconnexion
export const stopAutoSync: RequestHandler = (req, res) => {
  autoSync.stop(getAuthContext(req).user.email);
  res.json({ enabled: false });
};

// POST /api/v1/sync/auto/trigger  { reason }
export const triggerAutoSync: RequestHandler = (req, res) => {
  const body = req.body as { reason?: string } | undefined;
  const reason: AutoReason = AUTO_REASONS.includes(body?.reason as AutoReason) ? (body?.reason as AutoReason) : "manual";
  const known = autoSync.trigger(getAuthContext(req).user.email, reason);
  res.status(known ? 202 : 409).json({ accepted: known });
};

// GET /api/v1/sync/auto/status — sert aussi de « battement » (appelé régulièrement par le frontend)
export const getAutoSyncStatus: RequestHandler = (req, res) => {
  const { email } = getAuthContext(req).user;
  autoSync.touch(email);
  res.json({ enabled: autoSyncEnabled, ...autoSync.getState(email) });
};
