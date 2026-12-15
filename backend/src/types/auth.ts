// src/types/auth.ts
// Types partagés liés à l'authentification locale.

/** Rôles possibles d'un profil local (cf. prisma/master/schema.prisma → Profile.role) */
export type Role = "STUDENT" | "TEACHER" | "ADMIN";

/** Tous les rôles : route accessible à tout utilisateur connecté */
export const ALL_ROLES = ["STUDENT", "TEACHER", "ADMIN"] as const satisfies readonly Role[];

/** Enseignants et administrateurs : création de contenu, notation */
export const STAFF_ROLES = ["TEACHER", "ADMIN"] as const satisfies readonly Role[];

/**
 * Contenu du JWT local (pas le token Moodle).
 * Injecté dans req.user par le middleware authenticate.
 */
export interface AuthUser {
  id: number;
  email: string;
  username: string;
  role: Role;
}
