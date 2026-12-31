import { describe, expect, it } from "vitest";
import type { MoodleParams } from "../../src/config/moodleApi.js";
import { pullForums } from "../../src/sync/pull/pullForums.js";
import { pushForumPosts } from "../../src/sync/push/pushForumPosts.js";
import { listPendingItems } from "../../src/sync/pending.js";
import { textToHtml } from "../../src/services/forum.service.js";
import { apiAs } from "../helpers/api.js";
import { createTestProfile, dbOf, type TestProfile } from "../helpers/db.js";
import { mockMoodle, syncContext } from "../helpers/sync.js";

/** Cours suivi (Moodle 101) avec un module forum (cmid 701 → forum 71) */
const coursAvecForum = async (p: TestProfile) => {
  const db = dbOf(p);
  const course = await db.course.create({ data: { title: "Analyse numérique", server_id: 101 } });
  await db.courseEnrollment.create({ data: { courseServerId: 101 } });
  await db.module.create({ data: { courseId: course.id, name: "Forum du cours", modType: "forum", server_id: 701, instance: 71 } });
  return course;
};

const forum = (over: Record<string, unknown> = {}) =>
  [{ id: 71, course: 101, type: "general", name: "Forum du cours", intro: "<p>Questions</p>", cmid: 701, cancreatediscussions: true, ...over }];

const discussion = (id: number, timemodified: number, over: Record<string, unknown> = {}) => ({
  id: id * 10, discussion: id, name: `Sujet ${id}`, userid: 2001, userfullname: "Boris Kamga",
  created: 1000, timemodified, numreplies: 1, pinned: false, ...over,
});

const posts = (id: number, extra: object[] = []) => ({
  posts: [
    { id: id * 10, subject: `Sujet ${id}`, message: "<p>Question</p>", hasparent: false, parentid: null, timecreated: 1000, author: { id: 2001, fullname: "Boris Kamga" } },
    { id: id * 10 + 1, subject: `Re: Sujet ${id}`, message: "<p>Réponse</p>", hasparent: true, parentid: id * 10, timecreated: 1100, author: { id: 2002, fullname: "Grâce Essomba" } },
    ...extra,
  ],
});

describe("Forums : réception", () => {
  it("récupère forums, discussions et messages ; ne relit que les discussions qui ont bougé", async () => {
    const p = await createTestProfile();
    const course = await coursAvecForum(p);
    const appels: number[] = [];
    let modifie = 1100;
    mockMoodle({
      mod_forum_get_forums_by_courses: (params: MoodleParams) => {
        expect(params).toMatchObject({ courseids: [101] });
        return forum();
      },
      mod_forum_get_forum_discussions: () => ({ discussions: [discussion(1, modifie), discussion(2, 900, { pinned: true })] }),
      mod_forum_get_discussion_posts: (params: MoodleParams) => { appels.push(Number(params.discussionid)); return posts(Number(params.discussionid)); },
    });
    const { ctx } = syncContext(p);
    expect((await pullForums(ctx)).pulled).toBe(6); // 2 discussions + 4 messages
    expect(appels).toEqual([1, 2]);

    const forums = (await apiAs(p, "get", `/forums?courseId=${course.id}`)).body.forums;
    expect(forums).toEqual([expect.objectContaining({ name: "Forum du cours", type: "general", discussions: 2, unread: 2, pending: 0, canCreateDiscussions: true })]);

    const liste = (await apiAs(p, "get", `/forums/${forums[0].id}/discussions`)).body;
    // Épinglée d'abord
    expect(liste.discussions.map((d: { name: string }) => d.name)).toEqual(["Sujet 2", "Sujet 1"]);
    expect(liste.discussions[1]).toMatchObject({ authorName: "Boris Kamga", replies: 1, unread: 2, pending: false });

    // Rien n'a bougé : aucun message relu
    appels.length = 0;
    await pullForums(ctx);
    expect(appels).toEqual([]);
    // Une discussion a reçu un message : elle seule est relue
    modifie = 1200;
    await pullForums(ctx);
    expect(appels).toEqual([1]);
  });

  it("ouvrir une discussion la marque comme lue et relie les réponses à leur message", async () => {
    const p = await createTestProfile();
    const course = await coursAvecForum(p);
    mockMoodle({
      mod_forum_get_forums_by_courses: forum(),
      mod_forum_get_forum_discussions: { discussions: [discussion(1, 1100)] },
      mod_forum_get_discussion_posts: posts(1),
    });
    await pullForums(syncContext(p).ctx);
    const [{ id: forumId }] = (await apiAs(p, "get", `/forums?courseId=${course.id}`)).body.forums;
    const [{ id }] = (await apiAs(p, "get", `/forums/${forumId}/discussions`)).body.discussions;

    const res = await apiAs(p, "get", `/forums/discussions/${id}`);
    expect(res.status).toBe(200);
    const [question, reponse] = res.body.posts;
    expect(question).toMatchObject({ parentId: null, authorName: "Boris Kamga", message: "<p>Question</p>", pending: false });
    expect(reponse.parentId).toBe(question.id);
    expect((await apiAs(p, "get", `/forums/${forumId}/discussions`)).body.discussions[0].unread).toBe(0);
  });

  it("anciens Moodle : utilise les fonctions de repli", async () => {
    const p = await createTestProfile();
    await coursAvecForum(p);
    mockMoodle({
      mod_forum_get_forums_by_courses: forum(),
      mod_forum_get_forum_discussions: new Error("fonction absente"),
      mod_forum_get_forum_discussions_paginated: { discussions: [discussion(1, 1100)] },
      mod_forum_get_discussion_posts: new Error("fonction absente"),
      mod_forum_get_forum_discussion_posts: { posts: [{ id: 10, discussion: 1, parent: 0, userid: 2001, userfullname: "Boris Kamga", created: 1000, subject: "Sujet 1", message: "<p>Q</p>" }] },
    });
    expect((await pullForums(syncContext(p).ctx)).pulled).toBe(2);
    expect(await dbOf(p).forumPost.count()).toBe(1);
  });

  it("forums absents du service web : la synchro continue sans erreur", async () => {
    const p = await createTestProfile();
    await coursAvecForum(p);
    mockMoodle({ mod_forum_get_forums_by_courses: new Error("Access control exception") });
    expect(await pullForums(syncContext(p).ctx)).toEqual({ pulled: 0, conflicts: 0 });
  });

  it("une discussion supprimée sur Moodle disparaît, sauf si une réponse attend d'être envoyée", async () => {
    const p = await createTestProfile();
    const course = await coursAvecForum(p);
    let liste = [discussion(1, 1100), discussion(2, 1100)];
    mockMoodle({
      mod_forum_get_forums_by_courses: forum(),
      mod_forum_get_forum_discussions: () => ({ discussions: liste }),
      mod_forum_get_discussion_posts: (params: MoodleParams) => posts(Number(params.discussionid)),
    });
    const { ctx } = syncContext(p);
    await pullForums(ctx);
    const [{ id: forumId }] = (await apiAs(p, "get", `/forums?courseId=${course.id}`)).body.forums;
    const discussions = (await apiAs(p, "get", `/forums/${forumId}/discussions`)).body.discussions;
    const d2 = discussions.find((d: { name: string }) => d.name === "Sujet 2");
    const [premier] = (await apiAs(p, "get", `/forums/discussions/${d2.id}`)).body.posts;
    await apiAs(p, "post", `/forums/posts/${premier.id}/replies`).send({ message: "Merci !" });

    liste = [];
    await pullForums(ctx);
    expect((await apiAs(p, "get", `/forums/${forumId}/discussions`)).body.discussions.map((d: { name: string }) => d.name)).toEqual(["Sujet 2"]);
  });
});

describe("Forums : écrire hors ligne puis envoyer", () => {
  const preparer = async () => {
    const p = await createTestProfile();
    const course = await coursAvecForum(p);
    mockMoodle({
      mod_forum_get_forums_by_courses: forum(),
      mod_forum_get_forum_discussions: { discussions: [discussion(1, 1100)] },
      mod_forum_get_discussion_posts: posts(1),
    });
    const { ctx } = syncContext(p);
    await pullForums(ctx);
    const [{ id: forumId }] = (await apiAs(p, "get", `/forums?courseId=${course.id}`)).body.forums;
    const [{ id: discussionId }] = (await apiAs(p, "get", `/forums/${forumId}/discussions`)).body.discussions;
    const [question] = (await apiAs(p, "get", `/forums/discussions/${discussionId}`)).body.posts;
    return { p, ctx, forumId, discussionId, question };
  };

  it("répond hors ligne : visible tout de suite, en attente, puis envoyé à Moodle", async () => {
    const { p, ctx, forumId, discussionId, question } = await preparer();
    const res = await apiAs(p, "post", `/forums/posts/${question.id}/replies`).send({ message: "Voici ma réponse <b>!</b>\n\nDeuxième paragraphe" });
    expect(res.status).toBe(201);
    expect(res.body.post.pending).toBe(true);

    const fil = (await apiAs(p, "get", `/forums/discussions/${discussionId}`)).body.posts;
    expect(fil.at(-1)).toMatchObject({ parentId: question.id, mine: true, pending: true, message: "<p>Voici ma réponse &lt;b&gt;!&lt;/b&gt;</p><p>Deuxième paragraphe</p>" });
    expect((await apiAs(p, "get", `/forums/${forumId}/discussions`)).body.discussions[0]).toMatchObject({ pending: true, replies: 2 });
    expect((await listPendingItems(dbOf(p))).map((i) => [i.kind, i.label, i.detail])).toEqual([["forum_post", "Sujet 1", "reply"]]);

    const envois: MoodleParams[] = [];
    mockMoodle({ mod_forum_add_discussion_post: (params: MoodleParams) => { envois.push(params); return { postid: 99 }; } });
    expect((await pushForumPosts(ctx)).pushed).toBe(1);
    expect(envois).toEqual([{ postid: 10, subject: "Re: Sujet 1", message: expect.stringContaining("Voici ma réponse") }]);
    expect(await listPendingItems(dbOf(p))).toEqual([]);
    expect((await dbOf(p).forumPost.findUnique({ where: { server_id: 99 } }))?.sync_status).toBe("SYNCED");
  });

  it("crée une discussion hors ligne, répond dessous, puis envoie les deux dans l'ordre", async () => {
    const { p, ctx, forumId } = await preparer();
    const res = await apiAs(p, "post", `/forums/${forumId}/discussions`).send({ subject: "Examen de janvier", message: "Quels chapitres ?" });
    expect(res.status).toBe(201);
    const local = res.body.discussion.id;
    const [premier] = (await apiAs(p, "get", `/forums/discussions/${local}`)).body.posts;
    await apiAs(p, "post", `/forums/posts/${premier.id}/replies`).send({ message: "J'ajoute une précision" });

    const appels: [string, MoodleParams][] = [];
    mockMoodle({
      mod_forum_add_discussion: (params: MoodleParams) => { appels.push(["discussion", params]); return { discussionid: 5 }; },
      mod_forum_get_discussion_posts: { posts: [{ id: 50, subject: "Examen de janvier", message: "<p>Quels chapitres ?</p>", hasparent: false, parentid: null, timecreated: 2000, author: { id: 1001, fullname: "Moi" } }] },
      mod_forum_add_discussion_post: (params: MoodleParams) => { appels.push(["réponse", params]); return { postid: 51 }; },
    });
    expect((await pushForumPosts(ctx)).pushed).toBe(2);
    expect(appels).toEqual([
      ["discussion", { forumid: 71, subject: "Examen de janvier", message: "<p>Quels chapitres ?</p>" }],
      ["réponse", { postid: 50, subject: "Re: Examen de janvier", message: "<p>J'ajoute une précision</p>" }],
    ]);
    expect(await listPendingItems(dbOf(p))).toEqual([]);
  });

  it("un envoi refusé reste en attente avec la raison", async () => {
    const { p, ctx, discussionId, question } = await preparer();
    await apiAs(p, "post", `/forums/posts/${question.id}/replies`).send({ message: "Réponse" });
    mockMoodle({ mod_forum_add_discussion_post: new Error("Vous ne pouvez pas répondre dans ce forum") });
    expect((await pushForumPosts(ctx)).pushed).toBe(0);
    const fil = (await apiAs(p, "get", `/forums/discussions/${discussionId}`)).body.posts;
    expect(fil.at(-1)).toMatchObject({ pending: true, error: "Vous ne pouvez pas répondre dans ce forum" });
  });

  it("annule un message pas encore envoyé (avec ses réponses) ; pas un message déjà sur Moodle", async () => {
    const { p, forumId, discussionId, question } = await preparer();
    const r1 = (await apiAs(p, "post", `/forums/posts/${question.id}/replies`).send({ message: "A" })).body.post;
    await apiAs(p, "post", `/forums/posts/${r1.id}/replies`).send({ message: "B" });
    expect((await apiAs(p, "delete", `/forums/posts/${question.id}`)).status).toBe(409);
    expect((await apiAs(p, "delete", `/forums/posts/${r1.id}`)).body).toEqual({ cancelled: "post" });
    expect((await apiAs(p, "get", `/forums/discussions/${discussionId}`)).body.posts).toHaveLength(2);

    const d = (await apiAs(p, "post", `/forums/${forumId}/discussions`).send({ subject: "S", message: "M" })).body.discussion;
    const [premier] = (await apiAs(p, "get", `/forums/discussions/${d.id}`)).body.posts;
    expect((await apiAs(p, "delete", `/forums/posts/${premier.id}`)).body).toEqual({ cancelled: "discussion" });
    expect((await apiAs(p, "get", `/forums/discussions/${d.id}`)).status).toBe(404);
  });

  it("refuse une discussion là où Moodle ne l'autorise pas, et les champs vides", async () => {
    const p = await createTestProfile();
    const course = await coursAvecForum(p);
    mockMoodle({ mod_forum_get_forums_by_courses: forum({ type: "news", cancreatediscussions: false }), mod_forum_get_forum_discussions: { discussions: [] } });
    await pullForums(syncContext(p).ctx);
    const [{ id: forumId }] = (await apiAs(p, "get", `/forums?courseId=${course.id}`)).body.forums;
    expect((await apiAs(p, "post", `/forums/${forumId}/discussions`).send({ subject: "S", message: "M" })).status).toBe(403);
    expect((await apiAs(p, "get", "/forums?courseId=abc")).status).toBe(400);
    expect((await apiAs(p, "post", "/forums/posts/999/replies").send({ message: "x" })).status).toBe(404);
  });

  it("le journal d'activité garde l'action sans le texte du message", async () => {
    const { p, question } = await preparer();
    await apiAs(p, "post", `/forums/posts/${question.id}/replies`).send({ message: "Texte privé" });
    const { entries } = (await apiAs(p, "get", "/audit?category=forum")).body;
    expect(entries).toEqual([expect.objectContaining({ action: "forum.reply", target: "Sujet 1", courseTitle: "Analyse numérique" })]);
    expect(JSON.stringify(entries)).not.toContain("Texte privé");
  });
});

describe("textToHtml", () => {
  it("échappe le HTML et garde paragraphes et retours à la ligne", () => {
    expect(textToHtml("  a<b>\r\nligne 2\n\n\nc&d ")).toBe("<p>a&lt;b&gt;<br>ligne 2</p><p>c&amp;d</p>");
  });
});
