// src/middlewares/authorize.ts
// À utiliser APRÈS authenticate.
//
// Deux niveaux :
//   - par module : le champ "roles" de ROUTE_MODULES (routes/index.ts) applique authorize
//     à toutes les routes du module ;
//   - par route  : authorize(...STAFF_ROLES) dans le fichier *.routes.ts, pour une route
//     plus stricte que son module. À placer AVANT multer, pour qu'un fichier envoyé par
//     un utilisateur non autorisé ne soit jamais lu.
//
// Usage : router.post("/", authorize(...STAFF_ROLES), upload.single("image"), handler)

import type { RequestHandler } from "express";
import type { Role } from "../types/auth.js";

/** Middleware authorize, avec ses rôles lisibles (pour GET /api/v1/routes) */
export type AuthorizeHandler = RequestHandler & { readonly allowedRoles: readonly Role[] };

export const authorize = (...roles: Role[]): AuthorizeHandler => {
  // Une liste vide refuserait tout le monde sans le dire : erreur de câblage, au démarrage
  if (roles.length === 0) {
    throw new Error("authorize() appelé sans aucun rôle");
  }
  const allowed = roles.map((r) => r.toUpperCase());

  const handler: RequestHandler = (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    const userRole = String(req.user.role || "").toUpperCase();
    if (!allowed.includes(userRole)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(" or ")}`,
      });
      return;
    }
    next();
  };

  return Object.assign(handler, { allowedRoles: Object.freeze([...roles]) });
};

/** Rôles exigés par un middleware, s'il s'agit d'un authorize (sinon undefined) */
export const getAllowedRoles = (fn: unknown): readonly Role[] | undefined =>
  typeof fn === "function" && "allowedRoles" in fn
    ? (fn as AuthorizeHandler).allowedRoles
    : undefined;
