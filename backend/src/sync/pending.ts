// src/sync/pending.ts
// Ce qui attend d'être envoyé à Moodle : exactement ce que lit pushAll (push/index.ts).
// Sert à l'écran « Synchronisation » : l'utilisateur voit ce qui n'est pas encore parti.
import type { UserDb } from "../config/db.js";

export type PendingKind = "profile" | "event" | "submission" | "grade" | "course" | "module" | "completion" | "forum_post";

export interface PendingItem {
  kind: PendingKind;
  id: number;
  label: string;
  /** Précision : élève corrigé, état de la copie, « suppression »… */
  detail: string | null;
  courseId: number | null;
  courseTitle: string | null;
  /** PENDING_PUSH (sera envoyé à la prochaine synchro) ou CONFLICT */
  status: string;
  updatedAt: Date;
}

const NOT_SYNCED = { not: "SYNCED" as const };

export const listPendingItems = async (prisma: UserDb): Promise<PendingItem[]> => {
  const user = await prisma.localUser.findFirst();
  if (!user) return [];

  const courseTitle = { select: { id: true, title: true } };
  const [profiles, events, submissions, grades, courses, modules, completions, forumPosts] = await Promise.all([
    prisma.localUser.findMany({ where: { sync_status: NOT_SYNCED } }),
    prisma.calendarEvent.findMany({ where: { sync_status: NOT_SYNCED }, include: { course: courseTitle } }),
    prisma.assignmentSubmission.findMany({
      where: { sync_status: NOT_SYNCED, moodleUserId: user.moodleUserId, state: { in: ["DRAFT", "SUBMITTED"] } },
      include: { assignment: { select: { name: true, course: courseTitle } } },
    }),
    prisma.assignmentSubmission.findMany({
      where: { sync_status: NOT_SYNCED, state: "GRADED", grade: { not: null } },
      include: { assignment: { select: { name: true, courseId: true, course: courseTitle } } },
    }),
    prisma.course.findMany({ where: { sync_status: NOT_SYNCED, server_id: null } }),
    prisma.module.findMany({ where: { sync_status: NOT_SYNCED }, include: { course: courseTitle } }),
    // Mêmes critères que pushCompletion : achèvement manuel seulement
    prisma.moduleCompletion.findMany({
      where:   { sync_status: NOT_SYNCED, tracking: 1 },
      include: { module: { select: { name: true, course: courseTitle } } },
    }),
    // Mêmes critères que pushForumPosts : messages de forum écrits hors ligne
    prisma.forumPost.findMany({
      where:   { sync_status: NOT_SYNCED },
      include: { discussion: { select: { name: true, forum: { select: { course: courseTitle } } } } },
    }),
  ]);

  // Nom des élèves corrigés (une seule requête)
  const participants = grades.length
    ? await prisma.courseParticipant.findMany({
        where: { OR: grades.map((g) => ({ courseId: g.assignment.courseId, moodleUserId: g.moodleUserId ?? -1 })) },
        select: { courseId: true, moodleUserId: true, fullname: true },
      })
    : [];
  const studentName = (courseId: number, moodleUserId: number | null) =>
    participants.find((p) => p.courseId === courseId && p.moodleUserId === moodleUserId)?.fullname ?? null;

  const items: PendingItem[] = [
    ...profiles.map((p) => ({
      kind: "profile" as const, id: p.id, label: p.name, detail: null,
      courseId: null, courseTitle: null, status: p.sync_status, updatedAt: p.local_updated_at,
    })),
    ...events.map((e) => ({
      kind: "event" as const, id: e.id, label: e.name, detail: e.isDeleted ? "deleted" : null,
      courseId: e.course?.id ?? null, courseTitle: e.course?.title ?? null, status: e.sync_status, updatedAt: e.local_updated_at,
    })),
    ...submissions.map((s) => ({
      kind: "submission" as const, id: s.id, label: s.assignment.name, detail: s.state,
      courseId: s.assignment.course.id, courseTitle: s.assignment.course.title, status: s.sync_status, updatedAt: s.local_updated_at,
    })),
    ...grades.map((g) => ({
      kind: "grade" as const, id: g.id, label: g.assignment.name,
      detail: studentName(g.assignment.courseId, g.moodleUserId),
      courseId: g.assignment.course.id, courseTitle: g.assignment.course.title, status: g.sync_status, updatedAt: g.local_updated_at,
    })),
    ...courses.map((c) => ({
      kind: "course" as const, id: c.id, label: c.title, detail: null,
      courseId: c.id, courseTitle: c.title, status: c.sync_status, updatedAt: c.local_updated_at,
    })),
    ...modules.map((m) => ({
      kind: "module" as const, id: m.id, label: m.name, detail: m.modType,
      courseId: m.course.id, courseTitle: m.course.title, status: m.sync_status, updatedAt: m.local_updated_at,
    })),
    ...completions.map((c) => ({
      kind: "completion" as const, id: c.id, label: c.module.name, detail: c.completed ? "done" : "undone",
      courseId: c.module.course.id, courseTitle: c.module.course.title, status: c.sync_status, updatedAt: c.updatedAt,
    })),
    ...forumPosts.map((f) => ({
      kind: "forum_post" as const, id: f.id, label: f.discussion.name,
      detail: f.parentId || f.parentServerId ? "reply" : "discussion",
      courseId: f.discussion.forum.course.id, courseTitle: f.discussion.forum.course.title,
      status: f.sync_status, updatedAt: f.local_updated_at,
    })),
  ];

  return items.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
};

/**
 * Nombre de modifications locales en attente d'envoi (même critères que listPendingItems).
 * Sert à la synchro automatique pour décider s'il y a quelque chose à envoyer.
 */
export const countPendingItems = async (prisma: UserDb): Promise<number> =>
  (await listPendingItems(prisma)).length;
