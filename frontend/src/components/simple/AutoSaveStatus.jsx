import { useTranslation } from "react-i18next";
import { AlertCircle, Check, CloudUpload } from "lucide-react";

/** « Enregistrement… », « Enregistré à 14:32 » : remplace le bouton Enregistrer */
export default function AutoSaveStatus({ status, savedAt, onRetry, idleText, className = "" }) {
  const { t, i18n } = useTranslation();
  const time = savedAt ? savedAt.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" }) : null;

  let content = idleText ? <span>{idleText}</span> : null;
  if (status === "pending" || status === "saving") {
    content = <><CloudUpload className="h-3.5 w-3.5 animate-pulse" aria-hidden />{t("autosave.saving")}</>;
  } else if (status === "saved") {
    content = <><Check className="h-3.5 w-3.5 text-success" aria-hidden />{time ? t("autosave.savedAt", { time }) : t("autosave.saved")}</>;
  } else if (status === "error") {
    content = (
      <>
        <AlertCircle className="h-3.5 w-3.5 text-destructive" aria-hidden />
        <span className="text-destructive">{t("autosave.error")}</span>
        {onRetry && (
          <button type="button" onClick={onRetry} className="font-medium text-foreground underline underline-offset-2">
            {t("common.retry")}
          </button>
        )}
      </>
    );
  }

  return (
    <p role="status" aria-live="polite" className={`inline-flex min-h-5 items-center gap-1.5 text-xs text-muted-foreground ${className}`}>
      {content}
    </p>
  );
}
