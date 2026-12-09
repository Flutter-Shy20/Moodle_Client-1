// src/types/auth.ts
// Types partagés liés à l'authentification locale.

/** Rôles possibles d'un profil local (cf. prisma/master/schema.prisma → Profile.role) */
export type Role = "STUDENT" | "TEACHER" | "ADMIN";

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
