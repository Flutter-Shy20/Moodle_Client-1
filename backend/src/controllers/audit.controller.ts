// src/controllers/audit.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import { auditSummary, listAudit } from "../services/audit.service.js";

// GET /api/v1/audit?category=auth,grade&status=FAILURE&from=…&to=…&cursor=…&limit=50
export const getAudit: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  const { category, status, from, to, cursor, limit } = req.query;
  res.json(await listAudit(prisma, { category, status, from, to, cursor, limit }));
};

// GET /api/v1/audit/summary — connexion actuelle et précédente, échecs sur 30 jours
export const getAuditSummary: RequestHandler = async (req, res) => {
  const { prisma } = getAuthContext(req);
  res.json(await auditSummary(prisma));
};
