// src/sync/push/pushForumPosts.ts
// Envoie à Moodle ce qui a été écrit hors ligne dans les forums :
//   1. les nouvelles discussions (mod_forum_add_discussion),
//   2. les réponses (mod_forum_add_discussion_post), dans l'ordre où elles ont été écrites.
// Un envoi refusé reste en attente avec la raison (lastError), affichée sous le message.
import { moodleFetch } from "../../config/moodleApi.js";
import { errorMessage } from "../../utils/errors.js";
import { fetchPosts, storePosts } from "../pull/pullForums.js";
import type { PushStep } from "../types.js";

const PENDING = { not: "SYNCED" as const };

export const pushForumPosts: PushStep = async ({ prisma, token, emitter }) => {
  emitter.emit("progress", { step: "PUSH", entity: "forums", status: "start" });
  let pushed = 0;

  // 1. Discussions créées hors ligne
  const newDiscussions = await prisma.forumDiscussion.findMany({
    where:   { server_id: null, sync_status: PENDING },
    include: { forum: { select: { server_id: true } } },
    orderBy: { id: "asc" },
  });
  for (const discussion of newDiscussions) {
    const firstPost = await prisma.forumPost.findFirst({
      where: { discussionId: discussion.id, parentId: null, server_id: null },
      orderBy: { id: "asc" },
    });
    if (!firstPost) continue;
    try {
      const { data } = await moodleFetch<{ discussionid?: number }>(
        "mod_forum_add_discussion",
        { forumid: discussion.forum.server_id, subject: discussion.name, message: firstPost.message },
        token,
      );
      if (!data?.discussionid) throw new Error("Moodle n'a pas renvoyé l'identifiant de la discussion.");
      await prisma.forumDiscussion.update({
        where: { id: discussion.id },
        data:  { server_id: data.discussionid, sync_status: "SYNCED", lastError: null, postsSyncedAt: null },
      });
      await prisma.forumPost.update({ where: { id: firstPost.id }, data: { sync_status: "SYNCED", lastError: null } });
      pushed++;

      // Id du premier message : nécessaire pour envoyer les réponses écrites dessous
      try {
        const posts = await fetchPosts(data.discussionid, token);
        const first = posts.find((p) => p.parentId === null);
        if (first) {
          await prisma.forumPost.update({ where: { id: firstPost.id }, data: { server_id: first.id } });
          await prisma.forumDiscussion.update({ where: { id: discussion.id }, data: { firstPostServerId: first.id } });
          await storePosts(prisma, discussion.id, posts);
        }
      } catch {
        // Les réponses attendront la prochaine synchro
      }
    } catch (err) {
      const error = errorMessage(err);
      await prisma.forumDiscussion.update({ where: { id: discussion.id }, data: { lastError: error } });
      await prisma.forumPost.update({ where: { id: firstPost.id }, data: { lastError: error } });
      emitter.emit("progress", { step: "PUSH_ERROR", entity: "forums", localId: discussion.id, error });
    }
  }

  // 2. Réponses (premier message d'une discussion locale exclu : envoyé ci-dessus)
  const replies = await prisma.forumPost.findMany({
    where:   { server_id: null, sync_status: PENDING, OR: [{ parentId: { not: null } }, { parentServerId: { not: null } }] },
    include: { discussion: { select: { server_id: true } } },
    orderBy: { id: "asc" },
  });
  for (const reply of replies) {
    if (!reply.discussion.server_id) continue; // discussion pas encore envoyée
    let parentServerId = reply.parentServerId;
    if (!parentServerId && reply.parentId) {
      const parent = await prisma.forumPost.findUnique({ where: { id: reply.parentId }, select: { server_id: true } });
      parentServerId = parent?.server_id ?? null;
    }
    if (!parentServerId) continue; // le message auquel on répond n'est pas encore parti

    try {
      const { data } = await moodleFetch<{ postid?: number }>(
        "mod_forum_add_discussion_post",
        { postid: parentServerId, subject: reply.subject, message: reply.message },
        token,
      );
      await prisma.forumPost.update({
        where: { id: reply.id },
        data:  { server_id: data?.postid ?? null, parentServerId, sync_status: "SYNCED", lastError: null },
      });
      // Les messages de la discussion seront relus à la prochaine réception
      await prisma.forumDiscussion.update({ where: { id: reply.discussionId }, data: { postsSyncedAt: null } });
      pushed++;
    } catch (err) {
      const error = errorMessage(err);
      await prisma.forumPost.update({ where: { id: reply.id }, data: { lastError: error } });
      emitter.emit("progress", { step: "PUSH_ERROR", entity: "forums", localId: reply.id, error });
    }
  }

  emitter.emit("progress", { step: "PUSH", entity: "forums", status: "done", pushed });
  return { pushed, conflicts: 0 };
};
