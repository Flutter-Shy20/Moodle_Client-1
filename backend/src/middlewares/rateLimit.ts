// src/middlewares/rateLimit.ts
// ─────────────────────────────────────────────────────────────
// LIMITES D'ESSAIS (express-rate-limit, compteurs en mémoire)
// ─────────────────────────────────────────────────────────────
//   loginProfileLimiter   : LOGIN_MAX_ATTEMPTS échecs par PROFIL, puis blocage LOGIN_LOCK_MINUTES
//   loginIpLimiter        : 4 × LOGIN_MAX_ATTEMPTS échecs par ADRESSE IP (essai d'un mot de
//                           passe sur beaucoup de profils)
//   createProfileLimiter  : création de profil, par IP (envoie le mot de passe Moodle à Moodle)
//   changePasswordLimiter : changement de mot de passe, par utilisateur connecté
//
// Seuls les ÉCHECS comptent (réponse >= 400), et un login réussi remet le compteur
// du profil à zéro (resetProfileOnSuccess) : un utilisateur qui se trompe de temps en
// temps n'est jamais bloqué. Les compteurs repartent à zéro si le serveur redémarre :
// acceptable pour un client local (une seule machine).
//
// Réponse en cas de blocage : 429 + en-têtes RateLimit / Retry-After. Le message ne dit
// jamais si le profil existe.

import { rateLimit, ipKeyGenerator, type Options } from "express-rate-limit";
import type { Request, RequestHandler } from "express";
import { env } from "../config/env.js";
import { masterDb } from "../config/db.js";

const WINDOW_MS = env.LOGIN_LOCK_MINUTES * 60 * 1000;

const tooMany = (what: string): Options["message"] => ({
  error: `Too many failed ${what}. Try again in ${env.LOGIN_LOCK_MINUTES} minute(s).`,
});

const common = {
  windowMs: WINDOW_MS,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true, // seuls les échecs comptent
} as const;

/** Clé IP : regroupe les adresses IPv6 par /56 (sinon une machine a des milliers d'adresses) */
const ipKey = (req: Request): string => ipKeyGenerator(req.ip ?? "unknown");

/**
 * Clé PROFIL : le login accepte l'username OU l'email. On résout le profil dans master.db
 * pour que les deux formes partagent le même compteur (sinon 2 × plus d'essais).
 * Identifiant inconnu → clé dérivée du texte tapé (normalisé).
 */
const profileKey = async (req: Request): Promise<string> => {
  const body = (req.body ?? {}) as { username?: unknown; email?: unknown };
  const raw = typeof body.username === "string" ? body.username
            : typeof body.email === "string"    ? body.email
            : "";
  const typed = raw.trim();
  if (!typed) return `ip:${ipKey(req)}`;

  const profile = await masterDb.profile.findFirst({
    where: { OR: [{ username: typed }, { email: typed.toLowerCase() }] },
    select: { id: true },
  });
  return profile ? `profile:${profile.id}` : `unknown:${typed.toLowerCase()}`;
};

export const loginProfileLimiter = rateLimit({
  ...common,
  limit: env.LOGIN_MAX_ATTEMPTS,
  keyGenerator: profileKey,
  message: tooMany("login attempts for this profile"),
});

/**
 * À placer juste après loginProfileLimiter : quand le login réussit, le compteur
 * d'échecs du profil repart à zéro.
 */
export const resetProfileOnSuccess: RequestHandler = (req, res, next) => {
  res.on("finish", () => {
    if (res.statusCode >= 400) return;
    void profileKey(req)
      .then((key) => loginProfileLimiter.resetKey(key))
      .catch(() => undefined);
  });
  next();
};

export const loginIpLimiter = rateLimit({
  ...common,
  limit: env.LOGIN_MAX_ATTEMPTS * 4,
  keyGenerator: ipKey,
  message: tooMany("login attempts from this address"),
});

export const createProfileLimiter = rateLimit({
  ...common,
  limit: env.LOGIN_MAX_ATTEMPTS,
  keyGenerator: ipKey,
  message: tooMany("profile creation attempts"),
});

/** À placer sur une route protégée : la clé est l'utilisateur connecté (req.user) */
export const changePasswordLimiter = rateLimit({
  ...common,
  limit: env.LOGIN_MAX_ATTEMPTS,
  keyGenerator: (req) => (req.user ? `user:${req.user.email}` : `ip:${ipKey(req)}`),
  message: tooMany("password change attempts"),
});
