// src/sync/autoSync.ts
// Instance unique du planificateur, branchée sur le vrai moteur de synchronisation.
// Réglages optionnels (.env) :
//   AUTO_SYNC=false            → désactive la synchronisation automatique
//   AUTO_SYNC_TICK_MS          → fréquence de vérification (défaut 15000)
//   AUTO_SYNC_REMOTE_CHECK_MS  → fréquence de détection des changements Moodle
//   AUTO_SYNC_FULL_EVERY_MS    → synchro complète périodique (défaut 900000 = 15 min)

import { checkMoodleReachable, moodleFetch } from "../config/moodleApi.js";
import type { UserDb } from "../config/db.js";
import { isSyncRunning, launchSync } from "../controllers/sync.controller.js";
import { createAutoSyncScheduler, type SchedulerConfig } from "./autoSyncScheduler.js";
import { countPendingItems } from "./pending.js";
import { decryptSecret } from "../utils/secretBox.js";

const positive = (value: string | undefined): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export const autoSyncEnabled = process.env.AUTO_SYNC !== "false";

const config: Partial<SchedulerConfig> = {};
const tickMs = positive(process.env.AUTO_SYNC_TICK_MS);
const fullEveryMs = positive(process.env.AUTO_SYNC_FULL_EVERY_MS);
const remoteCheckMs = positive(process.env.AUTO_SYNC_REMOTE_CHECK_MS);
if (tickMs) config.tickMs = tickMs;
if (fullEveryMs) config.fullEveryMs = fullEveryMs;
if (remoteCheckMs) config.remoteCheckMs = remoteCheckMs;

export const autoSync = createAutoSyncScheduler<UserDb>({
  launch: launchSync,
  countPending: countPendingItems,
  getServerRevision: async (db) => {
    const user = await db.localUser.findFirst();
    if (!user) throw new Error("Aucun utilisateur local pour vérifier les changements Moodle.");
    const token = decryptSecret(user.moodleToken);
    if (!token) throw new Error("Jeton Moodle illisible.");
    const { data } = await moodleFetch<{ revision?: string }>("local_offline_sync_get_revision", {}, token);
    if (!data.revision) throw new Error("Moodle n'a pas retourné de version de synchronisation.");
    return data.revision;
  },
  isReachable: checkMoodleReachable,
  isRunning: isSyncRunning,
  config,
});
