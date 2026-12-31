// Fonctions pures des forums (testées dans tests/utils/forum.test.js)

/** Retrait maximal à l'écran : au-delà, les réponses s'alignent (lisible sur mobile) */
export const MAX_DEPTH = 3;

/**
 * Messages à plat (parentId) → liste ordonnée pour l'affichage en fil :
 * chaque message suivi de ses réponses, avec sa profondeur (0 = premier message).
 * Un message dont le parent est absent (discussion tronquée) remonte au premier niveau.
 */
export function buildThread(posts) {
  const ids = new Set(posts.map((p) => p.id));
  const children = new Map();
  const roots = [];
  for (const post of posts) {
    if (post.parentId && ids.has(post.parentId)) {
      if (!children.has(post.parentId)) children.set(post.parentId, []);
      children.get(post.parentId).push(post);
    } else {
      roots.push(post);
    }
  }
  const out = [];
  const walk = (post, depth) => {
    out.push({ ...post, depth: Math.min(depth, MAX_DEPTH) });
    for (const child of children.get(post.id) ?? []) walk(child, depth + 1);
  };
  roots.forEach((r) => walk(r, 0));
  return out;
}

/** Message arrivé depuis la dernière ouverture (jamais les siens ni ceux en attente) */
export const isNewPost = (post, lastReadAt) =>
  !post.mine && !post.pending && (lastReadAt == null || post.createdAt > lastReadAt);

/**
 * Date d'un message : « à l'instant », « il y a 5 min », « il y a 3 h »,
 * puis la date (avec l'heure si elle date de moins d'une semaine).
 */
export function formatPostDate(seconds, locale = "fr", now = Date.now()) {
  if (!seconds) return "";
  const date = new Date(seconds * 1000);
  const diff = Math.round((now - date.getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (diff < 60) return rtf.format(0, "second");
  if (diff < 3600) return rtf.format(-Math.floor(diff / 60), "minute");
  if (diff < 86400) return rtf.format(-Math.floor(diff / 3600), "hour");
  const sameYear = date.getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
    ...(diff < 7 * 86400 ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

/** Texte brut d'un message HTML (aperçu, lecteur d'écran) */
export function htmlToText(html) {
  if (!html) return "";
  const doc = new DOMParser().parseFromString(html, "text/html");
  return (doc.body.textContent ?? "").replace(/\s+/g, " ").trim();
}
