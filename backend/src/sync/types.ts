// src/sync/types.ts
// Types partagés par le moteur de synchronisation (engine, pull/*, push/*).

import type { EventEmitter } from "events";
import type { UserDb } from "../config/db.js";
import type { $Enums } from "../../prisma/user/generated/index.js";

/**
 * Contexte construit par SyncEngine.run() et passé à chaque fonction pull/push.
 * moodleSiteUrl absent : moodleFetch le lit depuis env.MOODLE_URL.
 */
export interface SyncContext {
  prisma: UserDb;
  /** Token Moodle de l'utilisateur */
  token: string;
  /** id du LocalUser (base locale) */
  userId: number;
  /** id de l'utilisateur sur Moodle */
  moodleUserId: number | null;
  role: $Enums.UserRole;
  /** Curseur de la dernière sync réussie (Unix, secondes) */
  cursor: number;
  /** Heure serveur Moodle au début de cette sync (Unix, secondes) */
  servertime: number;
  /** Le SyncEngine lui-même, pour émettre des événements "progress" */
  emitter: EventEmitter;
}

export interface PullResult {
  pulled: number;
  conflicts: number;
}

export interface PushResult {
  pushed: number;
  conflicts: number;
}

export type PullStep = (ctx: SyncContext) => Promise<PullResult>;
export type PushStep = (ctx: SyncContext) => Promise<PushResult>;

/** Événement détaillé émis par une étape pull/push (converti en progression par l'engine) */
export interface StepProgressEvent {
  step: string; // "PULL" | "PUSH" | "CONFLICT" | "PUSH_ERROR" | ...
  entity: string;
  status?: string;
  pulled?: number;
  pushed?: number;
  [key: string]: unknown;
}
