// src/middlewares/auditTrail.ts
// Journal d'activité : une fois la réponse envoyée, enregistre l'action si sa route est
// dans le catalogue (services/audit.service.ts) ou si elle a été refusée (403).
// Posé par le registre (routes/index.ts) après authenticate : req.prisma est la base du profil.
import type { RequestHandler } from "express";
import { auditEntryForRequest, recordAudit } from "../services/audit.service.js";

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const auditTrail = (modulePath: string): RequestHandler => (req, res, next) => {
  res.on("finish", () => {
    const prisma = req.prisma;
    if (!prisma) return;
    if (READ_METHODS.has(req.method) && res.statusCode !== 403) return;

    const routePath = (req.route as { path?: string } | undefined)?.path;
    const key = `${req.method} ${modulePath}${routePath && routePath !== "/" ? routePath : ""}`;
    const entry = auditEntryForRequest(req, key, res.statusCode);
    if (entry) void recordAudit(prisma, entry);
  });
  next();
};
