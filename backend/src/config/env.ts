// src/config/env.ts
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Racine du backend, indépendante du répertoire courant du terminal.
// Fonctionne depuis src/ en développement et dist/ en production.
const BACKEND_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);

const VALID_ENVS = ["development", "production", "test"] as const;
type NodeEnv = (typeof VALID_ENVS)[number];

const isValidEnv = (value: string | undefined): value is NodeEnv =>
  (VALID_ENVS as readonly string[]).includes(value ?? "");

const NODE_ENV = process.env.NODE_ENV;
if (!isValidEnv(NODE_ENV)) {
  throw new Error(
    `Invalid NODE_ENV: "${NODE_ENV}". Must be one of: ${VALID_ENVS.join(", ")}`
  );
}

const REQUIRED = [
  "NODE_ENV", "JWT_SECRET", "MOODLE_URL", "MOODLE_SERVICE", "HOST",
  "ENCRYPTION_KEYS", "ACTIVE_KEY_ID",
] as const;
for (const key of REQUIRED) {
  if (!process.env[key]) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
}

/** Variable déjà vérifiée par la boucle REQUIRED ci-dessus */
const required = (key: (typeof REQUIRED)[number]): string => process.env[key] as string;

// ─── Secret JWT : obligatoire, assez long, et pas la valeur d'exemple ───
// Générer : node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
const JWT_SECRET = required("JWT_SECRET");
const WEAK_SECRET_MARKERS = ["change_this", "changeme", "your_secret", "secret"];
if (
  JWT_SECRET.length < 32 ||
  WEAK_SECRET_MARKERS.some((m) => JWT_SECRET.toLowerCase().startsWith(m)) ||
  // ancienne valeur publiée dans .env.example
  JWT_SECRET.includes("77f6f5045e1271e62f212c4d555d45b19564843609c94f48017afd7166c242f3")
) {
  throw new Error(
    "JWT_SECRET is missing, too short (< 32 chars) or still the example value. " +
      "Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\""
  );
}

// ─── CORS : origines exactes, normalisées et validées au démarrage ───
// Une origine = schéma + hôte + port, sans chemin ni slash final.
// "http://localhost" et "http://localhost:5173" sont deux origines différentes.
const DEFAULT_CORS_ORIGINS = [
  "http://localhost:5173", // Vite (frontend en développement)
  "http://127.0.0.1:5173",
];

const normalizeCorsOrigin = (entry: string): string => {
  let url: URL;
  try {
    url = new URL(entry);
  } catch {
    throw new Error(`Invalid CORS_ORIGIN entry "${entry}": not a valid URL (expected e.g. http://localhost:5173).`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`Invalid CORS_ORIGIN entry "${entry}": scheme must be http or https.`);
  }
  return url.origin; // schéma + hôte + port (port par défaut omis), sans slash final
};

const parseCorsOrigins = (raw: string | undefined): readonly string[] => {
  if (!raw?.trim()) return DEFAULT_CORS_ORIGINS;
  const entries = raw.split(",").map((o) => o.trim()).filter(Boolean);
  if (entries.includes("*")) {
    if (NODE_ENV === "production") {
      throw new Error('CORS_ORIGIN="*" is not allowed in production. List the exact frontend origins.');
    }
    return ["*"];
  }
  return [...new Set(entries.map(normalizeCorsOrigin))];
};

const CORS_ORIGIN = parseCorsOrigins(process.env.CORS_ORIGIN);

// ─── Limite d'essais au login (middlewares/rateLimit.ts) ───
const positiveInt = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`${key} must be a positive integer (got "${raw}")`);
  }
  return n;
};
const LOGIN_MAX_ATTEMPTS = positiveInt("LOGIN_MAX_ATTEMPTS", 5);
const LOGIN_LOCK_MINUTES = positiveInt("LOGIN_LOCK_MINUTES", 15);

const RELATIVE_DATABASE_DIR = process.env.DATABASE_DIR ?? "./data";

const DATABASE_DIR = path.isAbsolute(RELATIVE_DATABASE_DIR)
  ? path.resolve(RELATIVE_DATABASE_DIR)
  : path.resolve(BACKEND_ROOT, RELATIVE_DATABASE_DIR);
export const env = {
  BACKEND_ROOT,
  NODE_ENV,
  CLIENT_PORT: process.env.CLIENT_PORT ? Number(process.env.CLIENT_PORT) : 5000,
  // HOST="true" pour exposer sur le réseau (Docker, Electron, WiFi)
  // HOST non défini ou "false" → localhost uniquement
  HOST: process.env.HOST === "true",

  // Base master — registre des profils
  DATABASE_DIR,
  RELATIVE_DATABASE_DIR,
  MASTER_DB_URL: `file:${path.join(DATABASE_DIR, "master.db")}`,

  // Moodle — URL et service fixes pour toute l'instance
  // Configurés une fois dans .env, jamais stockés par profil
  MOODLE_URL: required("MOODLE_URL").replace(/\/$/, ""), // retirer slash final
  MOODLE_SERVICE: required("MOODLE_SERVICE"),

  // Auth locale
  JWT_SECRET,

  // Trousseau de clés AES-256 : lu et validé UNIQUEMENT par config/keys.ts
  ENCRYPTION_KEYS: required("ENCRYPTION_KEYS"),
  ACTIVE_KEY_ID: required("ACTIVE_KEY_ID"),

  // OBSOLÈTE — uniquement pour relire les anciens tokens enc:v1: (rechiffrés en v2 au login).
  // À supprimer quand plus aucun profil n'a de token enc:v1:.
  TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY || null,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "1d",

  // CORS — origines exactes (schéma + hôte + port), normalisées au démarrage
  CORS_ORIGIN,

  // Limite d'essais : N échecs, puis blocage pendant M minutes (par profil et par IP)
  LOGIN_MAX_ATTEMPTS,
  LOGIN_LOCK_MINUTES,

  isDev: NODE_ENV === "development",
  isProd: NODE_ENV === "production",
  isTest: NODE_ENV === "test",
} as const;

export type Env = typeof env;
