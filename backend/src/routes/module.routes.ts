// src/routes/module.routes.ts
import { Router } from "express";
import * as moduleController from "../controllers/module.controller.js";
import { authorize } from "../middlewares/authorize.js";
import { STAFF_ROLES } from "../types/auth.js";
import { documentUpload, MAX_UPLOAD_FILES } from "../middlewares/upload.js";

const router = Router();


// POST /api/v1/modules/courses/:courseId/sections/:sectionId
// Création d'activité : enseignants et admins uniquement (authorize AVANT multer)
router.post(
  "/courses/:courseId/sections/:sectionId",
  authorize(...STAFF_ROLES),
  documentUpload.array("files", MAX_UPLOAD_FILES),
  moduleController.createModule
);

export default router;
