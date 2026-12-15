// src/utils/jwt.ts
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import type { AuthUser } from "../types/auth.js";

/** Contenu signé du JWT : l'utilisateur + la version de session ("tv") */
export interface JwtPayload extends AuthUser {
  /** LocalUser.tokenVersion au moment de la signature. Absent sur les anciens JWT. */
  tv?: number;
}

/**
 * Génère un JWT local pour une session client (pas le token Moodle).
 * Contient : id, email, username, role, et tv = LocalUser.tokenVersion.
 * Quand tokenVersion augmente (logout, changement de mot de passe), le JWT est refusé.
 */
export const signJwt = (user: AuthUser, tokenVersion: number): string =>
  jwt.sign({ ...user, tv: tokenVersion } satisfies JwtPayload, env.JWT_SECRET, {
    // ex: "1d", "12h" — format de la lib "ms", validé à l'exécution par jsonwebtoken
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  });

/**
 * Vérifie et décode un JWT local.
 * Lève une erreur si invalide ou expiré — propagée par Express 5.
 * Le payload contient aussi iat/exp, ajoutés par jsonwebtoken.
 */
export const verifyJwt = (token: string): JwtPayload =>
  jwt.verify(token, env.JWT_SECRET) as JwtPayload;
