import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Enregistre tout seul, sans bouton : `save(value)` est appelé quand l'utilisateur
 * s'arrête de taper (délai), en quittant la page et sur demande (flush).
 *
 * @param {*} value
 * @param {(value) => Promise} save
 * @param {object} [o]
 * @param {number} [o.delay=1200]
 * @param {boolean} [o.enabled=true]
 * @param {(value) => boolean} [o.isEqual]  valeur déjà enregistrée ?
 * @returns {{ status: "idle"|"pending"|"saving"|"saved"|"error", savedAt: Date|null, flush: () => Promise<boolean> }}
 */
export function useAutoSave(value, save, { delay = 1200, enabled = true, initial } = {}) {
  const [status, setStatus] = useState("idle");
  const [savedAt, setSavedAt] = useState(null);
  const saved = useRef(initial === undefined ? value : initial);
  const latest = useRef(value);
  const saveRef = useRef(save);
  const timer = useRef(null);
  const inFlight = useRef(null);
  saveRef.current = save;
  latest.current = value;

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    timer.current = null;
    if (inFlight.current) await inFlight.current;
    const v = latest.current;
    if (same(v, saved.current)) return true;
    setStatus("saving");
    const run = (async () => {
      try {
        await saveRef.current(v);
        saved.current = v;
        setSavedAt(new Date());
        setStatus(same(latest.current, v) ? "saved" : "pending");
        return true;
      } catch {
        setStatus("error");
        return false;
      } finally {
        inFlight.current = null;
      }
    })();
    inFlight.current = run;
    return run;
  }, []);

  useEffect(() => {
    if (!enabled || same(value, saved.current)) return undefined;
    setStatus((s) => (s === "saving" ? s : "pending"));
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, delay);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(value), enabled, delay, flush]);

  // En quittant : on n'attend pas le délai
  useEffect(() => {
    if (!enabled) return undefined;
    const onHide = () => { flush(); };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      if (!same(latest.current, saved.current)) flush();
    };
  }, [enabled, flush]);

  /** Valeur enregistrée ailleurs (rechargement depuis le serveur) : rien à enregistrer */
  const markSaved = useCallback((v) => { saved.current = v; setStatus("idle"); }, []);

  return { status, savedAt, flush, markSaved };
}
