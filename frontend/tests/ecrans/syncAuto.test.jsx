import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import SyncStatusBadge from "@/components/simple/SyncStatusBadge";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const session = { user: { id: 1, name: "Amina", role: "STUDENT" }, isMoodleOnline: true };
const ilYa = (ms) => new Date(Date.now() - ms).toISOString();

const afficher = (autoSync) => {
  mockApi({ "GET /sync/logs": { logs: [{ id: 1, status: "SUCCESS", startedAt: ilYa(2 * 3600e3), finishedAt: ilYa(2 * 3600e3) }] } });
  renderAvecSession(<SyncStatusBadge full autoSync={autoSync} />, session);
};

describe("Badge de synchronisation automatique", () => {
  it("affiche la dernière synchro automatique, même absente de l'historique", async () => {
    afficher({ active: true, lastSuccessAt: Date.now() - 1000, pending: 0 });
    expect(await screen.findByText("Synchro cette minute-ci")).toBeInTheDocument();
    expect(screen.queryByText(/il y a 2 h/)).not.toBeInTheDocument();
  });

  it("sans synchro automatique récente : la date de l'historique", async () => {
    afficher({ active: true, lastSuccessAt: null, pending: 0 });
    expect(await screen.findByText("Synchro il y a 2 h")).toBeInTheDocument();
  });

  it("une modification en attente : au singulier", async () => {
    afficher({ active: true, pending: 1 });
    expect(screen.getByText("1 modification en attente")).toBeInTheDocument();
  });

  it("plusieurs modifications refusées par Moodle", async () => {
    afficher({ active: true, pending: 3, stuck: true });
    expect(screen.getByText("3 modifications non envoyées")).toBeInTheDocument();
  });

  it("token Moodle expiré : demande de se reconnecter", async () => {
    afficher({ active: true, paused: "token", pending: 0 });
    expect(screen.getByText("Session Moodle expirée : reconnectez-vous")).toBeInTheDocument();
  });

  it("affiche une erreur de synchronisation au lieu d'un état vert silencieux", async () => {
    afficher({ active: true, pending: 0, lastError: "base locale illisible" });
    expect(screen.getByText("Erreur de synchronisation automatique")).toBeInTheDocument();
    expect(screen.getByRole("status", { name: /Erreur de synchronisation automatique/ }))
      .toHaveAttribute("title", expect.stringContaining("base locale illisible"));
  });

  it("signale que le backend n'est plus joignable", async () => {
    afficher({ active: true, pending: 0, connectionError: true });
    expect(screen.getByText("Serveur du client inaccessible")).toBeInTheDocument();
  });
});
