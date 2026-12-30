// src/routes/sync.routes.ts
import { Router } from "express";
import * as sync from "../controllers/sync.controller.js";
import * as auto from "../controllers/autoSync.controller.js";

const router = Router();


router.post("/start",          sync.startSync); // Lancer une sync
router.get("/status",            sync.getSyncStatus); // Synchros en cours pour ce user
router.get("/logs",            sync.getSyncLogs); // Historique
router.get("/pending",         sync.getPendingItems); // Modifications pas encore envoyées
router.get("/:id/progress",   sync.getSyncProgress); // Stream SSE

// Synchronisation automatique (le backend décide quand ; le frontend active et affiche)
router.post("/auto/start",   auto.startAutoSync);
router.post("/auto/stop",    auto.stopAutoSync);
router.post("/auto/trigger", auto.triggerAutoSync);
router.get("/auto/status",   auto.getAutoSyncStatus);

export default router;