// « Annuler » au lieu de « Êtes-vous sûr ? » : l'action est montrée comme faite tout de
// suite, mais elle n'est vraiment exécutée (commit) qu'après quelques secondes. Pendant ce
// temps, un message propose « Annuler ».
//
// Si la page se ferme avant la fin du délai, les actions en attente sont exécutées
// (pagehide) : rien de ce que l'utilisateur a demandé n'est perdu.
import { toast } from "sonner";
import i18n from "@/i18n";

export const UNDO_DELAY_MS = 6000;

const pending = new Map();
let seq = 0;

/**
 * @param {object} o
 * @param {string} o.message        texte du message (« Réponse envoyée »)
 * @param {string} [o.description]
 * @param {() => Promise|void} o.commit   exécute vraiment l'action
 * @param {() => void} [o.onUndo]   remet l'écran comme avant
 * @param {(err) => void} [o.onError]     si commit échoue
 * @param {number} [o.delay]
 * @returns {{ id: string, flush: () => Promise<void>, undo: () => void }}
 */
export function undoable({ message, description, commit, onUndo, onError, delay = UNDO_DELAY_MS, undoLabel }) {
  const id = `undo-${++seq}`;
  let settled = false;
  let timer = null;

  const flush = async () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    pending.delete(id);
    try {
      await commit();
    } catch (err) {
      onError?.(err);
    }
  };

  const undo = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    pending.delete(id);
    toast.dismiss(id);
    onUndo?.();
  };

  timer = setTimeout(flush, delay);
  pending.set(id, flush);
  toast(message, {
    id,
    description,
    duration: delay,
    action: { label: undoLabel ?? i18n.t("undo.action"), onClick: undo },
  });
  return { id, flush, undo };
}

/** Exécute tout de suite les actions encore annulables (fermeture de la page, tests) */
export function flushUndoables() {
  return Promise.all([...pending.values()].map((run) => run()));
}

/** Nombre d'actions en attente (tests) */
export const pendingUndoables = () => pending.size;

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => { flushUndoables(); });
}
