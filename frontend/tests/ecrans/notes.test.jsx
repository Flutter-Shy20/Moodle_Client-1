import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "sonner";
import NoteEditor from "@/components/notes/NoteEditor";
import Notes from "@/pages/app/Notes";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";
import { flushUndoables } from "@/utils/undo";
import { act } from "react";

const session = { user: { id: 1, name: "Amina", role: "STUDENT" }, isOnline: true };
const note = (id, extra = {}) => ({
  id, moduleId: id + 100, content: `Contenu ${id}`, moduleName: `Ressource ${id}`, modType: "resource",
  courseId: 1, courseTitle: "Analyse numérique", orphan: false, createdAt: "2026-12-20T10:00:00Z", updatedAt: "2026-12-28T10:00:00Z", ...extra,
});

describe("Fenêtre d'une note", () => {
  const cible = { moduleId: 101, title: "Cours 1 : dérivées", subtitle: "Analyse numérique", note: null };

  it("enregistre tout seul pendant la frappe", async () => {
    const user = userEvent.setup();
    const requetes = mockApi({ "PUT /notes/modules/101": ({ body }) => ({ note: note(1, { content: body.content }) }) });
    const onChange = vi.fn();
    renderAvecSession(<NoteEditor target={cible} onOpenChange={() => {}} onChange={onChange} />, session);

    await user.type(screen.getByRole("textbox", { name: "Note sur Cours 1 : dérivées" }), "Revoir le théorème 2");
    expect(await screen.findByText("Enregistrée sur cet ordinateur", {}, { timeout: 2000 })).toBeInTheDocument();
    const envois = requetes.filter((r) => r.cle === "PUT /notes/modules/101");
    expect(envois.at(-1).body).toEqual({ content: "Revoir le théorème 2" });
    expect(envois.length).toBeLessThan(4); // pas une requête par lettre
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ content: "Revoir le théorème 2" }));
  });

  it("« Terminé » enregistre ce qui reste avant de fermer", async () => {
    const requetes = mockApi({ "PUT /notes/modules/101": ({ body }) => ({ note: note(1, { content: body.content }) }) });
    const onOpenChange = vi.fn();
    renderAvecSession(<NoteEditor target={cible} onOpenChange={onOpenChange} onChange={() => {}} />, session);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Vite écrit" } });
    fireEvent.click(screen.getByRole("button", { name: "Terminé" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(requetes.find((r) => r.cle === "PUT /notes/modules/101").body).toEqual({ content: "Vite écrit" });
  });

  it("une ressource retirée de Moodle : lecture seule, suppression possible", async () => {
    const requetes = mockApi({ "DELETE /notes/7": { __status: 204, body: null } });
    const onChange = vi.fn();
    renderAvecSession(
      <><NoteEditor target={{ moduleId: null, title: "TP routage", note: note(7, { moduleId: null, orphan: true }) }} onOpenChange={() => {}} onChange={onChange} /><Toaster /></>,
      session,
    );
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
    fireEvent.click(screen.getByRole("button", { name: "Supprimer la note" }));
    expect(await screen.findByText("Note supprimée")).toBeInTheDocument();
    // La suppression part après le délai d'annulation
    expect(requetes.some((r) => r.cle === "DELETE /notes/7")).toBe(false);
    await act(() => flushUndoables());
    expect(requetes.some((r) => r.cle === "DELETE /notes/7")).toBe(true);
    expect(onChange).toHaveBeenCalledWith(null);
  });

  it("supprime une note sans confirmation, « Annuler » la remet", async () => {
    const requetes = mockApi({
      "PUT /notes/modules/101": ({ body }) => ({ note: body.content ? note(9, { content: body.content }) : null }),
    });
    const onChange = vi.fn();
    renderAvecSession(
      <><NoteEditor target={{ moduleId: 101, title: "Cours 1", note: note(9, { content: "À réviser" }) }} onOpenChange={() => {}} onChange={onChange} /><Toaster /></>,
      session,
    );
    fireEvent.click(screen.getByRole("button", { name: "Supprimer la note" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ content: "À réviser" })));
    expect(requetes.filter((r) => r.cle === "PUT /notes/modules/101").map((r) => r.body.content)).toEqual(["", "À réviser"]);
  });
});

describe("Page Notes personnelles", () => {
  it("regroupe par cours et cherche dans le texte", async () => {
    const user = userEvent.setup();
    mockApi({ "GET /notes": { notes: [
      note(1, { content: "Théorème des accroissements finis" }),
      note(2, { courseId: 2, courseTitle: "Réseaux", content: "OSPF et aires" }),
      note(3, { moduleId: null, courseId: null, orphan: true, moduleName: "Ancien TP", courseTitle: "Réseaux", content: "à jeter" }),
    ] } });
    renderAvecSession(<Notes />, session, { route: "/app/notes" });

    expect(await screen.findByRole("heading", { name: /Analyse numérique/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Réseaux/ })).toBeInTheDocument();
    expect(screen.getByText("Ressource retirée de Moodle")).toBeInTheDocument();

    await user.type(screen.getByRole("searchbox"), "theoreme");
    expect(screen.queryByText("OSPF et aires")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /accroissements finis/ })).toBeInTheDocument();
  });

  it("ouvre la note demandée par la recherche globale", async () => {
    mockApi({ "GET /notes": { notes: [note(1), note(2, { content: "La bonne note" })] } });
    renderAvecSession(<Notes />, session, { route: "/app/notes?open=2" });
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByRole("textbox")).toHaveValue("La bonne note");
  });

  it("sans note : explique où en écrire", async () => {
    mockApi({ "GET /notes": { notes: [] } });
    renderAvecSession(<Notes />, session, { route: "/app/notes" });
    expect(await screen.findByText("Aucune note pour l'instant")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aller à mes cours" }));
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/course");
  });
});
