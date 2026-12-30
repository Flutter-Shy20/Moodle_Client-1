// src/controllers/sync.controller.ts
//
// Deux Maps en mémoire :
//   runningSyncs : email → syncId   — syncs en cours (protection contre doublons)
//   activeSyncs  : syncId → état    — état et events de chaque sync (pour SSE + replay)

import type { RequestHandler, Response } from "express";
import { recordAudit } from "../services/audit.service.js";
import { listPendingItems } from "../sync/pending.js";
import { getAuthContext } from "../middlewares/authenticate.js";
import { v4 as uuidv4 } from "uuid";
import { SyncEngine, type SyncMode, type SyncResult } from "../sync/engine.js";

// ─── État en mémoire ─────────────────────────────────────────

type SseEventName = "progress" | "complete" | "error";

interface SyncSession {
  ownerEmail: string;
  events: { event: SseEventName; data: unknown }[]; // events passés (replay)
  clients: Set<Response>;                            // clients SSE connectés
  status: "running" | "done" | "error";
}

// Protection : un seul sync actif par utilisateur à la fois
// email → syncId
const runningSyncs = new Map<string, string>();

/** true si une synchro tourne pour ce profil (la suppression du profil attend sa fin) */
export const isSyncRunning = (email: string): boolean => runningSyncs.has(email);

// Profils en cours de suppression : aucune synchro ne doit démarrer pendant ce temps.
// Vérification et pose du verrou sont synchrones (ici et dans startSync) : une synchro
// et une suppression ne peuvent donc pas démarrer « en même temps ».
const deletingProfiles = new Set<string>();

/** Pose le verrou de suppression ; false si une synchro tourne déjà pour ce profil */
export const beginProfileDeletion = (email: string): boolean => {
  if (runningSyncs.has(email)) return false;
  deletingProfiles.add(email);
  return true;
};

/** Retire le verrou de suppression (succès ou échec) */
export const endProfileDeletion = (email: string): void => {
  deletingProfiles.delete(email);
};

// Données de chaque sync : syncId → SyncSession
const activeSyncs = new Map<string, SyncSession>();
const SESSION_TTL_MS = 5 * 60 * 1000;

const setStatus = (syncId: string, status: SyncSession["status"]): void => {
  const sync = activeSyncs.get(syncId);
  if (!sync) return;
  sync.status = status;

  // Sync terminée : fermer les flux SSE encore ouverts (sinon ils restent pendus)
  if (status !== "running") {
    for (const client of sync.clients) client.end();
    sync.clients.clear();
    // Reste consultable 5 min (replay pour un client en retard), puis purgée
    setTimeout(() => activeSyncs.delete(syncId), SESSION_TTL_MS).unref();
  }
};

// ─── Lancement d'une synchro (manuelle ou automatique) ───────

export type LaunchOutcome =
  | { ok: true; result: SyncResult }
  | { ok: false; error: unknown };

export type LaunchResult =
  | { status: "blocked"; reason: "deleting" }             // profil en cours de suppression
  | { status: "conflict"; syncId: string }                 // une synchro tourne déjà
  | { status: "started"; syncId: string; done: Promise<LaunchOutcome> };

/**
 * Point d'entrée UNIQUE pour lancer une synchro : le bouton « Synchroniser » (startSync)
 * et la synchro automatique (sync/autoSync.ts) passent par ici, donc par les mêmes
 * verrous (une synchro par profil, aucune synchro pendant la suppression d'un profil).
 */
export const launchSync = (
  email: string,
  options: { mode?: SyncMode; source?: "manual" | "auto" } = {},
): LaunchResult => {
  // Profil en cours de suppression : pas de synchro
  if (deletingProfiles.has(email)) return { status: "blocked", reason: "deleting" };

  // Vérifier qu'une sync ne tourne pas déjà pour cet utilisateur
  const existing = runningSyncs.get(email);
  if (existing) return { status: "conflict", syncId: existing };

  const syncId = uuidv4();

  // Enregistrer dans les deux Maps avant de lancer le moteur
  runningSyncs.set(email, syncId);
  activeSyncs.set(syncId, {
    ownerEmail: email,
    events:  [],
    clients: new Set(),
    status:  "running",
  });

  // Lancer le moteur en arrière-plan — pas d'await
  const engine = new SyncEngine(email, undefined, { mode: options.mode, quiet: options.source === "auto" });

  engine.on("progress", (event: unknown) => {
    _broadcast(syncId, "progress", event);
  });

  engine.on("done", (event: unknown) => {
    _broadcast(syncId, "complete", event);
    setStatus(syncId, "done");
    runningSyncs.delete(email); // libérer le verrou
  });

  engine.on("error", (event: unknown) => {
    _broadcast(syncId, "error", event);
    setStatus(syncId, "error");
    runningSyncs.delete(email); // libérer le verrou même en cas d'erreur
  });

  const source = options.source ?? "manual";
  const done = engine.run().then(
    (result): LaunchOutcome => ({ ok: true, result }),
    (error: unknown): LaunchOutcome => {
      // Erreur déjà émise via event "error" — s'assurer que le verrou est libéré
      runningSyncs.delete(email);
      return { ok: false, error };
    },
  ).then(async (outcome) => {
    await auditSync(engine, email, source, outcome);
    return outcome;
  });

  return { status: "started", syncId, done };
};

// Journal d'activité : chaque synchro lancée à la main ; une synchro automatique
// seulement si elle a changé quelque chose ou a échoué (sinon une ligne toutes les 15 s).
const auditSync = async (
  engine: SyncEngine,
  email: string,
  source: "manual" | "auto",
  outcome: LaunchOutcome,
): Promise<void> => {
  if (deletingProfiles.has(email)) return; // base sur le point d'être supprimée
  if (outcome.ok) {
    const { pushed, pulled, conflicts, errors, mode } = outcome.result;
    const changed = pushed + pulled + conflicts + errors.length > 0;
    if (source === "auto" && !changed) return;
    await recordAudit(engine.prisma, {
      action: "sync.run", category: "sync", source: source === "auto" ? "auto" : "user",
      status: errors.length ? "FAILURE" : "SUCCESS",
      detail: { mode: mode ?? "full", pushed, pulled, conflicts, errors: errors.length },
    });
    return;
  }
  const code = outcome.error instanceof Error && "code" in outcome.error ? String(outcome.error.code) : "UNKNOWN";
  await recordAudit(engine.prisma, {
    action: "sync.run", category: "sync", source: source === "auto" ? "auto" : "user",
    status: "FAILURE", detail: { code: code.slice(0, 40) },
  });
};

// ─── POST /api/sync/start ────────────────────────────────────

export const startSync: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { email } = auth.user;

  const launched = launchSync(email, { mode: "full", source: "manual" });

  if (launched.status === "blocked") {
    return res.status(409).json({ error: "This profile is being deleted." });
  }
  if (launched.status === "conflict") {
    return res.status(409).json({
      error: "A sync is already running for this user. Connect to the existing sync to follow progress.",
      syncId: launched.syncId,
    });
  }

  res.status(202).json({ syncId: launched.syncId });
};

// ─── GET /api/sync/:id/progress — stream SSE ─────────────────

export const getSyncProgress: RequestHandler = (req, res) => {
  const { email } = getAuthContext(req).user;
  const sync = activeSyncs.get(String(req.params.id));

  // Ne pas révéler si l'identifiant d'une sync d'un autre utilisateur existe.
  if (!sync || sync.ownerEmail !== email) {
    return res.status(404).json({ error: "Sync session not found" });
  }

  // Headers SSE
  res.setHeader("Content-Type",      "text/event-stream");
  res.setHeader("Cache-Control",     "no-cache");
  res.setHeader("Connection",        "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // désactive le buffering nginx/proxy

  res.flushHeaders();

  // Rejouer tous les events passés pour les clients arrivés en retard
  for (const { event, data } of sync.events) {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }

  // Si la sync est déjà terminée, fermer immédiatement après le replay
  if (sync.status === "done" || sync.status === "error") {
    return res.end();
  }

  // Enregistrer ce client pour les futurs events
  sync.clients.add(res);

  // Nettoyage à la déconnexion du client SSE
  req.on("close", () => {
    sync.clients.delete(res);
  });
};

// ─── GET /api/sync/logs ──────────────────────────────────────

export const getSyncLogs: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const logs = await auth.prisma.syncLog.findMany({
    orderBy: { startedAt: "desc" },
    take:    50,
  });
  // Un journal resté « RUNNING » alors qu'aucune synchro ne tourne : le backend a été
  // arrêté en pleine synchro. On l'affiche comme interrompu (au lieu de « en cours » pour toujours).
  const running = runningSyncs.has(auth.user.email);
  res.json({
    logs: logs.map((log) => (log.status === "RUNNING" && !running ? { ...log, status: "INTERRUPTED" } : log)),
  });
};

// ─── GET /api/sync/status ────────────────────────────────────
// Permet au frontend de savoir si une sync tourne déjà avant d'en lancer une

export const getSyncStatus: RequestHandler = (req, res) => {
  const { email } = getAuthContext(req).user;
  const runningSyncId = runningSyncs.get(email) ?? null;

  res.json({
    running:  runningSyncId !== null,
    syncId:   runningSyncId,
  });
};

// ─── Helper interne ──────────────────────────────────────────

const _broadcast = (syncId: string, event: SseEventName, data: unknown): void => {
  const sync = activeSyncs.get(syncId);
  if (!sync) return;

  // Stocker pour replay des futurs clients SSE
  sync.events.push({ event, data });

  // Envoyer à tous les clients SSE actuellement connectés
  const message = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sync.clients) {
    client.write(message);
  }
};

// ─── GET /api/sync/pending ───────────────────────────────────
// Modifications locales pas encore envoyées à Moodle (envoyées à la prochaine synchro)

export const getPendingItems: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  res.json({ items: await listPendingItems(auth.prisma) });
};
