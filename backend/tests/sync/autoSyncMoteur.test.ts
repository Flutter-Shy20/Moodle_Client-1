import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { SyncEngine } from "../../src/sync/engine.js";
import { autoSync } from "../../src/sync/autoSync.js";
import { apiAs } from "../helpers/api.js";
import { authHeader, createTestProfile, dbOf } from "../helpers/db.js";
import { mockMoodle } from "../helpers/sync.js";

// Moodle joignable : checkMoodleReachable() fait un simple fetch vers le site
const moodleJoignable = () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
  mockMoodle({ core_webservice_get_site_info: { siteurl: "http://moodle.test", sitename: "Moodle test" } });
};

afterEach(() => vi.unstubAllGlobals());

describe("Synchro automatique et historique", () => {
  it("une synchro automatique qui n'a rien fait ne laisse pas de ligne d'historique", async () => {
    const p = await createTestProfile();
    moodleJoignable();
    const result = await new SyncEngine(p.email, p.dbPath, { mode: "push", quiet: true }).run();
    expect(result).toMatchObject({ mode: "push", pushed: 0, pulled: 0 });
    expect(await dbOf(p).syncLog.count()).toBe(0);
  });

  it("la même synchro lancée par le bouton reste dans l'historique", async () => {
    const p = await createTestProfile();
    moodleJoignable();
    await new SyncEngine(p.email, p.dbPath, { mode: "push" }).run();
    expect(await dbOf(p).syncLog.findMany()).toEqual([expect.objectContaining({ status: "SUCCESS" })]);
  });

  it("un échec de synchro automatique reste dans l'historique", async () => {
    const p = await createTestProfile();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    mockMoodle({ core_webservice_get_site_info: new Error("panne") });
    await expect(new SyncEngine(p.email, p.dbPath, { mode: "push", quiet: true }).run()).rejects.toThrow();
    expect(await dbOf(p).syncLog.findMany()).toEqual([expect.objectContaining({ status: "FAILED" })]);
  });
});

describe("Synchro automatique et profil", () => {
  it("supprimer le profil arrête sa synchro automatique", async () => {
    const p = await createTestProfile();
    expect((await apiAs(p, "post", "/sync/auto/start")).body).toEqual({ enabled: true });
    expect(autoSync.getState(p.email).active).toBe(true);

    const res = await request(app).delete(`${API_PREFIX}/auth/me`).set(authHeader(p)).send({ clientPassword: p.password });
    expect(res.status).toBe(204);
    expect(autoSync.getState(p.email).active).toBe(false);
  });

  it("un mauvais mot de passe ne supprime rien et laisse la synchro automatique active", async () => {
    const p = await createTestProfile();
    await apiAs(p, "post", "/sync/auto/start");
    const res = await request(app).delete(`${API_PREFIX}/auth/me`).set(authHeader(p)).send({ clientPassword: "faux" });
    expect(res.status).toBe(400);
    expect(autoSync.getState(p.email).active).toBe(true);
    autoSync.stop(p.email);
  });
});
