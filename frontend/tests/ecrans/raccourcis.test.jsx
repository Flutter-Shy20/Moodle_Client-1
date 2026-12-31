import { useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";
import ShortcutsDialog from "@/components/shortcuts/ShortcutsDialog";
import Hint from "@/components/simple/Hint";
import { useAutoSave } from "@/hooks/useAutoSave";
import AutoSaveStatus from "@/components/simple/AutoSaveStatus";

function Banc({ onSearch, onSync, onTheme }) {
  const [help, setHelp] = useState(false);
  useGlobalShortcuts({ onSearch, onSync, onTheme, onHelp: () => setHelp(true) });
  return (
    <>
      <output data-testid="adresse">{useLocation().pathname}</output>
      <input aria-label="Champ" />
      <ShortcutsDialog open={help} onOpenChange={setHelp} />
    </>
  );
}

const monter = (actions = {}) =>
  render(
    <MemoryRouter initialEntries={["/app"]}>
      <Routes><Route path="*" element={<Banc {...actions} />} /></Routes>
    </MemoryRouter>,
  );

describe("Raccourcis clavier globaux", () => {
  it("Ctrl+K, Alt+Maj+S et Alt+Maj+L appellent leur action", () => {
    const onSearch = vi.fn(); const onSync = vi.fn(); const onTheme = vi.fn();
    monter({ onSearch, onSync, onTheme });
    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    fireEvent.keyDown(window, { key: "S", code: "KeyS", altKey: true, shiftKey: true });
    fireEvent.keyDown(window, { key: "L", code: "KeyL", altKey: true, shiftKey: true });
    expect(onSearch).toHaveBeenCalledTimes(1);
    expect(onSync).toHaveBeenCalledTimes(1);
    expect(onTheme).toHaveBeenCalledTimes(1);
  });

  it("« G puis C » ouvre les cours, mais pas pendant la saisie", () => {
    monter();
    const champ = screen.getByLabelText("Champ");
    fireEvent.keyDown(champ, { key: "g" });
    fireEvent.keyDown(champ, { key: "c" });
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app");
    fireEvent.keyDown(window, { key: "g" });
    fireEvent.keyDown(window, { key: "c" });
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/course");
    fireEvent.keyDown(window, { key: "g" });
    fireEvent.keyDown(window, { key: "d" });
    expect(screen.getByTestId("adresse")).toHaveTextContent("/app/assignment");
  });

  it("« ? » ouvre la liste des raccourcis, par groupe", async () => {
    monter();
    fireEvent.keyDown(window, { key: "?", shiftKey: true });
    const dialog = await screen.findByRole("dialog", { name: "Raccourcis clavier" });
    expect(dialog).toHaveTextContent("Rechercher");
    expect(dialog).toHaveTextContent("Aller aux cours");
    expect(dialog).toHaveTextContent("Copie suivante");
  });
});

describe("Infobulle avec raccourci", () => {
  it("affiche le nom de l'action et ses touches", async () => {
    render(<Hint label="Rechercher" shortcut="search"><button type="button">Loupe</button></Hint>);
    fireEvent.focus(screen.getByRole("button", { name: "Loupe" }));
    const bulle = await screen.findByRole("tooltip");
    expect(bulle).toHaveTextContent("Rechercher");
    expect(bulle).toHaveTextContent("Ctrl");
    expect(bulle).toHaveTextContent("K");
  });
});

describe("Enregistrement automatique", () => {
  function Champ({ save }) {
    const [v, setV] = useState("");
    const auto = useAutoSave(v, save, { delay: 500 });
    return (
      <>
        <textarea aria-label="Texte" value={v} onChange={(e) => setV(e.target.value)} />
        <AutoSaveStatus status={auto.status} savedAt={auto.savedAt} />
      </>
    );
  }

  it("enregistre quand on s'arrête de taper, et l'indique", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue();
    render(<Champ save={save} />);
    fireEvent.change(screen.getByLabelText("Texte"), { target: { value: "Bon" } });
    fireEvent.change(screen.getByLabelText("Texte"), { target: { value: "Bonjour" } });
    expect(screen.getByRole("status")).toHaveTextContent("Enregistrement…");
    await act(() => vi.advanceTimersByTimeAsync(600));
    vi.useRealTimers();
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/Enregistré à/));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("Bonjour");
  });
});
