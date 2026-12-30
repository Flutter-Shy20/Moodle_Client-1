// src/sync/autoSync.ts
// Instance unique du planificateur, branchée sur le vrai moteur de synchronisation.
// Réglages optionnels (.env) :
//   AUTO_SYNC=false            → désactive la synchronisation automatique
//   AUTO_SYNC_TICK_MS          → fréquence de vérification (défaut 15000)
//   AUTO_SYNC_FULL_EVERY_MS    → synchro complète périodique (défaut 900000 = 15 min)

import { checkMoodleReachable } from "../config/moodleApi.js";
import type { UserDb } from "../config/db.js";
import { isSyncRunning, launchSync } from "../controllers/sync.controller.js";
import { createAutoSyncScheduler, type SchedulerConfig } from "./autoSyncScheduler.js";
import { countPendingItems } from "./pending.js";

const positive = (value: string | undefined): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export const autoSyncEnabled = process.env.AUTO_SYNC !== "false";

const config: Partial<SchedulerConfig> = {};
const tickMs = positive(process.env.AUTO_SYNC_TICK_MS);
const fullEveryMs = positive(process.env.AUTO_SYNC_FULL_EVERY_MS);
if (tickMs) config.tickMs = tickMs;
if (fullEveryMs) config.fullEveryMs = fullEveryMs;

export const autoSync = createAutoSyncScheduler<UserDb>({
  launch: launchSync,
  countPending: countPendingItems,
  isReachable: checkMoodleReachable,
  isRunning: isSyncRunning,
  config,
});
