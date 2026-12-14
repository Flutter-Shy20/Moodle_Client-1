// src/routes/auth.routes.ts
// Deux routers : public (sans JWT) et protégé. L'authentification est appliquée
// dans src/routes/index.ts, jamais ici.
import { Router } from "express";
import * as auth from "../controllers/auth.controller.js";

// ── Routes publiques (pas de token local requis) ─────────────
export const publicAuthRoutes = Router();

// GET  /api/v1/auth/profiles → liste des profils locaux (écran de sélection)
publicAuthRoutes.get("/profiles", auth.listProfiles);
// POST /api/v1/auth/profiles → créer un profil local (internet + compte Moodle requis)
publicAuthRoutes.post("/profiles", auth.createProfile);
// POST /api/v1/auth/login    → connexion locale (fonctionne hors ligne)
publicAuthRoutes.post("/login", auth.login);

// ── Routes protégées (JWT local requis) ──────────────────────
const router = Router();

// GET   /api/v1/auth/me                   → profil courant
router.get("/me", auth.getMe);
// PATCH /api/v1/auth/me                   → mise à jour du profil (hors ligne OK)
router.patch("/me", auth.updateMe);
// PATCH /api/v1/auth/me/password          → changer le mot de passe local (hors ligne OK)
router.patch("/me/password", auth.changePassword);
// POST  /api/v1/auth/server-token/refresh → renouveler le token Moodle (internet requis)
router.post("/server-token/refresh", auth.refreshMoodleToken);
// GET   /api/v1/auth/moodle-status        → serveur Moodle joignable ?
router.get("/moodle-status", auth.getMoodleStatus);

export default router;
