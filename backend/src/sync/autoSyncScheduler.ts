// src/sync/autoSyncScheduler.ts
// Planificateur de synchronisation automatique (logique pure : toutes les dépendances sont injectées,
// ce qui permet de le tester sans base de données ni Moodle).
//
// Règles :
//  - toutes les tickMs : s'il y a des modifications en attente → PUSH seul (rapide) ;
//  - toutes les fullEveryMs (15 min), à la connexion et au retour de connexion → synchro complète (PUSH puis PULL) ;
//  - Moodle injoignable → on n'appelle pas le moteur (pas de journal d'échecs) ; au retour : synchro complète ;
//  - échec → attente croissante (15 s, 30 s, 60 s... plafonnée) ;
//  - modifications qui restent bloquées (refusées par Moodle, conflit) → on ne réessaie le PUSH seul
//    que toutes les backoffMaxMs, la synchro complète périodique continue normalement ;
//  - token Moodle expiré → pause jusqu'à une nouvelle connexion ;
//  - jamais deux synchros en parallèle pour un profil (verrou du contrôleur) ;
//  - un profil dont le frontend ne donne plus signe de vie depuis staleMs est retiré.

export type AutoMode = "full" | "push";
export type AutoReason = "login" | "online" | "focus" | "local-change" | "manual";
export const AUTO_REASONS: readonly AutoReason[] = ["login", "online", "focus", "local-change", "manual"];

export type AutoOutcome =
  | { ok: true; result: { errors?: readonly unknown[] } }
  | { ok: false; error: unknown };

export type AutoLaunch =
  | { status: "started"; done: Promise<AutoOutcome> }
  | { status: "conflict" | "blocked" };

export interface SchedulerDeps<Db> {
  launch: (email: string, options: { mode: AutoMode; source: "auto" }) => AutoLaunch;
  countPending: (db: Db) => Promise<number>;
  getServerRevision?: (db: Db) => Promise<string>;
  isReachable: () => Promise<boolean>;
  isRunning: (email: string) => boolean;
  now?: () => number;
  config?: Partial<SchedulerConfig>;
}

export interface SchedulerConfig {
  tickMs: number;
  fullEveryMs: number;
  remoteCheckMs: number;
  remoteCheckRetryMs: number;
  backoffBaseMs: number;
  backoffMaxMs: number;
  staleMs: number;
}

export interface AutoSyncState {
  active: boolean;
  running?: boolean;
  /** Modifications locales en attente d'envoi */
  pending?: number;
  /** Moodle injoignable */
  offline?: boolean;
  /** "token" : le token Moodle a expiré, reconnexion nécessaire */
  paused?: "token" | null;
  /** Des modifications n'ont pas pu partir (refus de Moodle, conflit) */
  stuck?: boolean;
  lastSuccessAt?: number | null;
  lastFullAt?: number | null;
  lastError?: string | null;
  failures?: number;
}

interface UserState<Db> {
  db: Db;
  busy: boolean;
  needsFull: boolean;
  lastFullAt: number;
  lastSuccessAt: number | null;
  lastError: string | null;
  failures: number;
  nextAllowedAt: number;
  pushRetryAt: number;
  paused: "token" | null;
  offline: boolean;
  pending: number;
  lastServerRevision: string | null;
  nextRemoteCheckAt: number;
  revisionError: string | null;
  lastSeenAt: number;
}

const errorCode = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : undefined;

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : "Erreur de synchronisation";

export const createAutoSyncScheduler = <Db>(deps: SchedulerDeps<Db>) => {
  const now = deps.now ?? Date.now;
  const cfg: SchedulerConfig = {
    tickMs: 15_000,
    // Une synchro complète enchaîne une douzaine d'étapes et plusieurs appels par cours :
    // toutes les 15 min suffisent (les modifications locales, elles, partent en 15 s).
    fullEveryMs: 15 * 60_000,
    remoteCheckMs: 15_000,
    remoteCheckRetryMs: 60_000,
    backoffBaseMs: 15_000,
    backoffMaxMs: 5 * 60_000,
    staleMs: 90_000,
    ...deps.config,
  };

  const users = new Map<string, UserState<Db>>();
  let timer: ReturnType<typeof setInterval> | null = null;

  const start = (email: string, db: Db): void => {
    users.set(email, {
      db,
      busy: false,
      needsFull: true,
      lastFullAt: 0,
      lastSuccessAt: null,
      lastError: null,
      failures: 0,
      nextAllowedAt: 0,
      pushRetryAt: 0,
      paused: null,
      offline: false,
      pending: 0,
      lastServerRevision: null,
      nextRemoteCheckAt: 0,
      revisionError: null,
      lastSeenAt: now(),
    });
  };

  const stop = (email: string): void => {
    users.delete(email);
  };

  /** Battement du frontend : prouve que l'application est encore ouverte. */
  const touch = (email: string): boolean => {
    const s = users.get(email);
    if (s) s.lastSeenAt = now();
    return !!s;
  };

  const backoff = (s: UserState<Db>, capMs: number): void => {
    s.failures += 1;
    s.nextAllowedAt = now() + Math.min(capMs, cfg.backoffBaseMs * 2 ** (s.failures - 1));
  };

  const runOne = async (email: string): Promise<void> => {
    const s = users.get(email);
    if (!s || s.busy || s.paused) return;
    if (deps.isRunning(email)) return;
    if (now() < s.nextAllowedAt) return;

    s.busy = true;
    try {
      let pendingBefore = 0;
      try {
        pendingBefore = await deps.countPending(s.db);
      } catch (error) {
        s.lastError = `Impossible de lire la file de synchronisation : ${errorText(error)}`;
        backoff(s, cfg.backoffMaxMs);
        return;
      }
      s.pending = pendingBefore;

      const scheduledFullDue = s.needsFull || now() - s.lastFullAt >= cfg.fullEveryMs;
      const pushDue = pendingBefore > 0 && now() >= s.pushRetryAt;

      let reachable: boolean | null = null;
      let serverRevision: string | null = null;
      if (deps.getServerRevision && now() >= s.nextRemoteCheckAt) {
        reachable = await deps.isReachable();
        if (!reachable) {
          s.offline = true;
          s.needsFull = true;
          return;
        }
        try {
          serverRevision = await deps.getServerRevision(s.db);
          s.revisionError = null;
          s.nextRemoteCheckAt = now() + cfg.remoteCheckMs;
        } catch (error) {
          s.revisionError = `Détection des changements Moodle indisponible : ${errorText(error)}`;
          s.nextRemoteCheckAt = now() + cfg.remoteCheckRetryMs;
        }
      }

      const remoteChange = serverRevision !== null &&
        (s.lastServerRevision === null || serverRevision !== s.lastServerRevision);
      const fullDue = scheduledFullDue || remoteChange;
      if (!fullDue && !pushDue) return;

      // Pas de réseau : on n'appelle pas le moteur (pas de journal d'échecs).
      reachable ??= await deps.isReachable();
      if (!reachable) {
        s.offline = true;
        s.needsFull = true; // au retour de Moodle : synchro complète
        return;
      }
      s.offline = false;

      // Profil retiré pendant les attentes (déconnexion, suppression) : on ne lance rien
      if (users.get(email) !== s) return;

      const mode: AutoMode = fullDue ? "full" : "push";
      const launched = deps.launch(email, { mode, source: "auto" });
      if (launched.status !== "started") return; // déjà en cours, ou profil en suppression

      const outcome = await launched.done;
      if (outcome.ok) {
        s.lastSuccessAt = now();
        if (mode === "full") {
          s.lastFullAt = now();
          s.needsFull = false;
          if (serverRevision !== null) s.lastServerRevision = serverRevision;
        }

        let pendingAfter = 0;
        try {
          pendingAfter = await deps.countPending(s.db);
        } catch (error) {
          s.pending = pendingBefore;
          s.lastError = `Synchronisation terminée, mais impossible de vérifier la file : ${errorText(error)}`;
          backoff(s, cfg.backoffMaxMs);
          return;
        }
        s.pending = pendingAfter;

        const rejected = outcome.result.errors?.length ?? 0;
        const stuck = rejected > 0 || (mode === "push" && pendingBefore > 0 && pendingAfter >= pendingBefore);
        if (stuck) {
          // Le moteur a fonctionné, mais certaines modifications ne partent pas : on ne les
          // renvoie pas toutes les 15 s (le PUSH repart avec la synchro complète périodique).
          s.lastError = rejected > 0 ? `${rejected} modification(s) non envoyée(s) à Moodle` : "Des modifications restent en attente";
          s.pushRetryAt = now() + cfg.backoffMaxMs;
        } else {
          s.lastError = null;
          s.pushRetryAt = 0;
        }
        s.failures = 0;
      } else {
        s.lastError = errorText(outcome.error);
        const code = errorCode(outcome.error);
        if (code === "TOKEN_EXPIRED") {
          s.paused = "token";
        } else if (code === "MOODLE_UNREACHABLE") {
          s.offline = true;
          s.needsFull = true;
          backoff(s, 60_000);
        } else {
          backoff(s, cfg.backoffMaxMs);
        }
      }
    } finally {
      s.busy = false;
    }
  };

  /** Événement signalé par le frontend (ou le backend) : réagir sans attendre le prochain tick. */
  const trigger = (email: string, reason: AutoReason): boolean => {
    const s = users.get(email);
    if (!s) return false;
    s.lastSeenAt = now();
    if (reason === "login" || reason === "online") {
      s.needsFull = true;
      s.failures = 0;
      s.nextAllowedAt = 0;
      s.pushRetryAt = 0;
      s.nextRemoteCheckAt = 0;
      s.paused = null;
    } else {
      s.nextAllowedAt = Math.min(s.nextAllowedAt, now());
    }
    void runOne(email);
    return true;
  };

  const tick = async (): Promise<void> => {
    for (const [email, s] of [...users]) {
      if (now() - s.lastSeenAt > cfg.staleMs) {
        users.delete(email); // le frontend ne répond plus : on arrête
        continue;
      }
      await runOne(email);
    }
  };

  const startLoop = (): void => {
    if (timer) return;
    timer = setInterval(() => { void tick(); }, cfg.tickMs);
    timer.unref();
  };

  const stopLoop = (): void => {
    if (timer) clearInterval(timer);
    timer = null;
  };

  const getState = (email: string): AutoSyncState => {
    const s = users.get(email);
    if (!s) return { active: false };
    return {
      active: true,
      running: deps.isRunning(email),
      pending: s.pending,
      offline: s.offline,
      paused: s.paused,
      stuck: s.pending > 0 && now() < s.pushRetryAt,
      lastSuccessAt: s.lastSuccessAt,
      lastFullAt: s.lastFullAt || null,
      lastError: s.lastError ?? s.revisionError,
      failures: s.failures,
    };
  };

  return { start, stop, touch, trigger, tick, startLoop, stopLoop, getState, runOne };
};

export type AutoSyncScheduler<Db> = ReturnType<typeof createAutoSyncScheduler<Db>>;
