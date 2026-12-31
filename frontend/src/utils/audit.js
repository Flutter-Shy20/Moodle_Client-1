// Journal d'activité : libellés, regroupement par jour et export CSV.

/** Filtres proposés à l'écran → catégories du backend */
export const CATEGORY_FILTERS = [
  { key: "auth", categories: ["auth", "security"] },
  { key: "course", categories: ["course"] },
  { key: "work", categories: ["assignment", "grade"] },
  { key: "calendar", categories: ["calendar"] },
  { key: "file", categories: ["file"] },
  { key: "note", categories: ["note"] },
  { key: "forum", categories: ["forum"] },
  { key: "sync", categories: ["sync"] },
  { key: "profile", categories: ["profile"] },
];

export const PERIODS = ["7", "30", "all"];

/** Début de la période (null = tout) */
export function periodStart(period, now = Date.now()) {
  if (period === "all") return null;
  return new Date(now - Number(period) * 86_400_000);
}

/** Clé de traduction du libellé d'une action */
export function actionKey(entry) {
  if (entry.action === "course.completion_set" && entry.detail?.completed === false) {
    return "activity.actions.course_completion_unset";
  }
  return `activity.actions.${entry.action.replace(/\./g, "_")}`;
}

/** Précisions affichées sous le libellé : chiffres d'une synchro, code d'erreur… */
export function detailParts(entry, t) {
  const d = entry.detail ?? {};
  const parts = [];
  if (entry.action === "sync.run") {
    if (d.code) parts.push(t("activity.detail.syncCode", { code: d.code }));
    else {
      parts.push(t("activity.detail.sync", { pushed: d.pushed ?? 0, pulled: d.pulled ?? 0 }));
      if (d.conflicts) parts.push(t("activity.detail.syncConflicts", { count: d.conflicts }));
      if (d.errors) parts.push(t("activity.detail.syncErrors", { count: d.errors }));
      if (d.mode === "push") parts.push(t("activity.detail.syncPush"));
    }
  }
  if (entry.action === "file.download_bulk" && d.count) parts.push(t("activity.detail.files", { count: d.count }));
  if (d.http) parts.push(t("activity.detail.http", { code: d.http }));
  return parts;
}

const dayKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** [{ day: "2026-12-30", date, entries }] dans l'ordre reçu (le plus récent d'abord) */
export function groupByDay(entries) {
  const groups = [];
  for (const entry of entries) {
    const day = dayKey(entry.at);
    const last = groups[groups.length - 1];
    if (last?.day === day) last.entries.push(entry);
    else groups.push({ day, date: new Date(entry.at), entries: [entry] });
  }
  return groups;
}

/** « Aujourd'hui », « Hier » ou la date en toutes lettres */
export function dayLabel(date, t, locale, now = new Date()) {
  const key = dayKey(date);
  if (key === dayKey(now)) return t("activity.today");
  if (key === dayKey(new Date(now.getTime() - 86_400_000))) return t("activity.yesterday");
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(date);
}

/** Valeur CSV : entre guillemets si besoin, et neutralisée si elle commence comme une formule */
export function csvCell(value) {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Journal en CSV (séparateur « ; » pour Excel en français, BOM pour les accents) */
export function auditToCsv(entries, t) {
  const head = ["date", "action", "target", "course", "status", "source", "device", "ip"].map((k) => t(`activity.csv.${k}`));
  const rows = entries.map((e) => [
    new Date(e.at).toISOString(),
    [t(actionKey(e)), ...detailParts(e, t)].join(" — "),
    e.target ?? "",
    e.courseTitle ?? "",
    e.status === "FAILURE" ? t("activity.failure") : t("activity.csv.success"),
    e.source === "auto" ? t("activity.auto") : t("activity.csv.user"),
    e.device ?? "",
    e.ip ?? "",
  ]);
  return "\uFEFF" + [head, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n") + "\r\n";
}
