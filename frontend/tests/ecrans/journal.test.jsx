import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import Activity from "@/pages/app/Activity";
import { mockApi, status } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const session = { user: { id: 1, name: "Amina", role: "STUDENT" }, isMoodleOnline: true };
const maintenant = new Date();
const ilYa = (h) => new Date(maintenant.getTime() - h * 3600e3).toISOString();

const SUMMARY = {
  currentLogin: { at: ilYa(0), device: "Chrome / Linux", ip: "127.0.0.1" },
  previousLogin: { at: ilYa(30), device: "Firefox / Windows", ip: "127.0.0.1" },
  failedLogins30d: 2, failures30d: 3, actions30d: 12, retentionDays: 180,
};

const ENTREES = [
  { id: 3, at: ilYa(0), action: "assignment.submit", category: "assignment", status: "SUCCESS", source: "user", target: "TP 1", courseTitle: "Algorithmique", detail: null, device: "Chrome / Linux" },
  { id: 2, at: ilYa(0), action: "sync.run", category: "sync", status: "SUCCESS", source: "auto", target: null, courseTitle: null, detail: { mode: "push", pushed: 1, pulled: 0, conflicts: 0, errors: 0 }, device: null },
  { id: 1, at: ilYa(0), action: "auth.login_failed", category: "auth", status: "FAILURE", source: "user", target: null, courseTitle: null, detail: null, device: "Firefox / Windows" },
];

describe("Journal d'activité", () => {
  it("affiche les connexions, les mots de passe incorrects et les actions", async () => {
    mockApi({ "GET /audit/summary": SUMMARY, "GET /audit": { entries: ENTREES, nextCursor: null } });
    renderAvecSession(<Activity />, session);

    expect(await screen.findByText("2 mots de passe incorrects ces 30 derniers jours")).toBeInTheDocument();
    const precedente = screen.getByText("Connexion précédente").parentElement;
    expect(within(precedente).getByText("Firefox / Windows")).toBeInTheDocument();

    const remise = (await screen.findByText("Devoir remis")).closest("li");
    expect(within(remise).getByText(/TP 1/)).toBeInTheDocument();
    expect(within(remise).getByText("Algorithmique")).toBeInTheDocument();

    const synchro = screen.getByText("1 envoyé(s), 0 reçu(s)").closest("li");
    expect(within(synchro).getByText("Synchronisation")).toBeInTheDocument();
    expect(within(synchro).getByText("Automatique")).toBeInTheDocument();
    expect(within(synchro).getByText("1 envoyé(s), 0 reçu(s)")).toBeInTheDocument();

    expect(within(screen.getByText("Mot de passe incorrect").closest("li")).getByText("Échec")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Aujourd'hui" })).toBeInTheDocument();
  });

  it("filtres : catégorie, échecs seulement, période", async () => {
    const requetes = mockApi({ "GET /audit/summary": SUMMARY, "GET /audit": { entries: [], nextCursor: null } });
    renderAvecSession(<Activity />, session);
    await screen.findByText("Aucune action avec ces filtres.");

    await userEvent.click(screen.getByRole("button", { name: "Connexion et sécurité" }));
    await userEvent.click(screen.getByRole("switch", { name: "Échecs seulement" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Période" })).getByRole("button", { name: "Tout" }));

    await waitFor(() => {
      const url = requetes.filter((r) => r.cle === "GET /audit").at(-1).url;
      expect(url.searchParams.get("category")).toBe("auth,security");
      expect(url.searchParams.get("status")).toBe("FAILURE");
      expect(url.searchParams.has("from")).toBe(false);
    });
  });

  it("par défaut : 30 derniers jours", async () => {
    const requetes = mockApi({ "GET /audit/summary": SUMMARY, "GET /audit": { entries: [], nextCursor: null } });
    renderAvecSession(<Activity />, session);
    await screen.findByText("Aucune action avec ces filtres.");
    const from = new Date(requetes.find((r) => r.cle === "GET /audit").url.searchParams.get("from"));
    expect(Math.round((Date.now() - from) / 86_400_000)).toBe(30);
  });

  it("« Afficher plus » demande la page suivante", async () => {
    const requetes = mockApi({
      "GET /audit/summary": SUMMARY,
      "GET /audit": ({ url }) => url.searchParams.get("cursor")
        ? { entries: [{ ...ENTREES[0], id: 9, action: "note.save", category: "note" }], nextCursor: null }
        : { entries: ENTREES, nextCursor: 1 },
    });
    renderAvecSession(<Activity />, session);
    await userEvent.click(await screen.findByRole("button", { name: "Afficher plus" }));
    expect(await screen.findByText("Note personnelle enregistrée")).toBeInTheDocument();
    expect(requetes.filter((r) => r.cle === "GET /audit").at(-1).url.searchParams.get("cursor")).toBe("1");
    expect(screen.queryByRole("button", { name: "Afficher plus" })).not.toBeInTheDocument();
  });

  it("erreur de chargement : message et bouton pour réessayer", async () => {
    mockApi({ "GET /audit/summary": SUMMARY, "GET /audit": status(500, { error: "boom" }) });
    renderAvecSession(<Activity />, session);
    expect(await screen.findByText("Le journal n'a pas pu être chargé")).toBeInTheDocument();
  });
});
