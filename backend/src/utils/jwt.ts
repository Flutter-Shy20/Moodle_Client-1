// src/utils/jwt.ts
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import type { AuthUser } from "../types/auth.js";

/**
 * Génère un JWT local pour une session client (pas le token Moodle).
 * Contient : id, email, username, role — tout ce dont les middlewares ont besoin.
 */
export const signJwt = (payload: AuthUser): string =>
  jwt.sign(payload, env.JWT_SECRET, {
    // ex: "1d", "12h" — format de la lib "ms", validé à l'exécution par jsonwebtoken
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });

/**
 * Vérifie et décode un JWT local.
 * Lève une erreur si invalide ou expiré — propagée par Express 5.
 * Le payload contient aussi iat/exp, ajoutés par jsonwebtoken.
 */
export const verifyJwt = (token: string): AuthUser =>
  jwt.verify(token, env.JWT_SECRET) as AuthUser;
