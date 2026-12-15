import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, vi } from "vitest";

// Moodle est toujours simulé : aucun test ne fait d'appel réseau.
vi.mock("../src/config/moodleApi.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/config/moodleApi.js")>();
  return { ...actual, moodleFetch: vi.fn().mockRejectedValue(new Error("Moodle injoignable (test)")) };
});

const dataDir = mkdtempSync(path.join(tmpdir(), "moodle-client-test-"));

// TOUTES les variables lues par env.ts sont fixées ici. Ainsi, le vrai .env du
// développeur (chargé par dotenv, qui n'écrase jamais une variable déjà définie)
// ne peut pas influencer les tests, ni pointer vers data/.
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_DIR: dataDir,
  JWT_SECRET: `test-jwt-secret-${"x".repeat(40)}`,
  JWT_EXPIRES_IN: "1d",
  MOODLE_URL: "http://moodle.test",
  MOODLE_SERVICE: "moodle_mobile_app",
  HOST: "false",
  CORS_ORIGIN: "http://localhost:5173",
  ENCRYPTION_KEYS: `v1:${Buffer.alloc(32, 1).toString("base64")}`,
  ACTIVE_KEY_ID: "v1",
  TOKEN_ENCRYPTION_KEY: "",
});

afterAll(async () => {
  const { disconnectAll } = await import("../src/config/db.js");
  await disconnectAll();
  rmSync(dataDir, { recursive: true, force: true });
});