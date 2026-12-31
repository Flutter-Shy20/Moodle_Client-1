import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { undoable } from "@/utils/undo";
import { HardDrive, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getStorageUsage, freeCourseSpace } from "@/services/files.service";
import { forgetDownloadedFiles } from "@/utils/downloads";
import { notifyError } from "@/utils/errors";
import { formatStorage } from "@/utils/file.utils";
import ErrorState from "@/components/feedback/ErrorState";
import { useAuth } from "@/context/AuthContext";

// Couleurs des cours dans la barre (même ordre que la liste)
const SEGMENT_COLORS = ["bg-primary", "bg-info", "bg-success", "bg-warning", "bg-chart-5", "bg-muted-foreground/50"];

/**
 * Place prise par les fichiers téléchargés, par cours, avec « Libérer ».
 * Les fichiers rendus dans un devoir et ceux pas encore envoyés à Moodle sont protégés.
 * `onFreed(removedIds)` : prévient la page (ex. la médiathèque recharge sa liste).
 */
export default function StoragePanel({ onFreed, refreshKey = 0 }) {
  const { t, i18n } = useTranslation();
  const { isOnline } = useAuth();
  const fmt = (b) => formatStorage(b, i18n.language);

  const [usage, setUsage] = useState(null);
  const [error, setError] = useState(null);
  // Cours en cours de libération (encore annulable) : affichés comme déjà libérés
  const [freeing, setFreeing] = useState(() => new Set());

  const load = useCallback(async () => {
    try {
      setUsage(await getStorageUsage());
      setError(null);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => { load(); }, [load, refreshKey]);

  // « Libérer » sans fenêtre de confirmation : l'espace est libéré après quelques secondes,
  // « Annuler » garde les fichiers. Rien n'est perdu : ils restent retéléchargeables.
  const free = (course) => {
    const id = course.courseId;
    const release = () => setFreeing((set) => { const next = new Set(set); next.delete(id); return next; });
    setFreeing((set) => new Set(set).add(id));
    undoable({
      message: t("storage.freeing", { course: nameOf(course), size: fmt(course.removableBytes) }),
      description: !isOnline
        ? t("storage.offlineWarning")
        : t("storage.confirmDesc", { count: course.removableFiles, size: fmt(course.removableBytes) }),
      commit: async () => {
        try {
          const res = await freeCourseSpace(id);
          forgetDownloadedFiles(res.removedIds ?? []);
          toast.success(t("storage.freed", { size: fmt(res.freedBytes) }), {
            description: res.kept ? t("storage.keptHint", { count: res.kept }) : t("storage.redownloadHint"),
          });
          onFreed?.(res.removedIds ?? []);
          await load();
        } finally {
          release();
        }
      },
      onUndo: release,
      onError: (err) => notifyError(err, t("storage.freeError")),
    });
  };

  if (error && !usage) {
    return <ErrorState error={error} title={t("storage.loadError")} onRetry={load} />;
  }

  if (!usage) {
    return (
      <div className="space-y-3" aria-busy="true">
        <span className="sr-only">{t("pageLoader.text")}</span>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-2.5 w-full rounded-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </div>
    );
  }

  const nameOf = (c) => c.title || t("storage.otherFiles");
  const total = usage.totalBytes;

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="text-2xl font-bold tabular-nums text-foreground">
          {fmt(total)} <span className="text-sm font-medium text-muted-foreground">{t("storage.used")}</span>
        </p>
        <p className="text-sm text-muted-foreground">
          {t("storage.filesCount", { count: usage.totalFiles })}
          {usage.removableBytes < total && total > 0 && (
            <> · {t("storage.protectedSize", { size: fmt(total - usage.removableBytes) })}</>
          )}
        </p>
      </div>

      {/* Barre : une couleur par cours, largeur proportionnelle à sa place */}
      <div
        className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={t("storage.barLabel", { size: fmt(total) })}
      >
        {total > 0 && usage.courses.map((c, i) => (
          <div
            key={c.courseId ?? "other"}
            className={`${SEGMENT_COLORS[Math.min(i, SEGMENT_COLORS.length - 1)]} h-full transition-[width] duration-500 first:rounded-l-full last:rounded-r-full`}
            style={{ width: `${Math.max(1, (c.bytes / total) * 100)}%` }}
            title={`${nameOf(c)} : ${fmt(c.bytes)}`}
          />
        ))}
      </div>

      {usage.courses.length === 0 ? (
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-dashed border-border px-4 py-5 text-sm text-muted-foreground">
          <HardDrive className="h-5 w-5 shrink-0" aria-hidden />
          {t("storage.empty")}
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border/70">
          {usage.courses.map((c, i) => {
            const protectedOnly = c.removableFiles === 0;
            return (
              <li key={c.courseId ?? "other"} className="flex items-center gap-3 py-3">
                <span
                  className={`h-2.5 w-2.5 shrink-0 rounded-full ${SEGMENT_COLORS[Math.min(i, SEGMENT_COLORS.length - 1)]}`}
                  aria-hidden
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">{nameOf(c)}</p>
                  <p className="text-xs text-muted-foreground">
                    {t("storage.filesCount", { count: c.files })}
                    {c.removableFiles < c.files && (
                      <> · <Lock className="inline h-3 w-3 -mt-0.5" aria-hidden /> {t("storage.protectedCount", { count: c.files - c.removableFiles })}</>
                    )}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">{fmt(c.bytes)}</span>
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  disabled={protectedOnly || c.courseId === null || freeing.has(c.courseId)}
                  title={protectedOnly ? t("storage.protectedOnly") : undefined}
                  onClick={() => free(c)}
                >
                  {t("storage.free")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}

    </div>
  );
}
