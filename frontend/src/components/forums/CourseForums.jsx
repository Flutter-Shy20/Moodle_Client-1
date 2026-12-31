import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { ChevronRight, Megaphone, MessagesSquare } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorState from "@/components/feedback/ErrorState";
import { listForums } from "@/services/forums.service";
import { SYNC_DONE_EVENT } from "@/config/events";
import { PATHS } from "@/router/paths";

/** Onglet « Forums » d'un cours : un lien par forum, avec non lues et envois en attente */
export default function CourseForums({ courseId }) {
  const { t } = useTranslation();
  const [forums, setForums] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    listForums(courseId)
      .then((list) => { if (!cancelled) { setForums(list); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [courseId, reloadKey]);

  // Nouvelle synchro : nouvelles discussions possibles
  useEffect(() => {
    const reload = () => setReloadKey((k) => k + 1);
    window.addEventListener(SYNC_DONE_EVENT, reload);
    return () => window.removeEventListener(SYNC_DONE_EVENT, reload);
  }, []);

  if (error) return <ErrorState error={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!forums) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
      </div>
    );
  }
  if (!forums.length) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-12 text-center text-sm text-muted-foreground">
        <MessagesSquare className="mx-auto mb-3 h-8 w-8 opacity-50" aria-hidden="true" />
        {t("forums.none")}
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {forums.map((forum) => {
        const Icon = forum.type === "news" ? Megaphone : MessagesSquare;
        return (
          <li key={forum.id}>
            <Link
              to={PATHS.app.forum(forum.id)}
              className="group flex items-center gap-4 rounded-xl border border-border bg-card p-4 shadow-sm transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${forum.type === "news" ? "bg-primary/10 text-primary-text" : "bg-info/10 text-info"}`}>
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-foreground group-hover:text-primary-text">{forum.name}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>{t(`forums.types.${forum.type}`, { defaultValue: t("forums.types.general") })}</span>
                  <span>{t("forums.discussionCount", { count: forum.discussions })}</span>
                  {forum.unread > 0 && (
                    <span className="rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
                      {t("forums.unreadCount", { count: forum.unread })}
                    </span>
                  )}
                  {forum.pending > 0 && (
                    <span className="rounded-full bg-warning/15 px-2 py-0.5 font-semibold text-warning">
                      {t("forums.pendingCount", { count: forum.pending })}
                    </span>
                  )}
                </span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
