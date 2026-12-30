import { afterEach, describe, expect, it, vi } from "vitest";
import { api, apiAs, createAssignment, createCourse } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";
import { mockMoodle } from "../helpers/sync.js";
import { deviceFromUserAgent, purgeOldAudit } from "../../src/services/audit.service.js";

const CHROME_LINUX = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

const login = (username: string, clientPassword: string) =>
  api("post", "/auth/login").set("User-Agent", CHROME_LINUX).send({ username, clientPassword });

/** Le journal est écrit après l'envoi de la réponse : on attend qu'il ait `n` lignes */
const journal = async (p: TestProfile, n = 1) => {
  for (let i = 0; i < 50; i++) {
    const rows = await dbOf(p).auditLog.findMany({ orderBy: { id: "asc" } });
    if (rows.length >= n) return rows;
    await new Promise((r) => setTimeout(r, 10));
  }
  return dbOf(p).auditLog.findMany({ orderBy: { id: "asc" } });
};

afterEach(() => vi.unstubAllGlobals());

describe("Journal d'activité : ce qui est enregistré", () => {
  it("connexion réussie et mot de passe faux, avec l'appareil", async () => {
    const p = await createTestProfile();
    expect((await login(p.username, "mauvais-mdp")).status).toBe(401);
    expect((await login(p.username, p.password)).status).toBe(200);

    const rows = await journal(p, 2);
    expect(rows.map((r) => [r.action, r.status])).toEqual([
      ["auth.login_failed", "FAILURE"],
      ["auth.login", "SUCCESS"],
    ]);
    expect(rows[1]!.device).toBe("Chrome / Linux");
  });

  it("une action qui modifie : élément visé, sans le contenu saisi", async () => {
    const p = await createTestProfile();
    const course = await createCourse(p, "Réseaux");
    const module = await dbOf(p).module.create({ data: { courseId: course.id, name: "Cours 1 : TCP", modType: "resource" } });

    const res = await apiAs(p, "put", `/notes/modules/${module.id}`).send({ content: "secret de révision" });
    expect(res.status).toBe(200);

    const [row] = await journal(p);
    expect(row).toMatchObject({ action: "note.save", category: "note", status: "SUCCESS", entityType: "module", entityId: module.id });
    expect(JSON.stringify(row)).not.toContain("secret de révision");
  });

  it("les lectures ne sont pas enregistrées", async () => {
    const p = await createTestProfile();
    await apiAs(p, "get", "/courses/local");
    await apiAs(p, "get", "/auth/me");
    await new Promise((r) => setTimeout(r, 50));
    expect(await dbOf(p).auditLog.count()).toBe(0);
  });

  it("une action refusée par les droits est notée comme échec de sécurité", async () => {
    const p = await createTestProfile({ role: "STUDENT" });
    const res = await apiAs(p, "put", "/submissions/1/grade").send({ grade: 20 });
    expect(res.status).toBe(403);
    const [row] = await journal(p);
    expect(row).toMatchObject({ action: "security.forbidden", status: "FAILURE" });
    expect(JSON.parse(row!.detail!)).toEqual({ route: "PUT /submissions/:id/grade" });
  });

  it("une action en échec garde le code HTTP", async () => {
    const p = await createTestProfile();
    const res = await apiAs(p, "put", "/notes/modules/999999").send({ content: "x" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const [row] = await journal(p);
    expect(row).toMatchObject({ action: "note.save", status: "FAILURE" });
    expect(JSON.parse(row!.detail!).http).toBe(res.status);
  });

  it("réinitialisation du mot de passe : refus de Moodle puis réussite", async () => {
    const p = await createTestProfile();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Invalid login", errorcode: "invalidlogin" }))));
    await api("post", "/auth/profiles/reset-password").send({ username: p.username, serverPassword: "faux", newPassword: "nouveau-mdp-1" });

    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ token: "t" }))));
    mockMoodle({ core_webservice_get_site_info: { userid: 1000 + Number(p.username.replace(/\D/g, "")) } });
    const ok = await api("post", "/auth/profiles/reset-password").send({ username: p.username, serverPassword: "bon", newPassword: "nouveau-mdp-1" });
    expect(ok.status).toBe(200);

    const rows = await journal(p, 2);
    expect(rows.map((r) => [r.action, r.status])).toEqual([
      ["auth.password_reset", "FAILURE"],
      ["auth.password_reset", "SUCCESS"],
    ]);
  });
});

describe("GET /audit : lecture du journal", () => {
  it("le plus récent d'abord, avec le nom de l'élément visé et son cours", async () => {
    const p = await createTestProfile();
    const course = await createCourse(p, "Algorithmique");
    const devoir = await createAssignment(p, course.id);
    const db = dbOf(p);
    await db.auditLog.create({ data: { action: "assignment.draft_save", category: "assignment", entityType: "assignment", entityId: devoir.id } });
    await db.auditLog.create({ data: { action: "calendar.delete", category: "calendar", entityType: "event", entityId: 424242 } });

    const res = await apiAs(p, "get", "/audit");
    expect(res.status).toBe(200);
    expect(res.body.entries.map((e: { action: string }) => e.action)).toEqual(["calendar.delete", "assignment.draft_save"]);
    // élément supprimé depuis : pas de nom, la ligne reste
    expect(res.body.entries[0].target).toBeNull();
    expect(res.body.entries[1]).toMatchObject({ target: "TP 1", courseTitle: "Algorithmique" });
    expect(res.body.nextCursor).toBeNull();
  });

  it("copie notée : nom du devoir et de l'élève", async () => {
    const p = await createTestProfile({ role: "TEACHER" });
    const course = await createCourse(p, "Algorithmique");
    const devoir = await createAssignment(p, course.id);
    const db = dbOf(p);
    const copie = await db.assignmentSubmission.create({ data: { assignmentId: devoir.id, moodleUserId: 61 } });
    await db.courseParticipant.create({ data: { courseId: course.id, moodleUserId: 61, fullname: "Boris Kamga" } });
    await db.auditLog.create({ data: { action: "grade.set", category: "grade", entityType: "submission", entityId: copie.id } });

    const res = await apiAs(p, "get", "/audit");
    expect(res.body.entries[0]).toMatchObject({ target: "TP 1 — Boris Kamga", courseTitle: "Algorithmique" });
  });

  it("filtres par catégorie et par échec, pages avec cursor", async () => {
    const p = await createTestProfile();
    const db = dbOf(p);
    for (let i = 0; i < 5; i++) await db.auditLog.create({ data: { action: "note.save", category: "note" } });
    await db.auditLog.create({ data: { action: "auth.login_failed", category: "auth", status: "FAILURE" } });

    const echecs = await apiAs(p, "get", "/audit?status=FAILURE");
    expect(echecs.body.entries.map((e: { action: string }) => e.action)).toEqual(["auth.login_failed"]);

    const page1 = await apiAs(p, "get", "/audit?category=note&limit=3");
    expect(page1.body.entries).toHaveLength(3);
    const page2 = await apiAs(p, "get", `/audit?category=note&limit=3&cursor=${page1.body.nextCursor}`);
    expect(page2.body.entries).toHaveLength(2);
    expect(page2.body.nextCursor).toBeNull();
  });

  it("paramètres invalides : 400", async () => {
    const p = await createTestProfile();
    for (const q of ["limit=0", "limit=9999", "category=inconnue", "status=PEUT-ETRE", "from=pas-une-date", "cursor=abc"]) {
      expect((await apiAs(p, "get", `/audit?${q}`)).status, q).toBe(400);
    }
  });

  it("chaque profil ne voit que son propre journal", async () => {
    const a = await createTestProfile();
    const b = await createTestProfile();
    await dbOf(a).auditLog.create({ data: { action: "note.save", category: "note" } });
    expect((await apiAs(b, "get", "/audit")).body.entries).toEqual([]);
  });

  it("résumé : connexion actuelle et précédente, échecs sur 30 jours", async () => {
    const p = await createTestProfile();
    await login(p.username, "mauvais");
    await login(p.username, p.password);
    await login(p.username, p.password);
    await journal(p, 3);

    const res = await apiAs(p, "get", "/audit/summary");
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ failedLogins30d: 1, failures30d: 1, retentionDays: 180 });
    expect(res.body.currentLogin.device).toBe("Chrome / Linux");
    expect(res.body.previousLogin).not.toBeNull();
  });
});

describe("Conservation et appareil", () => {
  it("les lignes de plus de 180 jours sont supprimées", async () => {
    const p = await createTestProfile();
    const db = dbOf(p);
    await db.auditLog.create({ data: { action: "note.save", category: "note", at: new Date(Date.now() - 200 * 86_400_000) } });
    await db.auditLog.create({ data: { action: "note.save", category: "note" } });
    expect(await purgeOldAudit(db)).toBe(1);
    expect(await db.auditLog.count()).toBe(1);
  });

  it("appareil lisible depuis le User-Agent", () => {
    expect(deviceFromUserAgent(CHROME_LINUX)).toBe("Chrome / Linux");
    expect(deviceFromUserAgent("Mozilla/5.0 (Windows NT 10.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox / Windows");
    expect(deviceFromUserAgent("Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Edge / Windows");
    expect(deviceFromUserAgent(undefined)).toBeNull();
    expect(deviceFromUserAgent("curl/8.0")).toBeNull();
  });
});
