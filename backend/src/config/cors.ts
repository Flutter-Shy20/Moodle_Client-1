// src/config/cors.ts
import cors from "cors";
import { env } from "./env.js";
import { HttpError } from "../utils/errors.js";

// Signature de l'option "origin" sous forme de fonction (type non exporté par @types/cors)
type OriginResolver = (
  origin: string | undefined,
  callback: (err: Error | null, allow?: boolean) => void
) => void;

const resolveOrigin: OriginResolver = (origin, callback) => {
  if (!origin) return callback(null, true);
  if (env.CORS_ORIGIN.includes("*")) return callback(null, true);

  const isAllowed = env.CORS_ORIGIN.some((allowed) => origin.startsWith(allowed));
  if (isAllowed) return callback(null, true);

  callback(new HttpError(403, `CORS: origin ${origin} not allowed`));
};

export const corsOptions = cors({
  origin: resolveOrigin,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
});
