// src/middlewares/authorize.ts
// À utiliser APRÈS authenticate
// Usage : router.get("/admin-route", authenticate, authorize("ADMIN"), handler)
//         router.get("/teacher-route", authenticate, authorize("TEACHER", "ADMIN"), handler)

import type { RequestHandler } from "express";
import type { Role } from "../types/auth.js";

export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    const userRole = String(req.user.role || "").toUpperCase();
    const allowed = roles.map((r) => String(r).toUpperCase());
    if (!allowed.includes(userRole)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(" or ")}`,
      });
      return;
    }
    next();
  };
