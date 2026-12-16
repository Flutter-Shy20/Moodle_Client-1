import request from "supertest";
import { describe, expect, it } from "vitest";
import app from "../../src/app.js";
import { API_PREFIX, listRoutes } from "../../src/routes/index.js";
import { authHeader, createTestProfile, dbOf } from "../helpers/db.js";

describe("POST /courses/:id/sections", () => {
  it("crée une section locale avec l'index suivant et PENDING_PUSH", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });
    const prisma = dbOf(teacher);
    const course = await prisma.course.create({ data: { title: "Biologie" } });
    await prisma.section.createMany({
      data: [
        { courseId: course.id, name: "Général", sectionIndex: 0 },
        { courseId: course.id, name: "Chapitre 1", sectionIndex: 1 },
      ],
    });

    const response = await request(app)
      .post(`${API_PREFIX}/courses/${course.id}/sections`)
      .set(authHeader(teacher))
      .send({ name: "  Chapitre 2  " });

    expect(response.status).toBe(201);
    expect(response.body.section).toMatchObject({
      courseId: course.id,
      name: "Chapitre 2",
      sectionIndex: 2,
      sync_status: "PENDING_PUSH",
    });
  });

  it("refuse la création par un étudiant", async () => {
    const student = await createTestProfile();
    const course = await dbOf(student).course.create({ data: { title: "Biologie" } });

    const response = await request(app)
      .post(`${API_PREFIX}/courses/${course.id}/sections`)
      .set(authHeader(student))
      .send({ name: "Chapitre" });

    expect(response.status).toBe(403);
  });

  it("renvoie 404 si le cours local n'existe pas", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });

    const response = await request(app)
      .post(`${API_PREFIX}/courses/99999/sections`)
      .set(authHeader(teacher))
      .send({ name: "Chapitre" });

    expect(response.status).toBe(404);
  });

  it("valide le nom de section", async () => {
    const teacher = await createTestProfile({ role: "TEACHER" });
    const course = await dbOf(teacher).course.create({ data: { title: "Biologie" } });

    const response = await request(app)
      .post(`${API_PREFIX}/courses/${course.id}/sections`)
      .set(authHeader(teacher))
      .send({ name: "   " });

    expect(response.status).toBe(400);
  });

  it("est visible dans le registre central avec les rôles attendus", () => {
    const route = listRoutes().find(
      (item) => item.method === "POST" && item.path === `${API_PREFIX}/courses/:id/sections`,
    );

    expect(route).toMatchObject({
      auth: "protected",
      roles: ["TEACHER", "ADMIN"],
    });
  });
});
