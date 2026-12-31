import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { Toaster } from "sonner";
import StoragePanel from "@/components/storage/StoragePanel";
import { flushUndoables } from "@/utils/undo";
import { act } from "react";
import Mediatheque from "@/pages/app/mediatheque/Mediatheque";
import { formatStorage } from "@/utils/file.utils";
import { loadDownloadedFiles, saveDownloadedFiles } from "@/utils/downloads";
import { setLocalUser } from "@/utils/api.utils";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const Mo = 1024 * 1024;
const etudiante = { id: 1, name: "Amina", role: "STUDENT" };
const session = { user: etudiante, isOnline: true };

const usage = {
  totalBytes: 150 * Mo, totalFiles: 4, removableBytes: 140 * Mo,
  courses: [
    { courseId: 1, title: "Analyse numérique", files: 3, bytes: 120 * Mo, removableFiles: 2, removableBytes: 110 * Mo },
    { courseId: 2, title: "Réseaux", files: 1, bytes: 30 * Mo, removableFiles: 1, removableBytes: 30 * Mo },
  ],
};

beforeEach(() => { localStorage.clear(); setLocalUser(etudiante); });

describe("Stockage : affichage des tailles", () => {
  it("écrit les tailles comme on les lit", () => {
    expect(formatStorage(0)).toBe("0 o");
    expect(formatStorage(1536 * 1024)).toBe("1,5 Mo");
    expect(formatStorage(150 * Mo)).toBe("150 Mo");
    expect(formatStorage(1536 * 1024, "en")).toBe("1.5 MB");
  });
});

describe("Panneau de stockage", () => {
  it("montre la place par cours et les fichiers protégés", async () => {
    mockApi({ "GET /files/storage": usage });
    renderAvecSession(<StoragePanel />, session);
    expect(await screen.findByText("150 Mo")).toBeInTheDocument();
    expect(screen.getByText("Analyse numérique")).toBeInTheDocument();
    expect(screen.getByText(/1 protégé/)).toBeInTheDocument();
  });

  it("libère un cours sans confirmation, après le délai d'annulation, et oublie ses badges hors ligne", async () => {
    saveDownloadedFiles(new Set([5, 6, 9]));
    const requetes = mockApi({
      "GET /files/storage": usage,
      "POST /files/free-space": { freedBytes: 110 * Mo, removed: 2, removedIds: [5, 6], kept: 1 },
    });
    renderAvecSession(<><StoragePanel /><Toaster /></>, session);
    await screen.findByText("Analyse numérique");
    fireEvent.click(screen.getAllByRole("button", { name: "Libérer" })[0]);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(await screen.findByText(/2 fichiers \(110 Mo\) seront retirés/)).toBeInTheDocument();
    expect(requetes.some((r) => r.cle === "POST /files/free-space")).toBe(false);
    await act(() => flushUndoables());

    expect(await screen.findByText("110 Mo libérés")).toBeInTheDocument();
    expect(requetes.find((r) => r.cle === "POST /files/free-space").body).toEqual({ courseId: 1 });
    expect([...loadDownloadedFiles()]).toEqual([9]);
  });

  it("« Annuler » garde les fichiers", async () => {
    const requetes = mockApi({ "GET /files/storage": usage });
    renderAvecSession(<><StoragePanel /><Toaster /></>, session);
    await screen.findByText("Analyse numérique");
    fireEvent.click(screen.getAllByRole("button", { name: "Libérer" })[0]);
    fireEvent.click(await screen.findByRole("button", { name: "Annuler" }));
    await act(() => flushUndoables());
    expect(requetes.some((r) => r.cle === "POST /files/free-space")).toBe(false);
    expect(screen.getAllByRole("button", { name: "Libérer" })[0]).toBeEnabled();
  });

  it("désactive « Libérer » quand tout est protégé", async () => {
    mockApi({
      "GET /files/storage": { ...usage, courses: [{ ...usage.courses[0], removableFiles: 0, removableBytes: 0 }] },
    });
    renderAvecSession(<StoragePanel />, session);
    await screen.findByText("Analyse numérique");
    expect(screen.getByRole("button", { name: "Libérer" })).toBeDisabled();
  });
});

describe("Médiathèque : retirer un fichier", () => {
  const fichier = (id, extra) => ({
    id, filename: `cours${id}.pdf`, fileSize: Mo, isDownloaded: true, moodleUrl: "https://m/f", sync_status: "SYNCED", ...extra,
  });

  it("propose « Retirer » seulement pour les fichiers retéléchargeables", async () => {
    let fichiers = [fichier(1), fichier(2, { submissionId: 4 })];
    const requetes = mockApi({
      "GET /files": () => ({ files: fichiers }),
      "DELETE /files/1/local": () => {
        fichiers = [{ ...fichiers[0], isDownloaded: false, localPath: null }, fichiers[1]];
        return { file: fichiers[0], freedBytes: Mo };
      },
    });
    renderAvecSession(<><Mediatheque /><Toaster /></>, session, { route: "/app/mediatheque" });
    await screen.findByText("cours1.pdf");
    expect(screen.queryByRole("button", { name: /Retirer du hors ligne : cours2\.pdf/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Retirer du hors ligne : cours1\.pdf/ }));
    expect(await screen.findByText("« cours1.pdf » retiré du hors ligne")).toBeInTheDocument();
    expect(requetes.some((r) => r.cle === "DELETE /files/1/local")).toBe(true);
    await waitFor(() => expect(screen.queryByRole("button", { name: /Retirer du hors ligne : cours1\.pdf/ })).not.toBeInTheDocument());
  });
});
