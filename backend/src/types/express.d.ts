// src/types/express.d.ts
// Ajoute à Request les propriétés injectées par le middleware authenticate.
// Elles sont optionnelles : seules les routes protégées les reçoivent.
// Dans un contrôleur protégé, utiliser getAuthContext(req) (middlewares/authenticate)
// pour les récupérer typées et non nulles.

import type { UserDb } from "../config/db.js";
import type { AuthUser } from "./auth.js";

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      prisma?: UserDb;
      moodleToken?: string | null;
    }
  }
}

export {};
