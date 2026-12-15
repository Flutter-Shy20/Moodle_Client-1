import { EventEmitter } from "node:events";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { moodleFetch } from "../../src/config/moodleApi.js";
import { pullAssignments } from "../../src/sync/pull/pullAssignments.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("pullAssignments : HTML Moodle assaini avant stockage", () => {
  beforeEach(() => vi.mocked(moodleFetch).mockReset());

  it("garde le formatage sûr et retire le JavaScript des consignes", async () => {
    const profile = await createTestProfile();
    const prisma = dbOf(profile);
    await prisma.course.create({ data: { title: "Cours", server_id: 42 } });
    await prisma.courseEnrollment.create({ data: { courseServerId: 42 } });

    vi.mocked(moodleFetch).mockResolvedValueOnce({
      data: {
        courses: [{
          id: 42,
          assignments: [{
            id: 84,
            cmid: 126,
            course: 42,
            name: "Devoir sécurité",
            intro: '<p onclick="alert(1)">Lire <strong>attentivement</strong><script>alert("xss")</script></p>',
            activity: '<a href="javascript:alert(1)">ouvrir</a>',
          }],
        }],
      },
      servertime: 1,
    } as never);

    await pullAssignments({
      prisma,
      token: "test-token",
      userId: profile.id,
      moodleUserId: 1001,
      role: "STUDENT",
      cursor: 0,
      servertime: 1,
      emitter: new EventEmitter(),
    });

    const saved = await prisma.assignment.findUniqueOrThrow({ where: { server_id: 84 } });
    expect(saved.intro).toBe("<p>Lire <strong>attentivement</strong></p>");
    expect(saved.activity).toBe("<a>ouvrir</a>");
  });
});
