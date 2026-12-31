import { describe, expect, it } from "vitest";
import { buildThread, formatPostDate, htmlToText, isNewPost, MAX_DEPTH } from "@/utils/forum";
import { safeHtml } from "@/utils/safeHtml";

describe("buildThread", () => {
  it("ordonne chaque message suivi de ses réponses, avec la profondeur", () => {
    const posts = [
      { id: 1, parentId: null },
      { id: 2, parentId: 1 },
      { id: 3, parentId: 1 },
      { id: 4, parentId: 2 },
    ];
    expect(buildThread(posts).map((p) => [p.id, p.depth])).toEqual([[1, 0], [2, 1], [4, 2], [3, 1]]);
  });

  it("limite le retrait et remonte les messages dont le parent manque", () => {
    const chaine = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, parentId: i || null }));
    expect(Math.max(...buildThread(chaine).map((p) => p.depth))).toBe(MAX_DEPTH);
    expect(buildThread([{ id: 9, parentId: 42 }])).toEqual([{ id: 9, parentId: 42, depth: 0 }]);
  });
});

describe("isNewPost / formatPostDate / htmlToText", () => {
  it("nouveau : arrivé après la dernière lecture, ni à moi ni en attente", () => {
    expect(isNewPost({ createdAt: 200 }, 100)).toBe(true);
    expect(isNewPost({ createdAt: 50 }, 100)).toBe(false);
    expect(isNewPost({ createdAt: 200, mine: true }, 100)).toBe(false);
    expect(isNewPost({ createdAt: 200, pending: true }, null)).toBe(false);
    expect(isNewPost({ createdAt: 1 }, null)).toBe(true);
  });

  it("date relative récente, puis date", () => {
    const now = new Date("2026-12-31T12:00:00Z").getTime();
    const s = (d) => Math.floor(d / 1000);
    expect(formatPostDate(s(now - 5 * 60e3), "fr", now)).toBe("il y a 5 minutes");
    expect(formatPostDate(s(now - 3 * 3600e3), "fr", now)).toBe("il y a 3 heures");
    expect(formatPostDate(s(new Date("2025-03-02T10:00:00Z").getTime()), "fr", now)).toMatch(/2 mars 2025/);
    expect(formatPostDate(0)).toBe("");
  });

  it("texte brut d'un message HTML", () => {
    expect(htmlToText("<p>Bonjour <b>à tous</b></p>\n<p>!</p>")).toBe("Bonjour à tous !");
  });
});

describe("safeHtml", () => {
  it("garde la mise en forme, retire scripts, événements et liens javascript:", () => {
    const out = safeHtml(
      '<p onclick="x()">Texte <strong>gras</strong></p><script>alert(1)</script>' +
      '<a href="javascript:alert(1)">piège</a><a href="https://moodle.org">lien</a>' +
      '<img src="x" onerror="alert(1)"><img src="https://exemple.org/a.png" alt="a"><iframe src="https://x"></iframe><custom>reste</custom>',
    );
    expect(out).not.toMatch(/script|onclick|onerror|javascript|iframe/);
    expect(out).toContain("<p>Texte <strong>gras</strong></p>");
    expect(out).toContain('<a href="https://moodle.org" target="_blank" rel="noopener noreferrer">lien</a>');
    expect(out).toContain('<a>piège</a>');
    expect(out).toContain('src="https://exemple.org/a.png"');
    expect(out).not.toContain('src="x"');
    expect(out).toContain("reste");
    expect(safeHtml(null)).toBe("");
  });
});
