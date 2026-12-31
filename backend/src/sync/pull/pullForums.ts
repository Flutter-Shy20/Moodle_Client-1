// src/sync/pull/pullForums.ts
// Forums des cours suivis : forums, discussions récentes et leurs messages, pour les lire hors ligne.
// - Les messages d'une discussion ne sont relus que si elle a bougé depuis la dernière fois (timeModified).
// - Un message écrit hors ligne et pas encore envoyé (PENDING_PUSH) n'est jamais effacé : le CLIENT gagne.
// - Moodle récents (3.7+) et anciens : chaque appel a sa variante de repli.
import { moodleFetch } from "../../config/moodleApi.js";
import type { UserDb } from "../../config/db.js";
import type { PullStep } from "../types.js";

/** Discussions gardées par forum (les plus récentes) */
export const DISCUSSIONS_PER_FORUM = 30;

interface MoodleForum {
  id: number;
  course: number;
  type: string;
  name: string;
  intro?: string;
  cmid: number;
  cancreatediscussions?: boolean;
}

interface MoodleDiscussion {
  id: number;            // id du premier message
  discussion: number;    // id de la discussion
  name: string;
  subject?: string;
  userid?: number;
  userfullname?: string;
  created?: number;
  timemodified?: number;
  modified?: number;
  numreplies?: number | string;
  pinned?: boolean;
}

/** Message normalisé (deux formats Moodle possibles) */
export interface NormalizedPost {
  id: number;
  parentId: number | null;
  subject: string;
  message: string;
  authorId: number | null;
  authorName: string | null;
  createdAt: number;
}

interface MoodlePostNew {
  id: number;
  subject?: string;
  message?: string;
  parentid?: number | null;
  hasparent?: boolean;
  timecreated?: number;
  author?: { id?: number; fullname?: string };
}

interface MoodlePostOld {
  id: number;
  parent?: number;
  subject?: string;
  message?: string;
  userid?: number;
  userfullname?: string;
  created?: number;
}

/** Discussions récentes d'un forum (Moodle 3.7+, sinon l'ancienne fonction paginée) */
const fetchDiscussions = async (forumId: number, token: string): Promise<MoodleDiscussion[]> => {
  try {
    const { data } = await moodleFetch<{ discussions?: MoodleDiscussion[] }>(
      "mod_forum_get_forum_discussions",
      { forumid: forumId, page: 0, perpage: DISCUSSIONS_PER_FORUM },
      token,
    );
    return data?.discussions ?? [];
  } catch {
    const { data } = await moodleFetch<{ discussions?: MoodleDiscussion[] }>(
      "mod_forum_get_forum_discussions_paginated",
      { forumid: forumId, sortby: "timemodified", sortdirection: "DESC", page: 0, perpage: DISCUSSIONS_PER_FORUM },
      token,
    );
    return data?.discussions ?? [];
  }
};

/** Messages d'une discussion, au même format quelle que soit la version de Moodle */
export const fetchPosts = async (discussionId: number, token: string): Promise<NormalizedPost[]> => {
  try {
    const { data } = await moodleFetch<{ posts?: MoodlePostNew[] }>(
      "mod_forum_get_discussion_posts",
      { discussionid: discussionId, sortby: "created", sortdirection: "ASC" },
      token,
    );
    return (data?.posts ?? []).map((p) => ({
      id: p.id,
      parentId: p.hasparent === false ? null : (p.parentid || null),
      subject: p.subject ?? "",
      message: p.message ?? "",
      authorId: p.author?.id ?? null,
      authorName: p.author?.fullname ?? null,
      createdAt: p.timecreated ?? 0,
    }));
  } catch {
    const { data } = await moodleFetch<{ posts?: MoodlePostOld[] }>(
      "mod_forum_get_forum_discussion_posts",
      { discussionid: discussionId },
      token,
    );
    return (data?.posts ?? []).map((p) => ({
      id: p.id,
      parentId: p.parent || null,
      subject: p.subject ?? "",
      message: p.message ?? "",
      authorId: p.userid ?? null,
      authorName: p.userfullname ?? null,
      createdAt: p.created ?? 0,
    }));
  }
};

/**
 * Remplace les messages déjà synchronisés d'une discussion par ceux de Moodle.
 * Les messages en attente d'envoi restent. Renvoie le nombre de messages écrits.
 */
export const storePosts = async (prisma: UserDb, discussionId: number, posts: NormalizedPost[]): Promise<number> => {
  const serverIds = posts.map((p) => p.id);
  // Disparus de Moodle, ou envoyés sans que leur id soit connu (premier message d'une discussion créée ici)
  await prisma.forumPost.deleteMany({
    where: {
      discussionId,
      sync_status: "SYNCED",
      OR: [{ server_id: null }, { server_id: { notIn: serverIds } }],
    },
  });
  let written = 0;
  for (const post of posts) {
    const data = {
      discussionId,
      parentServerId: post.parentId,
      subject: post.subject,
      message: post.message,
      authorName: post.authorName,
      authorMoodleUserId: post.authorId,
      createdAt: post.createdAt,
      sync_status: "SYNCED" as const,
      lastError: null,
    };
    await prisma.forumPost.upsert({ where: { server_id: post.id }, update: data, create: { ...data, server_id: post.id } });
    written++;
  }
  return written;
};

export const pullForums: PullStep = async ({ prisma, token, emitter }) => {
  emitter.emit("progress", { step: "PULL", entity: "forums", status: "start" });

  const enrollments = await prisma.courseEnrollment.findMany({ where: { syncEnabled: true } });
  const courseServerIds = enrollments.map((e) => e.courseServerId);
  let pulled = 0;

  let forums: MoodleForum[] = [];
  if (courseServerIds.length) {
    try {
      const { data } = await moodleFetch<MoodleForum[]>(
        "mod_forum_get_forums_by_courses",
        { courseids: courseServerIds },
        token,
      );
      forums = Array.isArray(data) ? data : [];
    } catch {
      // Forums absents du service web : on garde ce qui est déjà sur cet ordinateur
      emitter.emit("progress", { step: "PULL", entity: "forums", status: "done", pulled: 0 });
      return { pulled: 0, conflicts: 0 };
    }
  }

  const courses = await prisma.course.findMany({
    where: { server_id: { in: courseServerIds } },
    select: { id: true, server_id: true },
  });
  const courseIdOf = new Map(courses.map((c) => [c.server_id, c.id]));
  const modules = await prisma.module.findMany({
    where: { server_id: { in: forums.map((f) => f.cmid) } },
    select: { id: true, server_id: true },
  });
  const moduleIdOf = new Map(modules.map((m) => [m.server_id, m.id]));

  const keptForumIds: number[] = [];
  for (const remote of forums) {
    const courseId = courseIdOf.get(remote.course);
    const moduleId = moduleIdOf.get(remote.cmid);
    if (!courseId || !moduleId) continue; // structure du cours pas encore reçue

    const forumData = {
      moduleId,
      courseId,
      type: remote.type,
      name: remote.name,
      intro: remote.intro || null,
      canCreateDiscussions: Boolean(remote.cancreatediscussions),
    };
    const forum = await prisma.forum.upsert({
      where: { server_id: remote.id },
      update: forumData,
      create: { ...forumData, server_id: remote.id },
    });
    keptForumIds.push(forum.id);

    let discussions: MoodleDiscussion[];
    try {
      discussions = await fetchDiscussions(remote.id, token);
    } catch {
      continue; // forum illisible (droits, groupe) : on passe au suivant
    }

    const keptDiscussionIds: number[] = [];
    for (const d of discussions) {
      const timeModified = d.timemodified ?? d.modified ?? d.created ?? 0;
      const existing = await prisma.forumDiscussion.findUnique({ where: { server_id: d.discussion } });
      const data = {
        forumId: forum.id,
        firstPostServerId: d.id,
        name: d.name || d.subject || "",
        authorName: d.userfullname ?? null,
        authorMoodleUserId: d.userid ?? null,
        createdAt: d.created ?? timeModified,
        timeModified,
        pinned: Boolean(d.pinned),
        numReplies: Number(d.numreplies ?? 0) || 0,
      };
      const discussion = existing
        ? await prisma.forumDiscussion.update({ where: { id: existing.id }, data })
        : await prisma.forumDiscussion.create({ data: { ...data, server_id: d.discussion } });
      keptDiscussionIds.push(discussion.id);
      if (!existing) pulled++;

      // Messages relus seulement si la discussion a bougé
      if (existing && existing.postsSyncedAt === timeModified) continue;
      try {
        const posts = await fetchPosts(d.discussion, token);
        pulled += await storePosts(prisma, discussion.id, posts);
        await prisma.forumDiscussion.update({ where: { id: discussion.id }, data: { postsSyncedAt: timeModified } });
      } catch {
        // Réessayé à la prochaine synchro (postsSyncedAt inchangé)
      }
    }

    // Discussions sorties de la liste (supprimées, ou trop anciennes) : on oublie celles sans envoi en attente
    await prisma.forumDiscussion.deleteMany({
      where: {
        forumId: forum.id,
        id: { notIn: keptDiscussionIds },
        server_id: { not: null },
        posts: { none: { sync_status: { not: "SYNCED" } } },
      },
    });
  }

  // Forums supprimés de Moodle (cours toujours suivis) : sauf s'ils contiennent un envoi en attente
  if (courses.length) {
    await prisma.forum.deleteMany({
      where: {
        courseId: { in: courses.map((c) => c.id) },
        id: { notIn: keptForumIds },
        discussions: { none: { OR: [{ sync_status: { not: "SYNCED" } }, { posts: { some: { sync_status: { not: "SYNCED" } } } }] } },
      },
    });
  }

  emitter.emit("progress", { step: "PULL", entity: "forums", status: "done", pulled });
  return { pulled, conflicts: 0 };
};
