import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { act } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import Forum from "@/pages/app/forums/Forum";
import ForumDiscussion from "@/pages/app/forums/ForumDiscussion";
import CourseForums from "@/components/forums/CourseForums";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";
import { flushUndoables } from "@/utils/undo";

afterEach(() => localStorage.clear());

const session = { user: { id: 1, name: "Amina", role: "STUDENT", moodleUserId: 7 }, isOnline: true };
const maintenant = Math.floor(Date.now() / 1000);

const ecrans = (
  <>
    <Routes>
      <Route path="/app/forums/discussions/:discussionId" element={<ForumDiscussion />} />
      <Route path="/app/forums/:forumId" element={<Forum />} />
    </Routes>
    <Toaster />
  </>
);

const forum = (extra = {}) => ({
  id: 3, name: "Forum du cours", type: "general", intro: "<p>Posez vos questions</p>", canCreateDiscussions: true,
  course: { id: 1, title: "Analyse numérique" }, ...extra,
});

const discussion = (id, extra = {}) => ({
  id, name: `Sujet ${id}`, authorName: "Boris Kamga", createdAt: maintenant - 7200, lastPostAt: maintenant - 600,
  pinned: false, replies: 2, unread: 0, pending: false, error: null, ...extra,
});

const fil = (extra = []) => ({
  discussion: { id: 8, name: "Examen de janvier", pinned: false, pending: false, error: null, lastReadAt: maintenant - 3600, forum: { id: 3, name: "Forum du cours", type: "general", course: { id: 1, title: "Analyse numérique" } } },
  posts: [
    { id: 20, parentId: null, subject: "Examen", message: "<p>Quels chapitres ?</p><script>alert(1)</script>", authorName: "Boris Kamga", mine: false, createdAt: maintenant - 7200, pending: false, error: null },
    { id: 21, parentId: 20, subject: "Re", message: "<p>Les chapitres 1 à 3.</p>", authorName: "Grâce Essomba", mine: false, createdAt: maintenant - 600, pending: false, error: null },
    ...extra,
  ],
});

describe("Onglet Forums d'un cours", () => {
  it("liste les forums avec non lues et envois en attente", async () => {
    mockApi({ "GET /forums": { forums: [
      { id: 3, name: "Forum du cours", type: "general", discussions: 4, unread: 2, pending: 1, canCreateDiscussions: true },
      { id: 4, name: "Annonces", type: "news", discussions: 0, unread: 0, pending: 0, canCreateDiscussions: false },
    ] } });
    renderAvecSession(<CourseForums courseId={1} />, session);
    const lien = await screen.findByRole("link", { name: /Forum du cours/ });
    expect(lien).toHaveAttribute("href", "/app/forums/3");
    expect(within(lien).getByText("2 non lues")).toBeInTheDocument();
    expect(within(lien).getByText("1 en attente d'envoi")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Annonces/ })).toHaveTextContent("0 discussion");
  });

  it("aucun forum : message explicite", async () => {
    mockApi({ "GET /forums": { forums: [] } });
    renderAvecSession(<CourseForums courseId={1} />, session);
    expect(await screen.findByText(/n'a pas de forum/)).toBeInTheDocument();
  });
});

describe("Écran d'un forum", () => {
  it("affiche les discussions : épinglée, non lue, en attente, non envoyée", async () => {
    mockApi({ "GET /forums/3/discussions": { forum: forum(), discussions: [
      discussion(1, { pinned: true, unread: 3 }),
      discussion(2, { pending: true, error: "Vous ne pouvez pas répondre" }),
    ] } });
    renderAvecSession(ecrans, session, { route: "/app/forums/3" });
    expect(await screen.findByRole("heading", { name: "Forum du cours" })).toBeInTheDocument();
    expect(screen.getByText("Posez vos questions")).toBeInTheDocument();
    const [d1, d2] = screen.getAllByRole("link", { name: /Sujet/ });
    expect(d1).toHaveAttribute("href", "/app/forums/discussions/1");
    expect(within(d1).getByLabelText("Épinglée")).toBeInTheDocument();
    expect(within(d1).getByText("3 nouveaux")).toBeInTheDocument();
    expect(within(d2).getByText("En attente d'envoi")).toBeInTheDocument();
    expect(within(d2).getByText("Pas envoyé : Vous ne pouvez pas répondre")).toBeInTheDocument();
  });

  it("crée une discussion hors ligne puis l'ouvre", async () => {
    const requetes = mockApi({
      "GET /forums/3/discussions": { forum: forum(), discussions: [] },
      "POST /forums/3/discussions": { discussion: { id: 8, pending: true } },
      "GET /forums/discussions/8": fil(),
    });
    renderAvecSession(ecrans, session, { route: "/app/forums/3" });
    fireEvent.click((await screen.findAllByRole("button", { name: "Nouvelle discussion" }))[0]);
    const fenetre = await screen.findByRole("dialog");
    const creer = within(fenetre).getByRole("button", { name: "Créer la discussion" });
    expect(creer).toBeDisabled();
    fireEvent.change(within(fenetre).getByLabelText("Sujet"), { target: { value: "Examen de janvier" } });
    fireEvent.change(within(fenetre).getByLabelText("Message"), { target: { value: "Quels chapitres ?" } });
    fireEvent.click(creer);
    expect(await screen.findByText(/Discussion gardée/)).toBeInTheDocument();
    expect(requetes.find((r) => r.cle === "POST /forums/3/discussions").body).toEqual({ subject: "Examen de janvier", message: "Quels chapitres ?" });
    await waitFor(() => expect(screen.getByTestId("adresse")).toHaveTextContent("/app/forums/discussions/8"));
  });

  it("pas le droit d'ouvrir une discussion (annonces) : pas de bouton", async () => {
    mockApi({ "GET /forums/3/discussions": { forum: forum({ type: "news", canCreateDiscussions: false }), discussions: [] } });
    renderAvecSession(ecrans, session, { route: "/app/forums/3" });
    expect(await screen.findByText("Aucune discussion pour l'instant.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Nouvelle discussion" })).not.toBeInTheDocument();
  });
});

describe("Écran d'une discussion", () => {
  it("affiche le fil, nettoie le HTML et signale les nouveaux messages", async () => {
    mockApi({ "GET /forums/discussions/8": fil() });
    const { container } = renderAvecSession(ecrans, session, { route: "/app/forums/discussions/8" });
    expect(await screen.findByRole("heading", { name: "Examen de janvier" })).toBeInTheDocument();
    const messages = screen.getAllByRole("article");
    expect(messages).toHaveLength(2);
    expect(within(messages[0]).getByText("Quels chapitres ?")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    // La réponse est arrivée après la dernière lecture
    expect(within(messages[1]).getByText("Nouveau")).toBeInTheDocument();
    expect(within(messages[0]).queryByText("Nouveau")).not.toBeInTheDocument();
  });

  it("répond à un message : affiché tout de suite, envoyé après le délai d'annulation", async () => {
    let posts = fil();
    const requetes = mockApi({
      "GET /forums/discussions/8": () => posts,
      "POST /forums/posts/21/replies": ({ body }) => {
        posts = fil([{ id: 30, parentId: 21, subject: "Re", message: `<p>${body.message}</p>`, authorName: "Amina", mine: true, createdAt: maintenant, pending: true, error: null }]);
        return { post: { id: 30, pending: true } };
      },
    });
    renderAvecSession(ecrans, session, { route: "/app/forums/discussions/8" });
    const reponse = (await screen.findAllByRole("article"))[1];
    fireEvent.click(within(reponse).getByRole("button", { name: "Répondre" }));
    fireEvent.change(within(reponse).getByRole("textbox", { name: "Répondre à Grâce Essomba" }), { target: { value: "Merci !" } });
    fireEvent.click(within(reponse).getByRole("button", { name: "Envoyer" }));

    // Affiché tout de suite, mais rien n'est encore parti : « Annuler » reste possible
    expect(await screen.findByText(/Réponse gardée/)).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(3);
    expect(screen.getByText("Merci !")).toBeInTheDocument();
    expect(requetes.some((r) => r.cle === "POST /forums/posts/21/replies")).toBe(false);

    await act(() => flushUndoables());
    expect(requetes.find((r) => r.cle === "POST /forums/posts/21/replies").body).toEqual({ message: "Merci !" });
    const mien = await waitFor(() => {
      const list = screen.getAllByRole("article");
      expect(list).toHaveLength(3);
      expect(within(list[2]).getByRole("button", { name: "Annuler l'envoi" })).toBeInTheDocument();
      return list[2];
    });
    expect(within(mien).getByText("Moi")).toBeInTheDocument();
    expect(within(mien).getByText("En attente d'envoi")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Synchroniser maintenant" })).toBeInTheDocument();
  });

  it("« Annuler » juste après l'envoi : rien ne part, le texte revient dans le champ", async () => {
    const requetes = mockApi({ "GET /forums/discussions/8": fil() });
    renderAvecSession(ecrans, session, { route: "/app/forums/discussions/8" });
    const champ = await screen.findByRole("textbox", { name: "Répondre à la discussion" });
    fireEvent.change(champ, { target: { value: "Je ne suis pas sûr" } });
    fireEvent.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(champ).toHaveValue("");
    fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));

    await waitFor(() => expect(screen.getByRole("textbox", { name: "Répondre à la discussion" })).toHaveValue("Je ne suis pas sûr"));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    await act(() => flushUndoables());
    expect(requetes.some((r) => r.cle.startsWith("POST"))).toBe(false);
  });

  it("garde la réponse en brouillon : elle revient à la réouverture", async () => {
    mockApi({ "GET /forums/discussions/8": fil() });
    const premier = renderAvecSession(ecrans, session, { route: "/app/forums/discussions/8" });
    fireEvent.change(await screen.findByRole("textbox", { name: "Répondre à la discussion" }), { target: { value: "À finir ce soir" } });
    premier.unmount();

    renderAvecSession(ecrans, session, { route: "/app/forums/discussions/8" });
    expect(await screen.findByRole("textbox", { name: "Répondre à la discussion" })).toHaveValue("À finir ce soir");
    expect(screen.getByText(/Brouillon retrouvé/)).toBeInTheDocument();
  });

  it("annule un message pas encore envoyé sans confirmation, « Rétablir » possible", async () => {
    let posts = fil([{ id: 30, parentId: 21, subject: "Re", message: "<p>Brouillon</p>", authorName: "Amina", mine: true, createdAt: maintenant, pending: true, error: null }]);
    const requetes = mockApi({
      "GET /forums/discussions/8": () => posts,
      "DELETE /forums/posts/30": () => { posts = fil(); return { cancelled: "post" }; },
    });
    renderAvecSession(ecrans, session, { route: "/app/forums/discussions/8" });
    const mien = (await screen.findAllByRole("article"))[2];
    fireEvent.click(within(mien).getByRole("button", { name: "Annuler l'envoi" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText("Envoi annulé.")).toBeInTheDocument();
    expect(screen.getAllByRole("article")).toHaveLength(2);

    // « Rétablir » : le message revient, rien n'est supprimé
    fireEvent.click(screen.getByRole("button", { name: "Rétablir" }));
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(3));

    fireEvent.click(within(screen.getAllByRole("article")[2]).getByRole("button", { name: "Annuler l'envoi" }));
    await act(() => flushUndoables());
    expect(requetes.some((r) => r.cle === "DELETE /forums/posts/30")).toBe(true);
    await waitFor(() => expect(screen.getAllByRole("article")).toHaveLength(2));
  });
});
