// src/routes/assignment.routes.ts
import { Router } from "express";
import * as assignController from "../controllers/assignment.controller.js";
import { documentUpload, MAX_UPLOAD_FILES } from "../middlewares/upload.js";

const router = Router();

// PUT : Sauvegarder un brouillon (Texte et/ou Fichiers)
router.put("/:id/draft", documentUpload.array("files", MAX_UPLOAD_FILES), assignController.saveDraft);

// POST : Verrouiller et soumettre
router.post("/:id/submit", assignController.submitAssignment);

export default router;
