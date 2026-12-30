// src/routes/audit.routes.ts — Journal d'activité du profil (lecture seule)
import { Router } from "express";
import { getAudit, getAuditSummary } from "../controllers/audit.controller.js";

const router = Router();

router.get("/", getAudit);
router.get("/summary", getAuditSummary);

export default router;
