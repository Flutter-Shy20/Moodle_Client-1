import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check, Loader2, Lock, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { deleteNote, saveModuleNote, NOTE_MAX_LENGTH } from "@/services/notes.service";
import { notifyError } from "@/utils/errors";
import { undoable, UNDO_DELAY_MS } from "@/utils/undo";

const SAVE_DELAY_MS = 800;

/**
 * Fenêtre d'une note personnelle. Enregistrement automatique pendant la frappe
 * (et à la fermeture) : pas de bouton « Enregistrer » à ne pas oublier.
 *
 * `target` : { moduleId, title, subtitle, note } — `note` est la note existante (ou null).
 * `onChange(note | null)` : prévient la page après chaque enregistrement ou suppression.
 */
export default function NoteEditor({ target, onOpenChange, onChange }) {
  const open = Boolean(target);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Contenu remonté à chaque note ouverte : le texte repart de la bonne note */}
      {target && (
        <NoteEditorBody
          key={target.moduleId ?? `orphan-${target.note?.id}`} // pas l'id de la note : il apparaît au 1er enregistrement
          target={target}
          onClose={() => onOpenChange(false)}
          onChange={onChange}
        />
      )}
    </Dialog>
  );
}

function NoteEditorBody({ target, onClose, onChange }) {
  const { t } = useTranslation();
  const [text, setText] = useState(target.note?.content ?? "");
  const [status, setStatus] = useState(target.note ? "saved" : "idle"); // idle | dirty | saving | saved | error
  const [noteId, setNoteId] = useState(target.note?.id ?? null);
  const savedText = useRef(target.note?.content ?? "");
  const timer = useRef(null);
  const editable = Boolean(target.moduleId); // ressource retirée de Moodle : lecture seule

  const save = useCallback(async (value) => {
    clearTimeout(timer.current);
    if (!editable || value === savedText.current) return true;
    setStatus("saving");
    try {
      const note = await saveModuleNote(target.moduleId, value);
      savedText.current = value;
      setNoteId(note?.id ?? null);
      setStatus(note ? "saved" : "idle");
      onChange?.(note);
      return true;
    } catch (err) {
      setStatus("error");
      notifyError(err, t("notes.saveError"));
      return false;
    }
  }, [editable, target.moduleId, onChange, t]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const onType = (value) => {
    setText(value);
    setStatus("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => save(value), SAVE_DELAY_MS);
  };

  // Fermer = enregistrer d'abord ce qui reste ; en cas d'échec, on garde la fenêtre ouverte
  const close = async () => {
    if (await save(text)) onClose();
  };

  // Supprimer sans « Êtes-vous sûr ? » : « Annuler » dans le message remet la note
  const remove = async () => {
    clearTimeout(timer.current);
    const previous = text;
    if (!editable) {
      // Note d'une ressource retirée : on ne pourrait pas la recréer, la suppression attend donc le délai
      onClose();
      undoable({
        message: t("notes.deleted"),
        commit: async () => { await deleteNote(noteId); onChange?.(null); },
        onError: (err) => notifyError(err, t("notes.deleteError")),
      });
      return;
    }
    try {
      await saveModuleNote(target.moduleId, "");
      onChange?.(null);
      onClose();
      toast(t("notes.deleted"), {
        duration: UNDO_DELAY_MS,
        action: {
          label: t("undo.action"),
          onClick: async () => {
            try {
              onChange?.(await saveModuleNote(target.moduleId, previous));
              toast.success(t("undo.undone"));
            } catch (err) {
              notifyError(err, t("notes.saveError"));
            }
          },
        },
      });
    } catch (err) {
      notifyError(err, t("notes.deleteError"));
    }
  };

  const near = text.length > NOTE_MAX_LENGTH * 0.9;

  return (
    <DialogContent
      // Pas de croix : fermer passe par « Terminé », Échap ou un clic à côté, qui enregistrent d'abord
      showCloseButton={false}
      className="sm:max-w-xl"
      onEscapeKeyDown={(e) => { e.preventDefault(); close(); }}
      onPointerDownOutside={(e) => { e.preventDefault(); close(); }}
      onInteractOutside={(e) => e.preventDefault()}
    >
      <DialogHeader>
        <DialogTitle className="pr-6">{target.title}</DialogTitle>
        <DialogDescription className="flex items-center gap-1.5">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {target.subtitle ? `${target.subtitle} · ` : ""}{t("notes.private")}
        </DialogDescription>
      </DialogHeader>

      {!editable && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">{t("notes.orphanHint")}</p>
      )}

      <textarea
        value={text}
        onChange={(e) => onType(e.target.value)}
        readOnly={!editable}
        autoFocus={editable}
        maxLength={NOTE_MAX_LENGTH}
        placeholder={t("notes.placeholder")}
        aria-label={t("notes.fieldLabel", { name: target.title })}
        className="min-h-56 w-full resize-y rounded-xl border border-input bg-background px-3.5 py-3 text-[15px] leading-relaxed outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      />

      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground" aria-live="polite">
        <span className="inline-flex items-center gap-1.5">
          {status === "saving" && <><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />{t("notes.saving")}</>}
          {status === "saved" && <><Check className="h-3.5 w-3.5 text-success" aria-hidden />{t("notes.saved")}</>}
          {status === "dirty" && t("notes.typing")}
          {status === "error" && <span className="text-destructive">{t("notes.saveError")}</span>}
          {status === "idle" && editable && t("notes.autosave")}
        </span>
        {near && <span className="tabular-nums">{text.length} / {NOTE_MAX_LENGTH}</span>}
      </div>

      <DialogFooter className="sm:justify-between">
        {(noteId || text.trim()) ? (
          <Button variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive gap-1.5" onClick={remove}>
            <Trash2 className="h-4 w-4" aria-hidden />
            {t("notes.delete")}
          </Button>
        ) : <span />}
        <Button onClick={close} disabled={status === "saving"}>{t("notes.done")}</Button>
      </DialogFooter>
    </DialogContent>
  );
}
