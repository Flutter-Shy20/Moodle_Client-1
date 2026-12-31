import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Clock, MessageCircle, MessagesSquare, Pin, Plus } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorState from "@/components/feedback/ErrorState";
import NewDiscussionDialog from "@/components/forums/NewDiscussionDialog";
import { getForumDiscussions } from "@/services/forums.service";
import { SYNC_DONE_EVENT } from "@/config/events";
import { PATHS } from "@/router/paths";
import { formatPostDate, htmlToText } from "@/utils/forum";

/** Un forum : ses discussions, épinglées d'abord puis la plus récemment active */
export default function Forum() {
  const { forumId } = useParams();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getForumDiscussions(forumId)
      .then((res) => { if (!cancelled) { setData(res); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [forumId, reloadKey]);

  useEffect(() => {
    const reload = () => setReloadKey((k) => k + 1);
    window.addEventListener(SYNC_DONE_EVENT, reload);
    return () => window.removeEventListener(SYNC_DONE_EVENT, reload);
  }, []);

  const forum = data?.forum;
  const intro = useMemo(() => htmlToText(forum?.intro), [forum?.intro]);

  const onCreated = (discussion) => {
    setCreating(false);
    toast.success(t("forums.createdLater"));
    navigate(PATHS.app.forumDiscussion(discussion.id));
  };

  const back = forum
    ? { label: forum.course?.title ?? t("forums.backToCourse"), onClick: () => navigate(PATHS.app.courseDetail(forum.course.id)) }
    : { label: t("common.back"), onClick: () => navigate(-1) };

  return (
    <div className="min-h-full pb-12">
      <PageHeader
        variant="banner"
        overlap={false}
        back={back}
        title={forum?.name ?? t("forums.title")}
        subtitle={intro || (forum ? t(`forums.types.${forum.type}`, { defaultValue: t("forums.types.general") }) : undefined)}
        actions={forum?.canCreateDiscussions && (
          <Button onClick={() => setCreating(true)} className="h-11 rounded-full bg-white/25 px-5 text-inherit hover:bg-white/35 border-0 shadow-none">
            <Plus className="h-4 w-4" aria-hidden="true" /> {t("forums.newDiscussion")}
          </Button>
        )}
      />

      <main className="mx-auto mt-6 max-w-5xl px-4 sm:px-6 lg:px-8">
        {error ? (
          <ErrorState error={error} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : !data ? (
          <div className="space-y-3" aria-busy="true">
            {[0, 1, 2].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
        ) : data.discussions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
            <MessagesSquare className="mx-auto mb-3 h-9 w-9 text-muted-foreground/60" aria-hidden="true" />
            <p className="text-sm text-muted-foreground">
              {forum.canCreateDiscussions ? t("forums.noDiscussionCanCreate") : t("forums.noDiscussion")}
            </p>
            {forum.canCreateDiscussions && (
              <Button className="mt-5" onClick={() => setCreating(true)}>
                <Plus className="h-4 w-4" aria-hidden="true" /> {t("forums.newDiscussion")}
              </Button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            {data.discussions.map((d) => (
              <li key={d.id}>
                <Link
                  to={PATHS.app.forumDiscussion(d.id)}
                  className="group flex gap-3 px-4 py-4 transition-colors hover:bg-muted/50 focus-visible:bg-muted/60 focus-visible:outline-none sm:gap-4 sm:px-5"
                >
                  {/* Pastille : non lue (orange plein), sinon discrète */}
                  <span className="mt-1.5 flex w-2.5 shrink-0 justify-center" aria-hidden="true">
                    {d.unread > 0 && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start gap-2">
                      {d.pinned && <Pin className="mt-1 h-3.5 w-3.5 shrink-0 text-primary-text" aria-label={t("forums.pinned")} />}
                      <span className={`break-words text-[15px] text-foreground group-hover:text-primary-text ${d.unread > 0 ? "font-bold" : "font-semibold"}`}>
                        {d.name}
                      </span>
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      {d.authorName && <span>{t("forums.startedBy", { name: d.authorName })}</span>}
                      <span>{t("forums.lastPost", { when: formatPostDate(d.lastPostAt, i18n.language) })}</span>
                      {d.unread > 0 && (
                        <span className="font-semibold text-primary-text">{t("forums.newCount", { count: d.unread })}</span>
                      )}
                      {d.pending && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 font-semibold text-warning">
                          <Clock className="h-3 w-3" aria-hidden="true" /> {t("forums.pending")}
                        </span>
                      )}
                    </span>
                    {d.error && (
                      <span className="mt-1.5 flex items-start gap-1.5 text-xs text-destructive">
                        <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {t("forums.notSent", { error: d.error })}
                      </span>
                    )}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 self-center text-sm tabular-nums text-muted-foreground" aria-label={t("forums.replies", { count: d.replies })}>
                    <MessageCircle className="h-4 w-4" aria-hidden="true" /> {d.replies}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>

      {forum && (
        <NewDiscussionDialog forumId={forum.id} open={creating} onOpenChange={setCreating} onCreated={onCreated} />
      )}
    </div>
  );
}
