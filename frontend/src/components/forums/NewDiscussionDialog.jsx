import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createDiscussion, FORUM_MESSAGE_MAX, FORUM_SUBJECT_MAX } from "@/services/forums.service";
import { notifyError } from "@/utils/errors";
import { useDraft } from "@/hooks/useDraft";

/** Nouvelle discussion : gardée sur cet ordinateur, envoyée à Moodle à la prochaine synchro */
export default function NewDiscussionDialog({ forumId, open, onOpenChange, onCreated }) {
  const { t } = useTranslation();
  // Brouillon : fermer la fenêtre (ou l'application) ne perd pas le texte
  const [subject, setSubject, subjectDraft] = useDraft(`forum:new:${forumId}:subject`, "");
  const [message, setMessage, messageDraft] = useDraft(`forum:new:${forumId}:message`, "");
  const [saving, setSaving] = useState(false);
  const canSave = subject.trim() && message.trim() && !saving;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      const discussion = await createDiscussion(forumId, { subject: subject.trim(), message: message.trim() });
      subjectDraft.clear();
      messageDraft.clear();
      onCreated(discussion);
    } catch (err) {
      notifyError(err, t("forums.newDiscussion"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t("forums.newDiscussion")}</DialogTitle>
            <DialogDescription>
              {t("forums.createHint")}
              {(subjectDraft.restored || messageDraft.restored) && (subject || message) ? ` ${t("autosave.draftRestored")}.` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="forum-subject">{t("forums.subject")}</Label>
            <Input
              id="forum-subject"
              value={subject}
              maxLength={FORUM_SUBJECT_MAX}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t("forums.subjectPlaceholder")}
              autoFocus
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="forum-message">{t("forums.message")}</Label>
            <Textarea
              id="forum-message"
              value={message}
              maxLength={FORUM_MESSAGE_MAX}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={t("forums.messagePlaceholder")}
              className="min-h-40"
              required
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={!canSave}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {t("forums.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
