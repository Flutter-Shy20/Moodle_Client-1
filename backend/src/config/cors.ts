// src/config/cors.ts
import cors from "cors";
import { env } from "./env.js";
import { HttpError } from "../utils/errors.js";

// Signature de l'option "origin" sous forme de fonction (type non exporté par @types/cors)
type OriginResolver = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
) => void;

/** Même normalisation que dans env.ts ; null si l'en-tête Origin n'est pas une URL http(s) (ex : "null"). */
const normalizeRequestOrigin = (origin: string): string | null => {
  try {
    const url = new URL(origin);
    return url.protocol === "http:" || url.protocol === "https:" ? url.origin : null;
  } catch {
    return null;
  }
};

const resolveOrigin: OriginResolver = (origin, callback) => {
  // Pas d'en-tête Origin : curl, Postman, appels serveur à serveur. CORS protège les navigateurs.
  if (!origin) return callback(null, true);
  if (env.CORS_ORIGIN.includes("*")) return callback(null, true);

  // Comparaison EXACTE de l'origine entière (plus de startsWith)
  const normalized = normalizeRequestOrigin(origin);
  if (normalized !== null && env.CORS_ORIGIN.includes(normalized)) return callback(null, true);

  callback(new HttpError(403, `CORS: origin ${origin} not allowed`));
};

export const corsOptions = cors({
  origin: resolveOrigin,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
});
