// src/routes/sync.routes.ts
import { Router } from "express";
import * as sync from "../controllers/sync.controller.js";

const router = Router();


router.post("/start",          sync.startSync); // Lancer une sync
router.get("/status",            sync.getSyncStatus); // Synchros en cours pour ce user
router.get("/logs",            sync.getSyncLogs); // Historique
router.get("/:id/progress",   sync.getSyncProgress); // Stream SSE

export default router;