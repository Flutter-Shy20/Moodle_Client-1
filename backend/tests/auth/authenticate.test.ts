import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX } from "../../src/routes/index.js";
import { signJwt } from "../../src/utils/jwt.js";
import { authHeader, createTestProfile, dbOf, signTokenFor } from "../helpers/db.js";

describe("authenticate : profil et réponse", () => {
  it("GET /auth/me avec un token valide renvoie le profil, sans secret", async () => {
    const p = await createTestProfile();
    const res = await request(app).get(`${API_PREFIX}/auth/me`).set(authHeader(p));

    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: p.email, username: p.username, role: "STUDENT" });

    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain("clientPasswordHash");
    expect(raw).not.toContain("moodleToken");
    expect(raw).not.toContain("test-moodle-token");
  });

  it("refuse (401) un token valide dont le profil n'existe pas dans master.db", async () => {
    const token = signJwt({ id: 1, email: "ghost@example.com", username: "ghost", role: "STUDENT" }, 0);
    const res = await request(app).get(`${API_PREFIX}/auth/me`).set({ Authorization: `Bearer ${token}` });
    expect(res.status).toBe(401);
  });
});

describe("authenticate : le rôle fait foi en base, pas dans le JWT", () => {
  it("un étudiant dont le JWT affirme TEACHER n'obtient pas l'accès (403)", async () => {
    const p = await createTestProfile({ role: "STUDENT" });
    const forged = signTokenFor(p, { role: "TEACHER" });

    const res = await request(app)
      .post(`${API_PREFIX}/courses`)
      .set({ Authorization: `Bearer ${forged}` })
      .send({});
    expect(res.status).toBe(403);
  });

  it("un rôle changé en base s'applique tout de suite avec l'ancien token", async () => {
    const p = await createTestProfile({ role: "STUDENT" });

    const before = await request(app).post(`${API_PREFIX}/courses`).set(authHeader(p)).send({});
    expect(before.status).toBe(403);

    await dbOf(p).localUser.updateMany({ data: { role: "TEACHER" } });

    const after = await request(app).post(`${API_PREFIX}/courses`).set(authHeader(p)).send({});
    expect(after.status).not.toBe(403);
    expect(after.status).not.toBe(401);
  });
});