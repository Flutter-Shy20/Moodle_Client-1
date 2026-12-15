// src/routes/file.routes.ts
import { Router } from "express";
import * as fileController from "../controllers/file.controller.js";

const router = Router();


// ── Bibliothèque globale ──────────────────────────────────────
router.get("/",                      fileController.getAllLocalFiles); // Optionnel : lister toute la bibliothèque

// ── Gestion Unitaire ──────────────────────────────────────────
router.get("/:fileId/serve",         fileController.serveFile);
router.post("/:fileId/download",     fileController.downloadFile);

// ── Gestion Multiple (Bulk) ───────────────────────────────────
router.post("/download-bulk",        fileController.bulkDownload);

export default router;