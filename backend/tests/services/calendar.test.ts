import { describe, expect, it } from "vitest";
import { createLocalEvent, updateLocalEvent } from "../../src/services/calendar.service.js";
import { createTestProfile, dbOf } from "../helpers/db.js";

describe("calendar.service : contenu HTML assaini avant stockage", () => {
  it("nettoie la description lors de la création et de la mise à jour", async () => {
    const profile = await createTestProfile();
    const prisma = dbOf(profile);

    const created = await createLocalEvent(prisma, {
      name: "Événement",
      description: '<p onclick="alert(1)">Révision <strong>finale</strong><script>alert(1)</script></p>',
      parsedStart: 1,
      parsedDuration: 60,
      parsedCourseId: null,
    });
    expect(created.description).toBe("<p>Révision <strong>finale</strong></p>");

    const updated = await updateLocalEvent(prisma, String(created.id), {
      description: '<a href="javascript:alert(1)">Lien</a>',
    });
    expect(updated.description).toBe("<a>Lien</a>");
  });
});
