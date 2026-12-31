// src/services/forum.service.ts
// Forums des cours, lus depuis la base locale (remplie par pullForums).
// Écrire une réponse ou une discussion fonctionne hors ligne : le message est gardé en
// PENDING_PUSH et envoyé à Moodle par pushForumPosts à la synchro suivante.
import type { UserDb } from "../config/db.js";
import { HttpError } from "../utils/errors.js";

export const SUBJECT_MAX = 255;
export const MESSAGE_MAX = 20_000;

const now = (): number => Math.floor(Date.now() / 1000);

// Texte placé entre balises (jamais dans un attribut) : &, < et > suffisent
const escapeHtml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Texte saisi → HTML de Moodle : paragraphes séparés par une ligne vide, retours à la ligne gardés */
export const textToHtml = (text: string): string =>
  text
    .replace(/\r\n?/g, "\n")
    .trim()
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`)
    .join("");

const readText = (value: unknown, field: string, max: number): string => {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, `Le champ « ${field} » est obligatoire.`);
  if (value.length > max) throw new HttpError(400, `Le champ « ${field} » dépasse ${max} caractères.`);
  return value.trim();
};

const currentUser = async (prisma: UserDb) => {
  const user = await prisma.localUser.findFirst({ select: { name: true, moodleUserId: true } });
  if (!user) throw new HttpError(401, "Profil introuvable.");
  return user;
};

const isPending = (status: string): boolean => status !== "SYNCED";

// ─── Lecture ────────────────────────────────────────────────────────────────

/** Forums d'un cours, avec le nombre de discussions, de non lues et d'envois en attente */
export const listForums = async (prisma: UserDb, courseId: number) => {
  const forums = await prisma.forum.findMany({
    where:   { courseId },
    include: {
      module: { select: { sortOrder: true, section: { select: { sectionIndex: true } } } },
      discussions: {
        select: {
          lastReadAt: true, sync_status: true,
          posts: { select: { createdAt: true, sync_status: true, authorMoodleUserId: true } },
        },
      },
    },
  });
  const me = await currentUser(prisma);
  return forums
    .sort((a, b) =>
      (a.module.section?.sectionIndex ?? 0) - (b.module.section?.sectionIndex ?? 0) || a.module.sortOrder - b.module.sortOrder)
    .map((f) => ({
      id: f.id,
      name: f.name,
      type: f.type,
      intro: f.intro,
      canCreateDiscussions: f.canCreateDiscussions,
      discussions: f.discussions.length,
      unread: f.discussions.filter((d) => unreadCount(d, me.moodleUserId) > 0).length,
      pending: f.discussions.reduce((n, d) => n + d.posts.filter((p) => isPending(p.sync_status)).length, 0),
    }));
};

type DiscussionForUnread = {
  lastReadAt: number | null;
  posts: { createdAt: number; sync_status: string; authorMoodleUserId: number | null }[];
};

/** Messages des autres, arrivés depuis la dernière lecture */
const unreadCount = (d: DiscussionForUnread, myMoodleId: number | null): number =>
  d.posts.filter((p) =>
    !isPending(p.sync_status)
    && p.authorMoodleUserId !== myMoodleId
    && (d.lastReadAt === null || p.createdAt > d.lastReadAt)).length;

const forumOrThrow = async (prisma: UserDb, forumId: number) => {
  const forum = await prisma.forum.findUnique({
    where:   { id: forumId },
    include: { course: { select: { id: true, title: true } } },
  });
  if (!forum) throw new HttpError(404, "Forum introuvable.");
  return forum;
};

/** Discussions d'un forum : épinglées d'abord, puis la plus récemment active */
export const listDiscussions = async (prisma: UserDb, forumId: number) => {
  const forum = await forumOrThrow(prisma, forumId);
  const me = await currentUser(prisma);
  const discussions = await prisma.forumDiscussion.findMany({
    where:   { forumId },
    include: { posts: { select: { createdAt: true, sync_status: true, authorMoodleUserId: true, parentId: true, parentServerId: true } } },
    orderBy: [{ pinned: "desc" }, { timeModified: "desc" }],
  });
  return {
    forum: {
      id: forum.id, name: forum.name, type: forum.type, intro: forum.intro,
      canCreateDiscussions: forum.canCreateDiscussions, course: forum.course,
    },
    discussions: discussions.map((d) => {
      const localReplies = d.posts.filter((p) => isPending(p.sync_status) && (p.parentId || p.parentServerId)).length;
      const lastPostAt = Math.max(d.timeModified, ...d.posts.map((p) => p.createdAt));
      return {
        id: d.id,
        name: d.name,
        authorName: d.authorName,
        createdAt: d.createdAt,
        lastPostAt,
        pinned: d.pinned,
        replies: d.numReplies + localReplies,
        unread: unreadCount(d, me.moodleUserId),
        pending: isPending(d.sync_status) || localReplies > 0,
        error: d.lastError,
      };
    }),
  };
};

/** Une discussion et ses messages (marquée comme lue) */
export const getDiscussion = async (prisma: UserDb, discussionId: number) => {
  const discussion = await prisma.forumDiscussion.findUnique({
    where:   { id: discussionId },
    include: {
      forum: { select: { id: true, name: true, type: true, course: { select: { id: true, title: true } } } },
      posts: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] },
    },
  });
  if (!discussion) throw new HttpError(404, "Discussion introuvable.");
  const me = await currentUser(prisma);
  const localIdOf = new Map(discussion.posts.filter((p) => p.server_id).map((p) => [p.server_id, p.id]));

  await prisma.forumDiscussion.update({ where: { id: discussion.id }, data: { lastReadAt: now() } });

  return {
    discussion: {
      id: discussion.id,
      name: discussion.name,
      pinned: discussion.pinned,
      pending: isPending(discussion.sync_status),
      error: discussion.lastError,
      forum: discussion.forum,
      /** Messages arrivés depuis la dernière ouverture : à mettre en avant */
      lastReadAt: discussion.lastReadAt,
    },
    posts: discussion.posts.map((p) => ({
      id: p.id,
      parentId: p.parentId ?? (p.parentServerId ? localIdOf.get(p.parentServerId) ?? null : null),
      subject: p.subject,
      message: p.message,
      authorName: p.authorName,
      mine: p.authorMoodleUserId !== null && p.authorMoodleUserId === me.moodleUserId,
      createdAt: p.createdAt,
      pending: isPending(p.sync_status),
      error: p.lastError,
    })),
  };
};

// ─── Écriture (hors ligne) ──────────────────────────────────────────────────

/** Nouvelle discussion, envoyée à la prochaine synchro */
export const createDiscussion = async (prisma: UserDb, forumId: number, body: { subject?: unknown; message?: unknown }) => {
  const forum = await forumOrThrow(prisma, forumId);
  if (!forum.canCreateDiscussions) throw new HttpError(403, "Vous ne pouvez pas ouvrir de discussion dans ce forum.");
  const subject = readText(body?.subject, "sujet", SUBJECT_MAX);
  const message = readText(body?.message, "message", MESSAGE_MAX);
  const me = await currentUser(prisma);
  const at = now();

  const discussion = await prisma.forumDiscussion.create({
    data: {
      forumId, name: subject, authorName: me.name, authorMoodleUserId: me.moodleUserId,
      createdAt: at, timeModified: at, lastReadAt: at, sync_status: "PENDING_PUSH",
      posts: {
        create: {
          subject, message: textToHtml(message), authorName: me.name, authorMoodleUserId: me.moodleUserId,
          createdAt: at, sync_status: "PENDING_PUSH",
        },
      },
    },
  });
  return { id: discussion.id, pending: true };
};

/** Réponse à un message (envoyé ou non), envoyée à la prochaine synchro */
export const replyToPost = async (prisma: UserDb, postId: number, body: { message?: unknown }) => {
  const parent = await prisma.forumPost.findUnique({
    where:   { id: postId },
    include: { discussion: { select: { id: true, name: true } } },
  });
  if (!parent) throw new HttpError(404, "Message introuvable.");
  const message = readText(body?.message, "message", MESSAGE_MAX);
  const me = await currentUser(prisma);
  const at = now();
  const name = parent.discussion.name;
  const subject = (/^re\s*:/i.test(name) ? name : `Re: ${name}`).slice(0, SUBJECT_MAX);

  const post = await prisma.forumPost.create({
    data: {
      discussionId: parent.discussion.id,
      // Message déjà sur Moodle : on garde son id ; sinon on le relie au message local
      parentServerId: parent.server_id ?? null,
      parentId: parent.server_id ? null : parent.id,
      subject, message: textToHtml(message), authorName: me.name, authorMoodleUserId: me.moodleUserId,
      createdAt: at, sync_status: "PENDING_PUSH",
    },
  });
  await prisma.forumDiscussion.update({ where: { id: parent.discussion.id }, data: { lastReadAt: at } });
  return { id: post.id, pending: true };
};

/**
 * Annule un message pas encore envoyé, avec les réponses locales écrites dessous.
 * Le premier message d'une discussion créée hors ligne annule toute la discussion.
 */
export const cancelPendingPost = async (prisma: UserDb, postId: number) => {
  const post = await prisma.forumPost.findUnique({
    where:   { id: postId },
    include: { discussion: { select: { id: true, server_id: true } } },
  });
  if (!post) throw new HttpError(404, "Message introuvable.");
  if (!isPending(post.sync_status)) throw new HttpError(409, "Ce message est déjà sur Moodle : il ne peut plus être annulé ici.");

  const isLocalDiscussionStart = !post.discussion.server_id && !post.parentId && !post.parentServerId;
  if (isLocalDiscussionStart) {
    await prisma.forumDiscussion.delete({ where: { id: post.discussion.id } });
    return { cancelled: "discussion" as const };
  }

  // Le message et ses descendants locaux (réponses écrites dessous, hors ligne elles aussi)
  const locals = await prisma.forumPost.findMany({
    where:  { discussionId: post.discussion.id, server_id: null },
    select: { id: true, parentId: true },
  });
  const toDelete = new Set([post.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const p of locals) {
      if (p.parentId && toDelete.has(p.parentId) && !toDelete.has(p.id)) { toDelete.add(p.id); grew = true; }
    }
  }
  await prisma.forumPost.deleteMany({ where: { id: { in: [...toDelete] } } });
  return { cancelled: "post" as const };
};
