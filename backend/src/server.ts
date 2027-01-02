// src/server.ts
import os from "os";
import app from "./app.js";
import { env } from "./config/env.js";
import { disconnectAll, masterDb } from "./config/db.js";
import { migrateAllUserDbs, migrateMasterDb } from "./scripts/migrate-user.js";
import { sealLegacyPasswordHashes } from "./scripts/seal-passwords.js";
import { migrateMediaFolders } from "./scripts/migrate-media.js";
import { purgePendingDeletes } from "./db/pendingDelete.js";
import fs from "fs";
import { autoSync, autoSyncEnabled } from "./sync/autoSync.js";
import { startLanDiscovery } from "./network/lanDiscovery.js";

// Assurer que le dossier data/ existe au démarrage
if (!fs.existsSync(env.DATABASE_DIR)) {
  fs.mkdirSync(env.DATABASE_DIR, { recursive: true });
}

// Fichiers de profils supprimés qui étaient encore verrouillés (Windows)
const purged = purgePendingDeletes();
if (purged) console.log(`🗑️  Pending deletions processed: ${purged}`);

// Préparer les bases AVANT toute requête : chiffrement (AES-256) puis migrations,
// master.db d'abord, puis chaque base user. Un profil en échec est bloqué (503).
console.log("⏳ Preparing databases (encryption + migrations)...");
await migrateMasterDb();
const profiles = await masterDb.profile.findMany({ select: { email: true, dbPath: true } });
const { migrated, encrypted, failed } = await migrateAllUserDbs(profiles);
console.log(
  `✅ Databases OK — master + ${migrated} profile(s)` +
    (encrypted ? `, ${encrypted} (re)encrypted` : "") +
    (failed.length ? `, ${failed.length} BLOCKED (see errors above)` : "")
);

// Mots de passe : chiffrer les anciens hash bcrypt restés en clair (argon2id au prochain login)
const pw = await sealLegacyPasswordHashes();
if (pw.sealed || pw.failed) {
  console.log(`🔐 Password hashes sealed: ${pw.sealed}${pw.failed ? `, ${pw.failed} failed` : ""}`);
}

// Médias : dossiers uniques par profil + fichiers chiffrés (AES-256-GCM)
const media = await migrateMediaFolders(profiles);
if (media.encrypted || media.failed) {
  console.log(`🔐 Media files encrypted: ${media.encrypted}${media.failed ? `, ${media.failed} failed` : ""}`);
}

const host = env.HOST ? "0.0.0.0" : "127.0.0.1";

const server = app.listen(env.CLIENT_PORT, host, () => {
  console.log(`\n🎓 Moodle Client`);
  console.log(`   Local:   http://localhost:${env.CLIENT_PORT}`);

  // Si exposé sur toutes les interfaces, afficher aussi l'IP réseau (WiFi / Ethernet)
  if (host === "0.0.0.0") {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] ?? []) {
        if (net.family === "IPv4" && !net.internal) {
          console.log(`   Network: http://${net.address}:${env.CLIENT_PORT}`);
        }
      }
    }
  }

  console.log(`\n   ENV      : ${env.NODE_ENV}`);
  console.log(`   MOODLE   : ${env.MOODLE_URL}`);
  console.log(`   SERVICE  : ${env.MOODLE_SERVICE}`);
  console.log(`   DATA DIR : ${env.RELATIVE_DATABASE_DIR}`);
  console.log(`   CORS     : ${env.CORS_ORIGIN.join(", ")}`);
  console.log(`   AUTOSYNC : ${autoSyncEnabled ? "on" : "off"}\n`);
});

if (autoSyncEnabled) autoSync.startLoop();
const lanDiscovery = env.LAN_DISCOVERY_ADVERTISE ? startLanDiscovery(env.MOODLE_URL) : null;

// Arrêt propre — déconnecter toutes les bases SQLite
const shutdown = async (signal: NodeJS.Signals): Promise<void> => {
  console.log(`\n${signal} received — shutting down...`);
  autoSync.stopLoop();
  lanDiscovery?.close();
  server.close(async () => {
    await disconnectAll();
    console.log("All database connections closed.\n");
    process.exit(0);
  });
};

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT",  () => shutdown("SIGINT"));