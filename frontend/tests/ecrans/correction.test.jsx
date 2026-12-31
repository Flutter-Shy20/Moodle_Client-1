import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "sonner";
import { TeacherGradePage } from "@/pages/app/evaluations/components/TeacherGradePage";
import { nextToGrade, parseGrade, reusableComments } from "@/utils/gradingQueue";
import { mockApi } from "../helpers/api";
import { renderAvecSession } from "../helpers/render";

const enseignant = { user: { id: 1, name: "M. Fotso", role: "TEACHER" }, isOnline: true };
const devoir = { id: 3, name: "TP 1 : interpolation", gradeMax: 20, course: { id: 1, title: "Analyse numérique" } };

const copie = (id, studentName, state, extra = {}) => ({
  studentName,
  submission: { id, state, submissionText: `Réponse de ${studentName}`, submittedFiles: [], ...extra },
});

const file = () => [
  copie(1, "Amina Tchoua", "SUBMITTED"),
  copie(2, "Paul Mbarga", "GRADED", { grade: 15, feedback: "Bonne démarche." }),
  copie(3, "Léa Ngono", "SUBMITTED"),
];

const noter = () => ({
  "PUT /submissions/1/grade": ({ body }) => ({ submission: { id: 1, ...body, state: "GRADED" }, message: "Note enregistrée" }),
  "PUT /submissions/3/grade": ({ body }) => ({ submission: { id: 3, ...body, state: "GRADED" }, message: "Note enregistrée" }),
});

const ouvrir = (onRetour = vi.fn(), queue = file()) => {
  renderAvecSession(
    <><TeacherGradePage assignment={devoir} submission={queue[0].submission} gradableQueue={queue} onRetour={onRetour} /><Toaster /></>,
    enseignant,
  );
  return onRetour;
};

const titre = () => screen.getByRole("heading", { level: 1 });

describe("File de correction", () => {
  it("trouve la prochaine copie à évaluer et vérifie la note", () => {
    const queue = file();
    expect(nextToGrade(queue, 1).studentName).toBe("Léa Ngono"); // saute la copie déjà notée
    expect(nextToGrade(queue, 3).studentName).toBe("Amina Tchoua"); // repart du début
    expect(nextToGrade([copie(1, "A", "GRADED")], 1)).toBeNull();
    expect(parseGrade("12,5", 20)).toEqual({ value: 12.5 });
    expect(parseGrade("25", 20).error).toMatch(/entre 0 et 20/);
    expect(reusableComments(queue)).toEqual(["Bonne démarche."]);
  });
});

describe("Correction en série", () => {
  it("enregistre et passe à la copie suivante à évaluer, jusqu'à la dernière", async () => {
    const requetes = mockApi(noter());
    const onRetour = ouvrir();
    expect(titre()).toHaveTextContent("Amina Tchoua");
    expect(screen.getByText("1 / 3 copies évaluées")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "14,5" } });
    fireEvent.click(screen.getByRole("button", { name: "Réutiliser : Bonne démarche." }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer et passer à la suivante" }));

    await waitFor(() => expect(titre()).toHaveTextContent("Léa Ngono"));
    expect(requetes.find((r) => r.cle === "PUT /submissions/1/grade").body).toEqual({ grade: 14.5, feedback: "Bonne démarche." });
    expect(screen.getByText("2 / 3 copies évaluées")).toBeInTheDocument();
    expect(screen.getByLabelText("Note")).toHaveValue("");

    // Dernière copie : Ctrl+Entrée enregistre, puis la correction est terminée
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "11" } });
    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    expect(await screen.findByText("Toutes les copies sont évaluées")).toBeInTheDocument();
    expect(screen.getByText("3 / 3 copies évaluées")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Retour au devoir" })[0]);
    expect(onRetour).toHaveBeenCalledWith(true);
  });

  it("garde une note pas encore enregistrée en changeant de copie, et la retrouve après avoir quitté", async () => {
    const requetes = mockApi({});
    const onRetour = ouvrir();

    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "9" } });
    expect(screen.getByText(/Modifications non enregistrées/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Copie suivante" }));
    expect(titre()).toHaveTextContent("Paul Mbarga");
    expect(screen.getByLabelText("Note")).toHaveValue("15");
    fireEvent.keyDown(window, { key: "ArrowLeft", altKey: true });
    expect(titre()).toHaveTextContent("Amina Tchoua");
    expect(screen.getByLabelText("Note")).toHaveValue("9");

    // Quitter sans fenêtre : la correction reste en brouillon sur cet ordinateur
    fireEvent.click(screen.getByRole("button", { name: "Retour au devoir" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onRetour).toHaveBeenCalledWith(false);
    expect(await screen.findByText("Une correction gardée en brouillon")).toBeInTheDocument();
    expect(requetes).toHaveLength(0);
    cleanup();

    ouvrir();
    expect(screen.getByLabelText("Note")).toHaveValue("9");
    expect(screen.getByText(/Modifications non enregistrées/)).toBeInTheDocument();
    localStorage.clear();
  });

  it("refuse une note hors barème sans rien envoyer", () => {
    const requetes = mockApi(noter());
    ouvrir();
    fireEvent.change(screen.getByLabelText("Note"), { target: { value: "25" } });
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer et passer à la suivante" }));
    expect(screen.getByText("La note doit être entre 0 et 20.")).toBeInTheDocument();
    expect(requetes).toHaveLength(0);
  });

  it("n'affiche pas d'aperçu pour un SVG (il n'est jamais exécuté)", async () => {
    URL.createObjectURL = vi.fn(() => "blob:svg");
    URL.revokeObjectURL = vi.fn();
    mockApi({
      "POST /files/8/download": { file: { id: 8 } },
      "GET /files/8/serve": { ok: true },
    });
    const queue = [copie(1, "Amina Tchoua", "SUBMITTED", {
      submittedFiles: [{ id: 8, filename: "schema.svg", mimeType: "image/svg+xml" }],
    })];
    ouvrir(vi.fn(), queue);
    fireEvent.click(screen.getByRole("button", { name: /schema\.svg/ }));
    expect(await screen.findByText("Pas d'aperçu pour ce type de fichier.")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "schema.svg" })).not.toBeInTheDocument();
  });
});
