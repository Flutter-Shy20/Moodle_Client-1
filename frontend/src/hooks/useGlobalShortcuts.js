import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { SHORTCUTS, isTyping, matchShortcut } from "@/utils/shortcuts";

const SEQUENCE_TIMEOUT_MS = 1200;

// Raccourcis « G puis … » : destination de chaque seconde touche
const GO_TO = Object.fromEntries(
  Object.entries({
    goDashboard: PATHS.app.dashboard,
    goCourses: PATHS.app.course,
    goAssignments: PATHS.app.assignment,
    goMedia: PATHS.app.mediatheque,
  }).map(([id, path]) => [SHORTCUTS[id].keys[1].toLowerCase(), path]),
);

/**
 * Raccourcis valables sur toutes les pages de l'application.
 * Les raccourcis à une touche (« ? », « G puis C ») sont ignorés pendant la saisie,
 * et quand une fenêtre (dialogue) est ouverte.
 *
 * @param {{ onSearch, onSync, onTheme, onHelp }} actions
 */
export function useGlobalShortcuts(actions) {
  const navigate = useNavigate();
  const ref = useRef(actions);
  useEffect(() => { ref.current = actions; });

  useEffect(() => {
    let pendingG = 0;
    const onKey = (e) => {
      if (e.defaultPrevented || e.repeat) return;
      const a = ref.current;
      if (matchShortcut(e, "search")) { e.preventDefault(); a.onSearch?.(); return; }
      if (matchShortcut(e, "sync")) { e.preventDefault(); a.onSync?.(); return; }
      if (matchShortcut(e, "theme")) { e.preventDefault(); a.onTheme?.(); return; }

      // Touches seules : pas pendant la saisie ni dans une fenêtre ouverte
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("[role='dialog'][data-state='open'], [role='alertdialog'][data-state='open']")) return;

      if (matchShortcut(e, "help")) { e.preventDefault(); a.onHelp?.(); return; }
      const key = e.key?.toLowerCase();
      if (pendingG && Date.now() - pendingG < SEQUENCE_TIMEOUT_MS && GO_TO[key]) {
        e.preventDefault();
        pendingG = 0;
        navigate(GO_TO[key]);
        return;
      }
      pendingG = key === "g" && !e.shiftKey ? Date.now() : 0;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [navigate]);
}
