// Brouillons gardés sur cet ordinateur (localStorage), par profil : un texte en cours
// (réponse de forum, correction, devoir) survit à un changement de page, à un
// rechargement ou à la fermeture de l'application.
import { getLocalUser } from "@/utils/api.utils";

const PREFIX = "draft:v1:";
const MAX_AGE_MS = 30 * 24 * 3600 * 1000; // un brouillon oublié depuis 30 jours est retiré

function profileKey() {
  try {
    const u = getLocalUser();
    return String(u?.id ?? u?.email ?? u?.username ?? "anon");
  } catch {
    return "anon";
  }
}

const keyOf = (scope) => `${PREFIX}${profileKey()}:${scope}`;

/** Lit un brouillon (null s'il n'y en a pas) */
export function loadDraft(scope) {
  try {
    const raw = localStorage.getItem(keyOf(scope));
    if (!raw) return null;
    const { value, at } = JSON.parse(raw);
    if (Date.now() - at > MAX_AGE_MS) {
      localStorage.removeItem(keyOf(scope));
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

/** Enregistre un brouillon ; une valeur vide le retire */
export function saveDraft(scope, value) {
  try {
    const empty = value == null || (typeof value === "string" && !value.trim())
      || (typeof value === "object" && Object.values(value).every((v) => v == null || String(v).trim() === ""));
    if (empty) localStorage.removeItem(keyOf(scope));
    else localStorage.setItem(keyOf(scope), JSON.stringify({ value, at: Date.now() }));
  } catch {
    // Stockage plein ou indisponible : le brouillon reste seulement à l'écran
  }
}

export function clearDraft(scope) {
  try { localStorage.removeItem(keyOf(scope)); } catch { /* rien */ }
}

/** Retire tous les brouillons dont le nom commence par ce préfixe (ex. « grade:12: ») */
export function clearDrafts(scopePrefix) {
  try {
    const start = keyOf(scopePrefix);
    Object.keys(localStorage).filter((k) => k.startsWith(start)).forEach((k) => localStorage.removeItem(k));
  } catch { /* rien */ }
}
