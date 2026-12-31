import { afterEach, describe, expect, it, vi } from "vitest";
import { flushUndoables, pendingUndoables, undoable } from "@/utils/undo";
import { clearDraft, clearDrafts, loadDraft, saveDraft } from "@/utils/drafts";
import { setLocalUser } from "@/utils/api.utils";
import { ariaShortcut, isTyping, matchShortcut, shortcutLabel } from "@/utils/shortcuts";

const touche = (key, extra = {}) => ({ key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });

describe("Annuler au lieu de confirmer (undoable)", () => {
  afterEach(() => vi.useRealTimers());

  it("n'exécute l'action qu'après le délai", async () => {
    vi.useFakeTimers();
    const commit = vi.fn();
    undoable({ message: "Supprimé", commit, delay: 5000 });
    expect(commit).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(commit).toHaveBeenCalledTimes(1);
    expect(pendingUndoables()).toBe(0);
  });

  it("« Annuler » : l'action ne part jamais", async () => {
    vi.useFakeTimers();
    const commit = vi.fn();
    const onUndo = vi.fn();
    const action = undoable({ message: "Envoyé", commit, onUndo, delay: 5000 });
    action.undo();
    await vi.advanceTimersByTimeAsync(10000);
    expect(commit).not.toHaveBeenCalled();
    expect(onUndo).toHaveBeenCalledTimes(1);
    action.undo();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it("la fermeture de la page exécute ce qui attend, une seule fois", async () => {
    const commit = vi.fn();
    undoable({ message: "A", commit });
    undoable({ message: "B", commit });
    await flushUndoables();
    await flushUndoables();
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it("une erreur passe par onError", async () => {
    const onError = vi.fn();
    undoable({ message: "A", commit: () => Promise.reject(new Error("réseau")), onError });
    await flushUndoables();
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "réseau" }));
  });
});

describe("Brouillons", () => {
  it("par profil : un autre profil ne voit pas le brouillon", () => {
    setLocalUser({ id: 1, name: "Amina" });
    saveDraft("forum:reply:3", "Bonjour");
    expect(loadDraft("forum:reply:3")).toBe("Bonjour");
    setLocalUser({ id: 2, name: "Léa" });
    expect(loadDraft("forum:reply:3")).toBeNull();
  });

  it("un texte vide retire le brouillon, clearDrafts retire par préfixe", () => {
    setLocalUser({ id: 1 });
    saveDraft("a", "x");
    saveDraft("a", "   ");
    expect(loadDraft("a")).toBeNull();
    saveDraft("grade:4", { 10: { grade: "12" } });
    saveDraft("grade:5", { 11: { grade: "8" } });
    clearDrafts("grade:4");
    expect(loadDraft("grade:4")).toBeNull();
    expect(loadDraft("grade:5")).toEqual({ 11: { grade: "8" } });
    clearDraft("grade:5");
    expect(loadDraft("grade:5")).toBeNull();
  });

  it("un brouillon de plus de 30 jours est oublié", () => {
    setLocalUser({ id: 1 });
    saveDraft("vieux", "texte");
    const key = Object.keys(localStorage).find((k) => k.endsWith(":vieux"));
    localStorage.setItem(key, JSON.stringify({ value: "texte", at: Date.now() - 31 * 24 * 3600 * 1000 }));
    expect(loadDraft("vieux")).toBeNull();
  });
});

describe("Raccourcis clavier", () => {
  it("reconnaît Ctrl+K, Alt+Maj+S (même si e.key change) et « ? »", () => {
    expect(matchShortcut(touche("k", { ctrlKey: true }), "search")).toBe(true);
    expect(matchShortcut(touche("k"), "search")).toBe(false);
    expect(matchShortcut(touche("k", { ctrlKey: true, shiftKey: true }), "search")).toBe(false);
    expect(matchShortcut({ ...touche("Í"), code: "KeyS", altKey: true, shiftKey: true }, "sync")).toBe(true);
    expect(matchShortcut(touche("?", { shiftKey: true }), "help")).toBe(true);
    expect(matchShortcut(touche("ArrowRight", { altKey: true }), "nextCopy")).toBe(true);
  });

  it("libellés et attribut ARIA", () => {
    expect(shortcutLabel("search")).toBe("Ctrl K");
    expect(shortcutLabel("goCourses")).toBe("G puis C");
    expect(ariaShortcut("search")).toBe("Control+K");
    expect(ariaShortcut("goCourses")).toBeUndefined();
  });

  it("ignore les touches seules pendant la saisie", () => {
    expect(isTyping(document.createElement("textarea"))).toBe(true);
    expect(isTyping(document.createElement("button"))).toBe(false);
  });
});
