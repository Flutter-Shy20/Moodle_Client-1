// src/routes/index.ts
// ─────────────────────────────────────────────────────────────
// REGISTRE CENTRAL DES ROUTES API
// ─────────────────────────────────────────────────────────────
// Toutes les routes de l'API sont déclarées ICI, et nulle part ailleurs :
//   - un seul préfixe (API_PREFIX = "/api/v1"), monté dans app.ts ;
//   - l'authentification (JWT local) est appliquée ici selon le champ "auth",
//     les fichiers *.routes.ts ne l'appliquent plus eux-mêmes ;
//   - les routes publiques sont explicitement marquées "public".
//
// Pour ajouter un module :
//   1. créer src/routes/xxx.routes.ts (Router sans authenticate) ;
//   2. l'ajouter dans ROUTE_MODULES ci-dessous ;
//   3. ajouter ses chemins dans frontend/src/config/endpoints.js.
//
// GET /api/v1/routes (dev uniquement) liste toutes les routes montées.

import { Router, type RequestHandler } from "express";
import { authenticate } from "../middlewares/authenticate.js";
import { env } from "../config/env.js";

import authRoutes, { publicAuthRoutes } from "./auth.routes.js";
import courseRoutes from "./course.routes.js";
import syncRoutes from "./sync.routes.js";
import fileRoutes from "./file.routes.js";
import assignmentRoutes from "./assignment.routes.js";
import calendarRoutes from "./calendar.routes.js";
import gradingRoutes from "./grading.routes.js";
import moduleRoutes from "./module.routes.js";

export const API_PREFIX = "/api/v1";

interface RouteModule {
  /** Chemin de montage sous API_PREFIX */
  path: string;
  router: Router;
  /** "public" = pas de JWT ; "protected" = authenticate appliqué automatiquement */
  auth: "public" | "protected";
  description: string;
}

export const ROUTE_MODULES: readonly RouteModule[] = [
  { path: "/auth",        router: publicAuthRoutes, auth: "public",    description: "Profils locaux, connexion (hors ligne)" },
  { path: "/auth",        router: authRoutes,       auth: "protected", description: "Profil courant, token Moodle" },
  { path: "/courses",     router: courseRoutes,     auth: "protected", description: "Cours (catalogue en ligne + données locales)" },
  { path: "/modules",     router: moduleRoutes,     auth: "protected", description: "Création d'activités/ressources" },
  { path: "/assignments", router: assignmentRoutes, auth: "protected", description: "Devoirs : brouillon et remise" },
  { path: "/submissions", router: gradingRoutes,    auth: "protected", description: "Remises et notation" },
  { path: "/events",      router: calendarRoutes,   auth: "protected", description: "Calendrier" },
  { path: "/files",       router: fileRoutes,       auth: "protected", description: "Bibliothèque de fichiers" },
  { path: "/sync",        router: syncRoutes,       auth: "protected", description: "Synchronisation Moodle" },
];

const router = Router();

router.get("/health", (_req, res) => res.json({ status: "ok", app: "Moodle Client" }));

for (const mod of ROUTE_MODULES) {
  const guards: RequestHandler[] = mod.auth === "protected" ? [authenticate] : [];
  router.use(mod.path, ...guards, mod.router);
}

// ─── Introspection (développement) ───────────────────────────

interface Layer {
  route?: { path: string; methods: Record<string, boolean> };
}

export const listRoutes = (): { method: string; path: string; auth: string }[] => {
  const out: { method: string; path: string; auth: string }[] = [];
  for (const mod of ROUTE_MODULES) {
    const stack = (mod.router as unknown as { stack: Layer[] }).stack;
    for (const layer of stack) {
      if (!layer.route) continue;
      for (const method of Object.keys(layer.route.methods)) {
        out.push({
          method: method.toUpperCase(),
          path: `${API_PREFIX}${mod.path}${layer.route.path === "/" ? "" : layer.route.path}`,
          auth: mod.auth,
        });
      }
    }
  }
  return out;
};

if (env.isDev) {
  router.get("/routes", (_req, res) => res.json({ routes: listRoutes() }));
}

export default router;
