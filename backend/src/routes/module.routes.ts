// src/routes/module.routes.ts
import { Router } from "express";
import multer from "multer";
import * as moduleController from "../controllers/module.controller.js";
import { authorize } from "../middlewares/authorize.js";
import { STAFF_ROLES } from "../types/auth.js";

const router = Router();

// Configuration Multer : On stocke temporairement en mémoire, le service gérera l'écriture physique
const upload = multer({ storage: multer.memoryStorage() });


// POST /api/v1/modules/courses/:courseId/sections/:sectionId
// Création d'activité : enseignants et admins uniquement (authorize AVANT multer)
router.post(
  "/courses/:courseId/sections/:sectionId",
  authorize(...STAFF_ROLES),
  upload.array("files"), // Accepte plusieurs fichiers sous le champ "files"
  moduleController.createModule
);

export default router;
