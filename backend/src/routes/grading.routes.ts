import { Router } from "express";
import { authorize } from "../middlewares/authorize.js";
import { STAFF_ROLES } from "../types/auth.js";
import * as gradingController from "../controllers/grading.controller.js";

const router = Router();

// Seul un Enseignant (ou Admin) a le droit d'appeler cette route pour noter
router.put("/:id/grade", authorize(...STAFF_ROLES), gradingController.gradeSubmission);

// Tout le monde peut récupérer les notes (le contrôleur filtre par rôle)
router.get("/", gradingController.getGrades);

export default router;