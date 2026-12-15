// src/config/env.ts
import "dotenv/config";
import path from "path";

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

const REQUIRED = ["NODE_ENV", "JWT_SECRET", "MOODLE_URL", "MOODLE_SERVICE", "HOST"] as const;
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

const RELATIVE_DATABASE_DIR = process.env.DATABASE_DIR ?? "./data";
const DATABASE_DIR = path.resolve(RELATIVE_DATABASE_DIR);

export const env = {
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

  // Clé de chiffrement des tokens Moodle stockés en base locale.
  // Optionnelle : à défaut, une clé est dérivée de JWT_SECRET (changer JWT_SECRET
  // oblige alors chaque profil à renouveler son token Moodle).
  TOKEN_ENCRYPTION_KEY: process.env.TOKEN_ENCRYPTION_KEY || null,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "1d",

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim())
    : ["http://localhost", "http://127.0.0.1"],

  isDev: NODE_ENV === "development",
  isProd: NODE_ENV === "production",
  isTest: NODE_ENV === "test",
} as const;

export type Env = typeof env;
