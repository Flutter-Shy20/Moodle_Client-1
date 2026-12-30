import { describe, expect, it } from "vitest";
import { actionKey, auditToCsv, csvCell, groupByDay, periodStart } from "@/utils/audit";

const t = (key, values) => (values ? `${key}${JSON.stringify(values)}` : key);

describe("Journal d'activité : utilitaires", () => {
  it("libellé : terminé / non terminé selon le détail", () => {
    expect(actionKey({ action: "grade.set" })).toBe("activity.actions.grade_set");
    expect(actionKey({ action: "course.completion_set", detail: { completed: false } })).toBe("activity.actions.course_completion_unset");
    expect(actionKey({ action: "course.completion_set", detail: { completed: true } })).toBe("activity.actions.course_completion_set");
  });

  it("regroupe par jour en gardant l'ordre", () => {
    const groups = groupByDay([
      { id: 3, at: "2026-12-30T15:00:00" },
      { id: 2, at: "2026-12-30T09:00:00" },
      { id: 1, at: "2026-12-28T20:00:00" },
    ]);
    expect(groups.map((g) => [g.day, g.entries.map((e) => e.id)])).toEqual([
      ["2026-12-30", [3, 2]],
      ["2026-12-28", [1]],
    ]);
  });

  it("période : 7 jours en arrière, ou rien pour « Tout »", () => {
    const now = Date.UTC(2026, 11, 30);
    expect(periodStart("7", now).toISOString()).toBe("2026-12-23T00:00:00.000Z");
    expect(periodStart("all", now)).toBeNull();
  });

  it("CSV : guillemets, point-virgule et formules neutralisées", () => {
    expect(csvCell('TP "réseau"; partie 1')).toBe('"TP ""réseau""; partie 1"');
    expect(csvCell("=HYPERLINK(\"x\")")).toBe('"\'=HYPERLINK(""x"")"');
    expect(csvCell(null)).toBe("");
  });

  it("CSV : une ligne par action, en-tête traduit, BOM pour Excel", () => {
    const csv = auditToCsv([
      { at: "2026-12-30T10:00:00.000Z", action: "grade.set", status: "SUCCESS", source: "user", target: "TP 1 — Boris", courseTitle: "Algo", device: "Chrome / Linux", ip: "127.0.0.1" },
      { at: "2026-12-30T09:00:00.000Z", action: "sync.run", status: "FAILURE", source: "auto", detail: { code: "MOODLE_UNREACHABLE" } },
    ], t);
    const lines = csv.replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("activity.csv.date;activity.csv.action;activity.csv.target;activity.csv.course;activity.csv.status;activity.csv.source;activity.csv.device;activity.csv.ip");
    expect(lines[1]).toContain("activity.actions.grade_set;TP 1 — Boris;Algo;activity.csv.success;activity.csv.user;Chrome / Linux;127.0.0.1");
    expect(lines[2]).toContain("activity.failure;activity.auto");
  });
});
