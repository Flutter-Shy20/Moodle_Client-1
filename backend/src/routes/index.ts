// src/routes/index.ts
// ─────────────────────────────────────────────────────────────
// REGISTRE CENTRAL DES ROUTES API
// ─────────────────────────────────────────────────────────────
// Toutes les routes de l'API sont déclarées ICI, et nulle part ailleurs :
//   - un seul préfixe (API_PREFIX = "/api/v1"), monté dans app.ts ;
//   - l'authentification (JWT local) est appliquée ici selon le champ "auth",
//     les fichiers *.routes.ts ne l'appliquent plus eux-mêmes ;
//   - les routes publiques sont explicitement marquées "public" ;
//   - chaque module protégé déclare OBLIGATOIREMENT ses rôles ("roles") : le registre
//     applique authenticate puis authorize(...roles). Un module sans rôles ne compile pas.
//     Une route plus stricte que son module ajoute authorize(...) dans son fichier
//     *.routes.ts (ex : création de cours = STAFF_ROLES).
//
// Pour ajouter un module :
//   1. créer src/routes/xxx.routes.ts (Router sans authenticate) ;
//   2. l'ajouter dans ROUTE_MODULES ci-dessous, avec ses rôles ;
//   3. ajouter ses chemins dans frontend/src/config/endpoints.js.
//
// GET /api/v1/routes (dev uniquement) liste toutes les routes montées, avec leurs rôles.

import { Router, type RequestHandler } from "express";
import { authenticate } from "../middlewares/authenticate.js";
import { authorize, getAllowedRoles } from "../middlewares/authorize.js";
import { auditTrail } from "../middlewares/auditTrail.js";
import { env } from "../config/env.js";
import { ALL_ROLES, type Role } from "../types/auth.js";

import authRoutes, { publicAuthRoutes } from "./auth.routes.js";
import courseRoutes from "./course.routes.js";
import syncRoutes from "./sync.routes.js";
import fileRoutes from "./file.routes.js";
import assignmentRoutes from "./assignment.routes.js";
import calendarRoutes from "./calendar.routes.js";
import gradingRoutes from "./grading.routes.js";
import moduleRoutes from "./module.routes.js";
import noteRoutes from "./note.routes.js";
import completionRoutes from "./completion.routes.js";
import forumRoutes from "./forum.routes.js";
import readingRoutes from "./reading.routes.js";
import auditRoutes from "./audit.routes.js";

export const API_PREFIX = "/api/v1";

interface RouteModuleBase {
  /** Chemin de montage sous API_PREFIX */
  path: string;
  router: Router;
  description: string;
}

/** Module public : pas de JWT, donc pas de rôle possible */
interface PublicRouteModule extends RouteModuleBase {
  auth: "public";
  roles?: never;
}

/** Module protégé : authenticate + authorize(...roles) appliqués automatiquement */
interface ProtectedRouteModule extends RouteModuleBase {
  auth: "protected";
  /** Rôles autorisés sur tout le module (au moins un). ALL_ROLES = tout utilisateur connecté */
  roles: readonly [Role, ...Role[]];
}

type RouteModule = PublicRouteModule | ProtectedRouteModule;

export const ROUTE_MODULES: readonly RouteModule[] = [
  { path: "/auth",        router: publicAuthRoutes, auth: "public",                          description: "Profils locaux, connexion (hors ligne)" },
  { path: "/auth",        router: authRoutes,       auth: "protected", roles: ALL_ROLES,     description: "Profil courant, token Moodle" },
  // POST /courses (création) : STAFF_ROLES, dans course.routes.ts
  { path: "/courses",     router: courseRoutes,     auth: "protected", roles: ALL_ROLES,     description: "Cours (catalogue en ligne + données locales)" },
  // Seule route du module : création d'activité, STAFF_ROLES dans module.routes.ts
  { path: "/modules",     router: moduleRoutes,     auth: "protected", roles: ALL_ROLES,     description: "Création d'activités/ressources" },
  { path: "/assignments", router: assignmentRoutes, auth: "protected", roles: ALL_ROLES,     description: "Devoirs : brouillon et remise" },
  // PUT /submissions/:id/grade : STAFF_ROLES, dans grading.routes.ts
  { path: "/submissions", router: gradingRoutes,    auth: "protected", roles: ALL_ROLES,     description: "Remises et notation" },
  { path: "/events",      router: calendarRoutes,   auth: "protected", roles: ALL_ROLES,     description: "Calendrier" },
  { path: "/files",       router: fileRoutes,       auth: "protected", roles: ALL_ROLES,     description: "Bibliothèque de fichiers" },
  { path: "/sync",        router: syncRoutes,       auth: "protected", roles: ALL_ROLES,     description: "Synchronisation Moodle" },
  { path: "/notes",       router: noteRoutes,       auth: "protected", roles: ALL_ROLES,     description: "Notes personnelles (locales)" },
  { path: "/completion",  router: completionRoutes, auth: "protected", roles: ALL_ROLES,     description: "Progression des cours (achèvement)" },
  { path: "/forums",      router: forumRoutes,      auth: "protected", roles: ALL_ROLES,     description: "Forums des cours (lecture hors ligne, réponses envoyées à la synchro)" },
  { path: "/reading",     router: readingRoutes,    auth: "protected", roles: ALL_ROLES,     description: "Reprendre la lecture (local)" },
  { path: "/audit",       router: auditRoutes,      auth: "protected", roles: ALL_ROLES,     description: "Journal d'activité du profil" },
];

const router = Router();

router.get("/health", (_req, res) => res.json({ status: "ok", app: "Moodle Client" }));

for (const mod of ROUTE_MODULES) {
  // auditTrail juste après authenticate : il voit aussi les refus d'authorize (403)
  const guards: RequestHandler[] =
    mod.auth === "protected" ? [authenticate, auditTrail(mod.path), authorize(...mod.roles)] : [];
  router.use(mod.path, ...guards, mod.router);
}

// ─── Introspection (développement) ───────────────────────────

interface Layer {
  route?: {
    path: string;
    methods: Record<string, boolean>;
    stack?: { handle: unknown }[];
  };
}

export interface RouteInfo {
  method: string;
  path: string;
  auth: "public" | "protected";
  /** Rôles réellement exigés ([] pour une route publique) */
  roles: Role[];
}

export const listRoutes = (): RouteInfo[] => {
  const out: RouteInfo[] = [];
  for (const mod of ROUTE_MODULES) {
    const stack = (mod.router as unknown as { stack: Layer[] }).stack;
    for (const layer of stack) {
      if (!layer.route) continue;

      // Rôles effectifs = ceux du module, restreints par chaque authorize posé sur la route
      let roles: Role[] = mod.auth === "protected" ? [...mod.roles] : [];
      for (const { handle } of layer.route.stack ?? []) {
        const routeRoles = getAllowedRoles(handle);
        if (routeRoles) roles = roles.filter((r) => routeRoles.includes(r));
      }

      for (const method of Object.keys(layer.route.methods)) {
        out.push({
          method: method.toUpperCase(),
          path: `${API_PREFIX}${mod.path}${layer.route.path === "/" ? "" : layer.route.path}`,
          auth: mod.auth,
          roles,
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
