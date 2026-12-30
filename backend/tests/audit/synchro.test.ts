import { afterEach, describe, expect, it, vi } from "vitest";
import { launchSync } from "../../src/controllers/sync.controller.js";
import { createTestProfile, dbOf } from "../helpers/db.js";
import { mockMoodle } from "../helpers/sync.js";

const moodleJoignable = () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
  mockMoodle({ core_webservice_get_site_info: { siteurl: "http://moodle.test", sitename: "Moodle test" } });
};

const lancer = async (email: string, source: "manual" | "auto") => {
  const launched = launchSync(email, { mode: "push", source });
  if (launched.status !== "started") throw new Error(launched.status);
  return launched.done;
};

afterEach(() => vi.unstubAllGlobals());

describe("Journal d'activité : synchronisations", () => {
  it("une synchro lancée à la main est notée, même si elle n'a rien changé", async () => {
    const p = await createTestProfile();
    moodleJoignable();
    await lancer(p.email, "manual");
    const rows = await dbOf(p).auditLog.findMany();
    expect(rows).toEqual([expect.objectContaining({ action: "sync.run", source: "user", status: "SUCCESS" })]);
    expect(JSON.parse(rows[0]!.detail!)).toMatchObject({ mode: "push", pushed: 0, pulled: 0 });
  });

  it("une synchro automatique qui n'a rien fait n'est pas notée", async () => {
    const p = await createTestProfile();
    moodleJoignable();
    await lancer(p.email, "auto");
    expect(await dbOf(p).auditLog.count()).toBe(0);
  });

  it("une synchro automatique en échec est notée", async () => {
    const p = await createTestProfile();
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
    mockMoodle({ core_webservice_get_site_info: new Error("panne") });
    await lancer(p.email, "auto");
    expect(await dbOf(p).auditLog.findMany()).toEqual([
      expect.objectContaining({ action: "sync.run", source: "auto", status: "FAILURE" }),
    ]);
  });
});
