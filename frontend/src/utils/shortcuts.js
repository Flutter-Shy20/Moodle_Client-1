// Raccourcis clavier de l'application : une seule liste, utilisée par les écouteurs,
// les infobulles (Hint) et la fenêtre d'aide (touche « ? »).
//
// keys : touches dans l'ordre, « Mod » = Ctrl (⌘ sur Mac). Une séquence (« G puis C »)
// est écrite avec then: true.

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || "");

/** Groupes affichés dans la fenêtre d'aide, dans cet ordre */
export const SHORTCUT_GROUPS = ["general", "navigation", "writing", "grading", "reader"];

export const SHORTCUTS = {
  search:        { group: "general",    keys: ["Mod", "K"] },
  sync:          { group: "general",    keys: ["Alt", "Shift", "S"] },
  theme:         { group: "general",    keys: ["Alt", "Shift", "L"] },
  help:          { group: "general",    keys: ["?"] },
  goDashboard:   { group: "navigation", keys: ["G", "T"], then: true },
  goCourses:     { group: "navigation", keys: ["G", "C"], then: true },
  goAssignments: { group: "navigation", keys: ["G", "D"], then: true },
  goMedia:       { group: "navigation", keys: ["G", "M"], then: true },
  back:          { group: "navigation", keys: ["Alt", "←"] },
  send:          { group: "writing",    keys: ["Mod", "Enter"] },
  close:         { group: "writing",    keys: ["Esc"] },
  saveNext:      { group: "grading",    keys: ["Mod", "Enter"] },
  prevCopy:      { group: "grading",    keys: ["Alt", "←"] },
  nextCopy:      { group: "grading",    keys: ["Alt", "→"] },
  zoomIn:        { group: "reader",     keys: ["+"] },
  zoomOut:       { group: "reader",     keys: ["−"] },
};

const LABELS = { Mod: isMac ? "⌘" : "Ctrl", Alt: isMac ? "⌥" : "Alt", Shift: isMac ? "⇧" : "Maj", Enter: "Entrée", Esc: "Échap" };

/** Touches à afficher (« Ctrl », « K »), dans l'ordre */
export function shortcutKeys(id) {
  const s = SHORTCUTS[id];
  return s ? s.keys.map((k) => LABELS[k] ?? k) : [];
}

/** Texte court : « Ctrl K », « G puis C » (pour title / aria) */
export function shortcutLabel(id, thenWord = "puis") {
  const s = SHORTCUTS[id];
  if (!s) return "";
  return shortcutKeys(id).join(s.then ? ` ${thenWord} ` : " ");
}

/** Valeur de aria-keyshortcuts (norme WAI-ARIA) */
export function ariaShortcut(id) {
  const s = SHORTCUTS[id];
  if (!s || s.then) return undefined;
  const map = { Mod: isMac ? "Meta" : "Control", "←": "ArrowLeft", "→": "ArrowRight", Esc: "Escape", "−": "-", "?": "Shift+?" };
  return s.keys.map((k) => map[k] ?? k).join("+");
}

/** L'utilisateur est-il en train d'écrire ? (les raccourcis à une touche sont alors ignorés) */
export function isTyping(target) {
  if (!target) return false;
  const tag = target.tagName;
  return target.isContentEditable || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/** La touche correspond-elle à un raccourci de combinaison (pas une séquence) ? */
export function matchShortcut(e, id) {
  const s = SHORTCUTS[id];
  if (!s || s.then) return false;
  const want = { mod: false, alt: false, shift: false };
  let key = null;
  for (const k of s.keys) {
    if (k === "Mod") want.mod = true;
    else if (k === "Alt") want.alt = true;
    else if (k === "Shift") want.shift = true;
    else key = k;
  }
  const mod = isMac ? e.metaKey : e.ctrlKey;
  if (mod !== want.mod || e.altKey !== want.alt) return false;
  // « ? » demande Maj sur la plupart des claviers : on ne vérifie pas Maj pour lui
  if (key !== "?" && e.shiftKey !== want.shift) return false;
  const pressed = e.key?.length === 1 ? e.key.toUpperCase() : e.key;
  const aliases = { "←": "ArrowLeft", "→": "ArrowRight", Esc: "Escape", "−": "-" };
  // Avec Alt (+ Maj), e.key donne souvent un autre caractère (« ß », « Í ») : on lit e.code
  if (want.alt && /^[A-Z]$/.test(key)) return e.code === `Key${key}`;
  return pressed === key || e.key === aliases[key];
}
