import jwt from "jsonwebtoken";
import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../src/app.js";
import { API_PREFIX, listRoutes } from "../src/routes/index.js";

const METHODS = ["get", "post", "put", "patch", "delete"] as const;
type Method = (typeof METHODS)[number];
const isMethod = (m: string): m is Method => (METHODS as readonly string[]).includes(m);
const toUrl = (p: string): string => p.replace(/:[^/]+/g, "1");

const payload = { id: "1", email: "a@example.com", username: "a", role: "STUDENT" };
const jwtSecret = process.env.JWT_SECRET as string;

describe("application", () => {
  it("GET /health répond ok", async () => {
    const res = await request(app).get(`${API_PREFIX}/health`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", app: "Moodle Client" });
  });

  it("renvoie 404 pour une route inconnue", async () => {
    const res = await request(app).get(`${API_PREFIX}/nope`);
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/Route not found/);
  });

  it("renvoie 400 pour un JSON invalide", async () => {
    const res = await request(app)
      .post(`${API_PREFIX}/auth/login`)
      .set("Content-Type", "application/json")
      .send("{bad json");
    expect(res.status).toBe(400);
  });
});

describe("routes protégées sans token valide", () => {
  const routes = listRoutes().filter(
    (r) => r.auth === "protected" && isMethod(r.method.toLowerCase()),
  );

  it("le registre contient des routes protégées", () => {
    expect(routes.length).toBeGreaterThan(0);
  });

  it.each(routes.map((r) => [r.method, r.path] as const))(
    "%s %s → 401 sans Authorization",
    async (method, path) => {
      const res = await request(app)[method.toLowerCase() as Method](toUrl(path));
      expect(res.status).toBe(401);
    },
  );

  it("refuse un token mal formé", async () => {
    const res = await request(app)
      .get(`${API_PREFIX}/courses`)
      .set("Authorization", "Bearer garbage");
    expect(res.status).toBe(401);
  });

  it("refuse un token signé avec un autre secret", async () => {
    const token = jwt.sign(payload, "x".repeat(64));
    const res = await request(app)
      .get(`${API_PREFIX}/courses`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it("refuse un token expiré", async () => {
    const token = jwt.sign({ ...payload, exp: Math.floor(Date.now() / 1000) - 10 }, jwtSecret);
    const res = await request(app)
      .get(`${API_PREFIX}/courses`)
      .set("Authorization", `Bearer ${token}`);
    expect(res.status).toBe(401);
  });
});