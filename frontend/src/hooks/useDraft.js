import { useCallback, useEffect, useRef, useState } from "react";
import { clearDraft, loadDraft, saveDraft } from "@/utils/drafts";

/**
 * Comme useState, mais la valeur est gardée en brouillon (par profil) au fil de la frappe.
 * `restored` vaut true si un brouillon a été retrouvé à l'ouverture.
 *
 * @param {string|null} scope  nom du brouillon ; null = pas de brouillon
 * @param {*} initial
 */
export function useDraft(scope, initial = "") {
  const [state, setState] = useState(() => {
    const draft = scope ? loadDraft(scope) : null;
    return { value: draft ?? initial, restored: draft != null, scope };
  });
  const timer = useRef(null);
  const latest = useRef(state.value);

  // Changement de brouillon (autre copie, autre discussion) : on recharge
  if (state.scope !== scope) {
    const draft = scope ? loadDraft(scope) : null;
    const next = { value: draft ?? initial, restored: draft != null, scope };
    setState(next);
  }
  useEffect(() => { latest.current = state.value; }, [state.value]);

  const setValue = useCallback((next) => {
    setState((s) => {
      const value = typeof next === "function" ? next(s.value) : next;
      latest.current = value;
      return { ...s, value };
    });
    if (!scope) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveDraft(scope, latest.current), 300);
  }, [scope]);

  const clear = useCallback(() => {
    clearTimeout(timer.current);
    if (scope) clearDraft(scope);
    latest.current = initial;
    setState((s) => ({ ...s, value: initial, restored: false }));
  }, [scope, initial]);

  // Écrit le dernier état en quittant (changement de page, fermeture)
  useEffect(() => {
    if (!scope) return undefined;
    const write = () => { clearTimeout(timer.current); saveDraft(scope, latest.current); };
    window.addEventListener("pagehide", write);
    return () => { window.removeEventListener("pagehide", write); if (timer.current) write(); };
  }, [scope]);

  return [state.value, setValue, { clear, restored: state.restored }];
}
