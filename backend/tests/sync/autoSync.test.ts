import { describe, expect, it } from "vitest";
import {
  createAutoSyncScheduler,
  type AutoLaunch,
  type AutoMode,
  type AutoOutcome,
} from "../../src/sync/autoSyncScheduler.js";

const EMAIL = "a@x.fr";
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

const setup = () => {
  let t = 1_000_000;
  const calls: AutoMode[] = [];
  const world = {
    pending: 0,
    reachable: true,
    running: false,
    revision: "r1",
    /** Ce que fait une synchro : par défaut elle réussit et vide la file d'attente */
    outcome: { ok: true, result: {} } as AutoOutcome,
    clearsPending: true,
  };
  const scheduler = createAutoSyncScheduler<object>({
    now: () => t,
    launch: (_email, { mode }): AutoLaunch => {
      calls.push(mode);
      if (world.outcome.ok && world.clearsPending) world.pending = 0;
      return { status: "started", done: Promise.resolve(world.outcome) };
    },
    countPending: async () => world.pending,
    getServerRevision: async () => world.revision,
    isReachable: async () => world.reachable,
    isRunning: () => world.running,
  });
  scheduler.start(EMAIL, {});
  return { scheduler, calls, world, advance: (ms: number) => { t += ms; } };
};

const fail = (code?: string): AutoOutcome => ({ ok: false, error: Object.assign(new Error("boom"), code ? { code } : {}) });

describe("Synchronisation automatique", () => {
  it("première passe : synchro complète, puis plus rien si rien à faire", async () => {
    const { scheduler, calls } = setup();
    await scheduler.runOne(EMAIL);
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual(["full"]);
  });

  it("modifications en attente → envoi seul (sans PULL)", async () => {
    const { scheduler, calls, world } = setup();
    await scheduler.runOne(EMAIL);
    world.pending = 2;
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual(["full", "push"]);
    expect(scheduler.getState(EMAIL).pending).toBe(0);
  });

  it("une erreur de lecture de la file bloque la synchro et reste visible", async () => {
    const calls: AutoMode[] = [];
    const scheduler = createAutoSyncScheduler<object>({
      launch: (_email, { mode }) => {
        calls.push(mode);
        return { status: "started", done: Promise.resolve({ ok: true, result: {} }) };
      },
      countPending: async () => { throw new Error("sqlite unavailable"); },
      isReachable: async () => true,
      isRunning: () => false,
    });
    scheduler.start(EMAIL, {});

    await scheduler.runOne(EMAIL);

    expect(calls).toEqual([]);
    expect(scheduler.getState(EMAIL)).toMatchObject({
      pending: 0,
      lastError: "Impossible de lire la file de synchronisation : sqlite unavailable",
      failures: 1,
    });
  });

  it("une erreur de vérification après synchro ne présente pas la file comme vide", async () => {
    let countCalls = 0;
    const scheduler = createAutoSyncScheduler<object>({
      launch: () => ({ status: "started", done: Promise.resolve({ ok: true, result: {} }) }),
      countPending: async () => {
        countCalls += 1;
        if (countCalls === 1) return 2;
        throw new Error("sqlite unavailable");
      },
      isReachable: async () => true,
      isRunning: () => false,
    });
    scheduler.start(EMAIL, {});

    await scheduler.runOne(EMAIL);

    expect(scheduler.getState(EMAIL)).toMatchObject({
      pending: 2,
      lastError: "Synchronisation terminée, mais impossible de vérifier la file : sqlite unavailable",
    });
  });

  it("synchro complète périodique : toutes les 15 min, pas avant", async () => {
    const { scheduler, calls, advance } = setup();
    await scheduler.runOne(EMAIL);
    advance(3 * 60_000);
    await scheduler.runOne(EMAIL); // rien en attente, période pas écoulée
    expect(calls).toEqual(["full"]);
    advance(12 * 60_000 + 1000);
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual(["full", "full"]);
  });

  it("un changement de version Moodle déclenche une synchro complète avant les 15 minutes", async () => {
    const { scheduler, calls, world, advance } = setup();
    await scheduler.runOne(EMAIL);
    world.revision = "r2";
    advance(15_000);

    await scheduler.runOne(EMAIL);

    expect(calls).toEqual(["full", "full"]);
  });

  it("si la détection Moodle échoue, l'envoi local et le contrôle périodique restent disponibles", async () => {
    const calls: AutoMode[] = [];
    let pending = 0;
    const scheduler = createAutoSyncScheduler<object>({
      launch: (_email, { mode }) => {
        calls.push(mode);
        pending = 0;
        return { status: "started", done: Promise.resolve({ ok: true, result: {} }) };
      },
      countPending: async () => pending,
      getServerRevision: async () => { throw new Error("fonction Moodle absente"); },
      isReachable: async () => true,
      isRunning: () => false,
    });
    scheduler.start(EMAIL, {});

    await scheduler.runOne(EMAIL);
    pending = 1;
    await scheduler.runOne(EMAIL);

    expect(calls).toEqual(["full", "push"]);
    expect(scheduler.getState(EMAIL).lastError).toContain("fonction Moodle absente");
  });

  it("profil retiré pendant le comptage (déconnexion, suppression) : rien n'est lancé", async () => {
    const calls: AutoMode[] = [];
    const scheduler = createAutoSyncScheduler<object>({
      launch: (_email, { mode }): AutoLaunch => {
        calls.push(mode);
        return { status: "started", done: Promise.resolve({ ok: true, result: {} }) };
      },
      countPending: async () => {
        scheduler.stop(EMAIL); // le profil disparaît pendant que la base est lue
        return 1;
      },
      isReachable: async () => true,
      isRunning: () => false,
    });
    scheduler.start(EMAIL, {});
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual([]);
  });

  it("hors ligne : le moteur n'est pas lancé ; au retour de connexion, synchro complète", async () => {
    const { scheduler, calls, world } = setup();
    world.reachable = false;
    world.pending = 3;
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual([]);
    expect(scheduler.getState(EMAIL)).toMatchObject({ offline: true, pending: 3 });

    world.reachable = true;
    scheduler.trigger(EMAIL, "online");
    await flush();
    expect(calls).toEqual(["full"]);
    expect(scheduler.getState(EMAIL).offline).toBe(false);
  });

  it("échecs répétés → attente croissante, remise à zéro au retour de connexion", async () => {
    const { scheduler, calls, world, advance } = setup();
    world.outcome = fail("AUTRE");
    await scheduler.runOne(EMAIL); // échec 1 → attend 15 s
    await scheduler.runOne(EMAIL); // trop tôt
    expect(calls).toHaveLength(1);
    advance(16_000);
    await scheduler.runOne(EMAIL); // échec 2 → attend 30 s
    advance(20_000);
    await scheduler.runOne(EMAIL); // encore trop tôt
    expect(calls).toHaveLength(2);
    expect(scheduler.getState(EMAIL).failures).toBe(2);

    world.outcome = { ok: true, result: {} };
    scheduler.trigger(EMAIL, "online");
    await flush();
    expect(calls).toHaveLength(3);
    expect(scheduler.getState(EMAIL).failures).toBe(0);
  });

  it("token Moodle expiré → pause, reprise après une nouvelle connexion", async () => {
    const { scheduler, calls, world, advance } = setup();
    world.outcome = fail("TOKEN_EXPIRED");
    await scheduler.runOne(EMAIL);
    advance(600_000);
    await scheduler.runOne(EMAIL);
    expect(calls).toHaveLength(1);
    expect(scheduler.getState(EMAIL).paused).toBe("token");

    world.outcome = { ok: true, result: {} };
    scheduler.trigger(EMAIL, "login");
    await flush();
    expect(calls).toHaveLength(2);
    expect(scheduler.getState(EMAIL).paused).toBeNull();
  });

  it("ne lance rien si une synchro tourne déjà (verrou)", async () => {
    const { scheduler, calls, world } = setup();
    world.running = true;
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual([]);
  });

  it("modifications refusées par Moodle : pas de renvoi toutes les 15 s", async () => {
    const { scheduler, calls, world, advance } = setup();
    await scheduler.runOne(EMAIL); // full initial
    world.pending = 1;
    world.clearsPending = false;   // Moodle refuse : l'élément reste en attente
    await scheduler.runOne(EMAIL); // push 1 : l'élément ne part pas
    expect(calls).toEqual(["full", "push"]);
    expect(scheduler.getState(EMAIL)).toMatchObject({ stuck: true, pending: 1 });

    advance(30_000);
    await scheduler.runOne(EMAIL); // trop tôt pour un nouveau push seul
    expect(calls).toHaveLength(2);

    advance(300_000);              // le délai de 5 min est passé : nouvel envoi seul
    await scheduler.runOne(EMAIL);
    expect(calls).toEqual(["full", "push", "push"]);
  });

  it("des éléments non envoyés signalés par le moteur comptent comme bloqués", async () => {
    const { scheduler, world } = setup();
    world.outcome = { ok: true, result: { errors: [{ entity: "grades" }] } };
    await scheduler.runOne(EMAIL);
    expect(scheduler.getState(EMAIL).lastError).toMatch(/non envoyée/);
  });

  it("un profil sans signe de vie du frontend est retiré", async () => {
    const { scheduler, advance } = setup();
    advance(100_000);
    await scheduler.tick();
    expect(scheduler.getState(EMAIL).active).toBe(false);
  });

  it("le battement du frontend maintient la synchro active", async () => {
    const { scheduler, advance } = setup();
    advance(60_000);
    scheduler.touch(EMAIL);
    advance(60_000);
    await scheduler.tick();
    expect(scheduler.getState(EMAIL).active).toBe(true);
  });
});
