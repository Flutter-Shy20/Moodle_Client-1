// src/services/audit.service.ts
// Journal d'activité du profil : chaque action qui modifie quelque chose, la connexion
// (réussie ou non) et les synchronisations. Rien n'est envoyé à Moodle.
//
// Ce qui est enregistré : l'action, l'élément visé (type + id), réussite ou échec,
// l'adresse IP et l'appareil. Ce qui ne l'est JAMAIS : le contenu saisi (mot de passe,
// texte d'un devoir, commentaire de correction, note personnelle…).
import type { Request } from "express";
import type { UserDb } from "../config/db.js";
import { HttpError } from "../utils/errors.js";

export type AuditCategory =
  | "auth" | "security" | "profile" | "course" | "assignment" | "grade"
  | "calendar" | "file" | "note" | "forum" | "sync";

export const AUDIT_CATEGORIES: readonly AuditCategory[] = [
  "auth", "security", "profile", "course", "assignment", "grade", "calendar", "file", "note", "forum", "sync",
];

export type AuditEntityType =
  | "course" | "courseServer" | "assignment" | "submission" | "event" | "file" | "module" | "note" | "forum" | "forumPost";

export interface AuditClient {
  ip?: string | null;
  device?: string | null;
}

export interface AuditEntry extends AuditClient {
  action: string;
  category: AuditCategory;
  status?: "SUCCESS" | "FAILURE";
  source?: "user" | "auto";
  entityType?: AuditEntityType | null;
  entityId?: number | null;
  detail?: Record<string, string | number | boolean | null> | null;
}

/** Durée de conservation : au-delà, les lignes sont supprimées à la connexion */
export const AUDIT_RETENTION_DAYS = 180;

// ─── Appareil (déduit du User-Agent, sans le garder en entier) ──────────────

const BROWSERS: [RegExp, string][] = [
  [/Electron\//, "Electron"], [/Edg\//, "Edge"], [/OPR\//, "Opera"], [/Firefox\//, "Firefox"],
  [/Chrome\//, "Chrome"], [/Safari\//, "Safari"],
];
const SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"], [/iPhone|iPad/, "iOS"], [/Windows/, "Windows"], [/Mac OS X|Macintosh/, "macOS"],
  [/CrOS/, "ChromeOS"], [/Linux/, "Linux"],
];

export const deviceFromUserAgent = (ua: string | undefined): string | null => {
  if (!ua) return null;
  const browser = BROWSERS.find(([re]) => re.test(ua))?.[1];
  const system = SYSTEMS.find(([re]) => re.test(ua))?.[1];
  if (!browser && !system) return null;
  return [browser, system].filter(Boolean).join(" / ");
};

export const clientOf = (req: Request): AuditClient => ({
  ip: req.ip ?? null,
  device: deviceFromUserAgent(req.get("user-agent")),
});

// ─── Écriture ───────────────────────────────────────────────────────────────

/** Enregistre une action. Ne lève jamais d'erreur : le journal ne bloque pas l'action. */
export const recordAudit = async (prisma: UserDb, entry: AuditEntry): Promise<void> => {
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        category: entry.category,
        status: entry.status ?? "SUCCESS",
        source: entry.source ?? "user",
        entityType: entry.entityType ?? null,
        entityId: entry.entityId ?? null,
        detail: entry.detail ? JSON.stringify(entry.detail) : null,
        ip: entry.ip ?? null,
        device: entry.device ?? null,
      },
    });
  } catch (err) {
    console.error(`[AUDIT] ${entry.action} non enregistré :`, err instanceof Error ? err.message : err);
  }
};

/** Supprime les lignes plus vieilles que la durée de conservation */
export const purgeOldAudit = async (prisma: UserDb, days = AUDIT_RETENTION_DAYS): Promise<number> => {
  try {
    const { count } = await prisma.auditLog.deleteMany({
      where: { at: { lt: new Date(Date.now() - days * 86_400_000) } },
    });
    return count;
  } catch {
    return 0;
  }
};

// ─── Catalogue des routes journalisées ──────────────────────────────────────
// Clé : "MÉTHODE /module/chemin" tel que déclaré dans les routeurs.
// Absentes volontairement : les lectures (GET), la position de lecture (enregistrée
// toutes les 2 s), les signaux de la synchro automatique, la suppression du profil
// (sa base disparaît) et le lancement d'une synchro (journalisée à la fin, avec son résultat).

interface RouteRule {
  action: string;
  category: AuditCategory;
  entity?: { type: AuditEntityType; from: (req: Request) => unknown };
  detail?: (req: Request) => AuditEntry["detail"];
}

const param = (name: string) => (req: Request) => req.params[name];
const bodyField = (name: string) => (req: Request) => (req.body as Record<string, unknown> | undefined)?.[name];

export const AUDITED_ROUTES: Record<string, RouteRule> = {
  "POST /auth/logout":                { action: "auth.logout", category: "auth" },
  "PATCH /auth/me/password":          { action: "auth.password_change", category: "security" },
  "POST /auth/server-token/refresh":  { action: "auth.moodle_token_refresh", category: "security" },
  "PATCH /auth/me":                   { action: "profile.update", category: "profile" },
  "PUT /auth/me/avatar":              { action: "profile.avatar_update", category: "profile" },
  "DELETE /auth/me/avatar":           { action: "profile.avatar_delete", category: "profile" },

  "POST /courses":                    { action: "course.create", category: "course" },
  "POST /courses/:id/sections":       { action: "course.section_create", category: "course", entity: { type: "course", from: param("id") } },
  "POST /courses/:serverId/enroll":   { action: "course.enroll", category: "course", entity: { type: "courseServer", from: param("serverId") } },
  "DELETE /courses/:serverId/enroll": { action: "course.unenroll", category: "course", entity: { type: "courseServer", from: param("serverId") } },
  "POST /modules/courses/:courseId/sections/:sectionId": {
    action: "course.module_create", category: "course", entity: { type: "course", from: param("courseId") },
    detail: (req) => ({ modType: typeof req.body?.modType === "string" ? req.body.modType.slice(0, 20) : null }),
  },
  "PUT /completion/modules/:moduleId": {
    action: "course.completion_set", category: "course", entity: { type: "module", from: param("moduleId") },
    detail: (req) => ({ completed: req.body?.completed === true }),
  },

  "PUT /assignments/:id/draft":       { action: "assignment.draft_save", category: "assignment", entity: { type: "assignment", from: param("id") } },
  "POST /assignments/:id/submit":     { action: "assignment.submit", category: "assignment", entity: { type: "assignment", from: param("id") } },
  "PUT /submissions/:id/grade":       { action: "grade.set", category: "grade", entity: { type: "submission", from: param("id") } },

  "POST /events":                     { action: "calendar.create", category: "calendar" },
  "PUT /events/:id":                  { action: "calendar.update", category: "calendar", entity: { type: "event", from: param("id") } },
  "DELETE /events/:id":               { action: "calendar.delete", category: "calendar", entity: { type: "event", from: param("id") } },

  "POST /files/:fileId/download":     { action: "file.download", category: "file", entity: { type: "file", from: param("fileId") } },
  "POST /files/download-bulk": {
    action: "file.download_bulk", category: "file",
    detail: (req) => ({ count: Array.isArray(req.body?.fileIds) ? req.body.fileIds.length : 0 }),
  },
  "DELETE /files/:fileId/local":      { action: "file.remove_local", category: "file", entity: { type: "file", from: param("fileId") } },
  "POST /files/free-space":           { action: "file.free_space", category: "file", entity: { type: "course", from: bodyField("courseId") } },

  "PUT /notes/modules/:moduleId":     { action: "note.save", category: "note", entity: { type: "module", from: param("moduleId") } },
  "DELETE /notes/:id":                { action: "note.delete", category: "note", entity: { type: "note", from: param("id") } },

  // Forums : le texte du message n'est jamais gardé, seulement la discussion visée
  "POST /forums/:forumId/discussions": { action: "forum.discussion_create", category: "forum", entity: { type: "forum", from: param("forumId") } },
  "POST /forums/posts/:postId/replies": { action: "forum.reply", category: "forum", entity: { type: "forumPost", from: param("postId") } },
  "DELETE /forums/posts/:postId":       { action: "forum.cancel", category: "forum", entity: { type: "forumPost", from: param("postId") } },
};

const toId = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : null;
};

/** Ligne de journal pour une requête terminée, ou null si cette route n'est pas journalisée */
export const auditEntryForRequest = (req: Request, routeKey: string, httpStatus: number): AuditEntry | null => {
  // Action refusée par les droits (route d'enseignant appelée par un étudiant…)
  if (httpStatus === 403) {
    return {
      action: "security.forbidden", category: "security", status: "FAILURE",
      detail: { route: routeKey.slice(0, 80) }, ...clientOf(req),
    };
  }
  const rule = AUDITED_ROUTES[routeKey];
  if (!rule) return null;
  const failed = httpStatus >= 400;
  const detail = { ...(rule.detail?.(req) ?? {}), ...(failed ? { http: httpStatus } : {}) };
  return {
    action: rule.action,
    category: rule.category,
    status: failed ? "FAILURE" : "SUCCESS",
    entityType: rule.entity?.type ?? null,
    entityId: rule.entity ? toId(rule.entity.from(req)) : null,
    detail: Object.keys(detail).length ? detail : null,
    ...clientOf(req),
  };
};

// ─── Lecture ────────────────────────────────────────────────────────────────

export interface AuditFilters {
  category?: unknown;
  status?: unknown;
  from?: unknown;
  to?: unknown;
  cursor?: unknown;
  limit?: unknown;
}

export interface AuditView {
  id: number;
  at: Date;
  action: string;
  category: string;
  status: string;
  source: string;
  entityType: string | null;
  entityId: number | null;
  /** Nom lisible de l'élément visé (cours, devoir, élève…), s'il existe encore */
  target: string | null;
  /** Cours de l'élément visé */
  courseTitle: string | null;
  detail: Record<string, unknown> | null;
  ip: string | null;
  device: string | null;
}

const MAX_LIMIT = 500;

const dateParam = (value: unknown, name: string): Date | undefined => {
  if (value === undefined || value === "") return undefined;
  const d = new Date(/^\d+$/.test(String(value)) ? Number(value) : String(value));
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `Paramètre ${name} invalide.`);
  return d;
};

const parseDetail = (text: string | null): Record<string, unknown> | null => {
  if (!text) return null;
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
};

/** Noms lisibles des éléments visés, en une requête par type */
const resolveTargets = async (prisma: UserDb, rows: { entityType: string | null; entityId: number | null }[]) => {
  const ids = (type: string) => [...new Set(rows.filter((r) => r.entityType === type && r.entityId).map((r) => r.entityId!))];
  const map = new Map<string, { target: string; courseTitle: string | null }>();
  const put = (type: string, id: number, target: string, courseTitle: string | null = null) =>
    map.set(`${type}:${id}`, { target, courseTitle });

  const [courses, coursesByServer, assignments, submissions, events, files, modules, forums, forumPosts] = await Promise.all([
    ids("course").length ? prisma.course.findMany({ where: { id: { in: ids("course") } }, select: { id: true, title: true } }) : [],
    ids("courseServer").length ? prisma.course.findMany({ where: { server_id: { in: ids("courseServer") } }, select: { server_id: true, title: true } }) : [],
    ids("assignment").length ? prisma.assignment.findMany({
      where: { id: { in: ids("assignment") } }, select: { id: true, name: true, course: { select: { title: true } } },
    }) : [],
    ids("submission").length ? prisma.assignmentSubmission.findMany({
      where: { id: { in: ids("submission") } },
      select: { id: true, moodleUserId: true, assignment: { select: { name: true, courseId: true, course: { select: { title: true } } } } },
    }) : [],
    ids("event").length ? prisma.calendarEvent.findMany({ where: { id: { in: ids("event") } }, select: { id: true, name: true } }) : [],
    ids("file").length ? prisma.localFile.findMany({ where: { id: { in: ids("file") } }, select: { id: true, filename: true } }) : [],
    ids("module").length ? prisma.module.findMany({
      where: { id: { in: ids("module") } }, select: { id: true, name: true, course: { select: { title: true } } },
    }) : [],
    ids("forum").length ? prisma.forum.findMany({
      where: { id: { in: ids("forum") } }, select: { id: true, name: true, course: { select: { title: true } } },
    }) : [],
    ids("forumPost").length ? prisma.forumPost.findMany({
      where: { id: { in: ids("forumPost") } },
      select: { id: true, discussion: { select: { name: true, forum: { select: { course: { select: { title: true } } } } } } },
    }) : [],
  ]);

  courses.forEach((c) => put("course", c.id, c.title));
  coursesByServer.forEach((c) => c.server_id && put("courseServer", c.server_id, c.title));
  assignments.forEach((a) => put("assignment", a.id, a.name, a.course?.title ?? null));
  events.forEach((e) => put("event", e.id, e.name));
  files.forEach((f) => put("file", f.id, f.filename));
  modules.forEach((m) => put("module", m.id, m.name, m.course?.title ?? null));
  forums.forEach((f) => put("forum", f.id, f.name, f.course?.title ?? null));
  forumPosts.forEach((p) => put("forumPost", p.id, p.discussion.name, p.discussion.forum.course?.title ?? null));

  // Copie notée : nom du devoir et de l'élève (d'après les participants du cours)
  if (submissions.length) {
    const students = await prisma.courseParticipant.findMany({
      where: { OR: submissions.map((s) => ({ courseId: s.assignment.courseId, moodleUserId: s.moodleUserId ?? -1 })) },
      select: { courseId: true, moodleUserId: true, fullname: true },
    });
    for (const s of submissions) {
      const student = students.find((p) => p.courseId === s.assignment.courseId && p.moodleUserId === s.moodleUserId);
      put("submission", s.id, student ? `${s.assignment.name} — ${student.fullname}` : s.assignment.name, s.assignment.course?.title ?? null);
    }
  }
  return map;
};

/** Journal, le plus récent d'abord, par pages (cursor = id de la dernière ligne reçue) */
export const listAudit = async (prisma: UserDb, filters: AuditFilters = {}) => {
  const limit = filters.limit === undefined ? 50 : Number(filters.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    throw new HttpError(400, `limit doit être un entier entre 1 et ${MAX_LIMIT}.`);
  }
  const categories = filters.category === undefined || filters.category === ""
    ? undefined
    : String(filters.category).split(",");
  if (categories?.some((c) => !AUDIT_CATEGORIES.includes(c as AuditCategory))) {
    throw new HttpError(400, "Catégorie inconnue.");
  }
  const status = filters.status === undefined || filters.status === "" ? undefined : String(filters.status);
  if (status && status !== "SUCCESS" && status !== "FAILURE") throw new HttpError(400, "status doit valoir SUCCESS ou FAILURE.");
  const from = dateParam(filters.from, "from");
  const to = dateParam(filters.to, "to");
  const cursor = filters.cursor === undefined || filters.cursor === "" ? undefined : toId(filters.cursor);
  if (filters.cursor !== undefined && filters.cursor !== "" && !cursor) throw new HttpError(400, "cursor invalide.");

  const rows = await prisma.auditLog.findMany({
    where: {
      ...(categories ? { category: { in: categories } } : {}),
      ...(status ? { status } : {}),
      ...(from || to ? { at: { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } } : {}),
      ...(cursor ? { id: { lt: cursor } } : {}),
    },
    orderBy: { id: "desc" },
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  const targets = await resolveTargets(prisma, page);

  const entries: AuditView[] = page.map((r) => {
    const t = r.entityType && r.entityId ? targets.get(`${r.entityType}:${r.entityId}`) : undefined;
    return {
      id: r.id, at: r.at, action: r.action, category: r.category, status: r.status, source: r.source,
      entityType: r.entityType, entityId: r.entityId,
      target: t?.target ?? null, courseTitle: t?.courseTitle ?? null,
      detail: parseDetail(r.detail), ip: r.ip, device: r.device,
    };
  });
  return { entries, nextCursor: rows.length > limit ? page[page.length - 1]!.id : null };
};

/** Résumé pour l'en-tête de la page : connexions et échecs récents */
export const auditSummary = async (prisma: UserDb) => {
  const since = new Date(Date.now() - 30 * 86_400_000);
  const [lastLogins, failedLogins, failures, total] = await Promise.all([
    prisma.auditLog.findMany({ where: { action: "auth.login" }, orderBy: { id: "desc" }, take: 2, select: { at: true, ip: true, device: true } }),
    prisma.auditLog.count({ where: { action: "auth.login_failed", at: { gte: since } } }),
    prisma.auditLog.count({ where: { status: "FAILURE", at: { gte: since } } }),
    prisma.auditLog.count({ where: { at: { gte: since } } }),
  ]);
  return {
    // [0] est la connexion en cours ; [1] la précédente, utile pour repérer une connexion inattendue
    currentLogin: lastLogins[0] ?? null,
    previousLogin: lastLogins[1] ?? null,
    failedLogins30d: failedLogins,
    failures30d: failures,
    actions30d: total,
    retentionDays: AUDIT_RETENTION_DAYS,
  };
};
