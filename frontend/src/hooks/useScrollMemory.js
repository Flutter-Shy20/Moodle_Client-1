import { useEffect, useLayoutEffect } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const KEY = "scroll:v1";
const MAX_ENTRIES = 50;

const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
const write = (map) => {
  const keys = Object.keys(map);
  if (keys.length > MAX_ENTRIES) keys.slice(0, keys.length - MAX_ENTRIES).forEach((k) => delete map[k]);
  try { sessionStorage.setItem(KEY, JSON.stringify(map)); } catch { /* rien */ }
};
const scrollTo = (y) => { try { window.scrollTo({ top: y, behavior: "instant" }); } catch { /* jsdom */ } };

/**
 * Reprise au bon endroit : « Précédent » ramène à la position de défilement quittée
 * (la liste des cours, un long devoir…). Une nouvelle page s'ouvre en haut.
 */
export function useScrollMemory() {
  const location = useLocation();
  const type = useNavigationType();

  useEffect(() => {
    if ("scrollRestoration" in window.history) window.history.scrollRestoration = "manual";
  }, []);

  // Mémorise la position de la page affichée pendant le défilement
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const map = read();
        map[location.key] = window.scrollY;
        write(map);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", onScroll); };
  }, [location.key]);

  useLayoutEffect(() => {
    if (type === "PUSH") { scrollTo(0); return undefined; }
    if (type !== "POP") return undefined; // REPLACE (onglet, filtre) : on ne bouge pas
    const y = read()[location.key];
    if (!y) return undefined;
    // Le contenu arrive parfois après (données locales) : on réessaie tant que la page est trop courte
    let tries = 0;
    let frame = 0;
    const attempt = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      scrollTo(Math.min(y, Math.max(max, 0)));
      if (max < y && ++tries < 40) frame = requestAnimationFrame(attempt);
    };
    attempt();
    return () => cancelAnimationFrame(frame);
  }, [location.key, type]);
}
