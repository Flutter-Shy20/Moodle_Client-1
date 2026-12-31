import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Clock, Loader2, Pin, RefreshCw, Reply, Undo2 } from "lucide-react";
import { toast } from "sonner";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ErrorState from "@/components/feedback/ErrorState";
import { cancelPendingPost, FORUM_MESSAGE_MAX, getDiscussion, replyToPost } from "@/services/forums.service";
import { SYNC_DONE_EVENT, SYNC_REQUEST_EVENT } from "@/config/events";
import { PATHS } from "@/router/paths";
import { avatarColorFrom, initialsFrom } from "@/utils/avatar";
import { buildThread, formatPostDate, isNewPost } from "@/utils/forum";
import { safeHtml } from "@/utils/safeHtml";
import { notifyError } from "@/utils/errors";

/** Zone de réponse (sous un message, ou en bas de la discussion) */
function ReplyBox({ label, onSend, onCancel, autoFocus = false }) {
  const { t } = useTranslation();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await onSend(text.trim());
      setText("");
    } catch {
      // Erreur déjà affichée : le texte reste dans le champ
    } finally {
      setSending(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-2">
      <Textarea
        aria-label={label}
        value={text}
        maxLength={FORUM_MESSAGE_MAX}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(e); }}
        placeholder={t("forums.replyPlaceholder")}
        className="min-h-24 bg-card"
        autoFocus={autoFocus}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">{t("forums.pendingHint")}</p>
        <div className="flex gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={sending}>
              {t("common.cancel")}
            </Button>
          )}
          <Button type="submit" size="sm" disabled={!text.trim() || sending}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Reply className="h-4 w-4" aria-hidden="true" />}
            {sending ? t("forums.sending") : t("forums.send")}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Post({ post, isFirst, isNew, replying, onReply, onCloseReply, onSend, onCancelSend }) {
  const { t, i18n } = useTranslation();
  const author = post.mine ? t("forums.me") : (post.authorName ?? t("forums.unknownAuthor"));
  const html = useMemo(() => safeHtml(post.message), [post.message]);

  return (
    <article
      aria-label={`${author}, ${formatPostDate(post.createdAt, i18n.language)}`}
      className={`rounded-xl border bg-card shadow-sm ${isNew ? "border-primary/40" : "border-border"} ${post.pending ? "border-dashed" : ""}`}
    >
      <header className="flex items-center gap-3 px-4 pt-4 sm:px-5">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br text-xs font-bold text-white ${avatarColorFrom(post.authorName)}`} aria-hidden="true">
          {initialsFrom(post.authorName)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-foreground">{author}</p>
          <p className="text-xs text-muted-foreground">{formatPostDate(post.createdAt, i18n.language)}</p>
        </div>
        {isNew && <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-primary-foreground">{t("forums.newBadge")}</span>}
        {post.pending && (
          <span className="inline-flex items-center gap-1 rounded-full bg-warning/15 px-2 py-0.5 text-[11px] font-semibold text-warning">
            <Clock className="h-3 w-3" aria-hidden="true" /> {t("forums.pending")}
          </span>
        )}
      </header>

      <div className={`rich-text px-4 pb-1 pt-3 text-foreground/90 sm:px-5 ${isFirst ? "text-[15px]" : "text-sm"}`} dangerouslySetInnerHTML={{ __html: html }} />

      {post.error && (
        <p className="mx-4 mt-2 flex items-start gap-1.5 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive sm:mx-5">
          <AlertTriangle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {t("forums.notSent", { error: post.error })}
        </p>
      )}

      <footer className="flex flex-wrap items-center gap-1 px-2 pb-2 pt-1 sm:px-3">
        {!replying && (
          <Button variant="ghost" size="sm" onClick={onReply} className="text-muted-foreground hover:text-foreground">
            <Reply className="h-4 w-4" aria-hidden="true" /> {t("forums.reply")}
          </Button>
        )}
        {post.pending && (
          <Button variant="ghost" size="sm" onClick={onCancelSend} className="text-muted-foreground hover:text-destructive">
            <Undo2 className="h-4 w-4" aria-hidden="true" /> {t("forums.cancelSend")}
          </Button>
        )}
      </footer>

      {replying && (
        <div className="border-t border-border bg-muted/30 px-4 py-3 sm:px-5">
          <ReplyBox label={t("forums.replyTo", { name: author })} onSend={onSend} onCancel={onCloseReply} autoFocus />
        </div>
      )}
    </article>
  );
}

/** Une discussion : fil des messages, réponses écrites hors ligne */
export default function ForumDiscussion() {
  const { discussionId } = useParams();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [replyTo, setReplyTo] = useState(null);
  const [toCancel, setToCancel] = useState(null);
  // « Nouveau » calculé à l'ouverture : il reste affiché même après le marquage comme lu
  const [lastReadAt, setLastReadAt] = useState(undefined);

  useEffect(() => {
    let cancelled = false;
    getDiscussion(discussionId)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
        setLastReadAt((prev) => (prev === undefined ? res.discussion.lastReadAt : prev));
      })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [discussionId, reloadKey]);

  useEffect(() => {
    const reload = () => setReloadKey((k) => k + 1);
    window.addEventListener(SYNC_DONE_EVENT, reload);
    return () => window.removeEventListener(SYNC_DONE_EVENT, reload);
  }, []);

  const thread = useMemo(() => (data ? buildThread(data.posts) : []), [data]);
  const firstPost = thread[0];
  const hasPending = data?.posts.some((p) => p.pending);
  const discussion = data?.discussion;

  const send = async (postId, message) => {
    try {
      await replyToPost(postId, message);
      setReplyTo(null);
      toast.success(t("forums.sentLater"));
      setReloadKey((k) => k + 1);
    } catch (err) {
      notifyError(err, t("forums.reply"));
      throw err;
    }
  };

  const confirmCancel = async () => {
    const post = toCancel;
    setToCancel(null);
    try {
      const res = await cancelPendingPost(post.id);
      toast.success(t("forums.cancelled"));
      if (res?.cancelled === "discussion") navigate(PATHS.app.forum(discussion.forum.id), { replace: true });
      else setReloadKey((k) => k + 1);
    } catch (err) {
      notifyError(err, t("forums.cancelSend"));
    }
  };

  const back = discussion
    ? { label: discussion.forum.name, onClick: () => navigate(PATHS.app.forum(discussion.forum.id)) }
    : { label: t("common.back"), onClick: () => navigate(-1) };

  return (
    <div className="min-h-full pb-12">
      <PageHeader
        variant="banner"
        overlap={false}
        back={back}
        title={
          discussion ? (
            <span className="inline-flex items-start gap-2">
              {discussion.pinned && <Pin className="mt-2 h-6 w-6 shrink-0" aria-label={t("forums.pinned")} />}
              {discussion.name}
            </span>
          ) : "…"
        }
        subtitle={discussion?.forum.course?.title}
        actions={hasPending && (
          <Button
            onClick={() => window.dispatchEvent(new Event(SYNC_REQUEST_EVENT))}
            className="h-11 rounded-full border-0 bg-white/25 px-5 text-inherit shadow-none hover:bg-white/35"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" /> {t("forums.syncNow")}
          </Button>
        )}
      />

      <main className="mx-auto mt-6 max-w-3xl px-4 sm:px-6">
        {error ? (
          <ErrorState error={error} title={error?.status === 404 ? t("forums.notFound") : undefined} onRetry={() => setReloadKey((k) => k + 1)} />
        ) : !data ? (
          <div className="space-y-4" aria-busy="true">
            <Skeleton className="h-40 rounded-xl" />
            <Skeleton className="ml-8 h-28 rounded-xl" />
          </div>
        ) : (
          <>
            <ol className="space-y-3">
              {thread.map((post, i) => (
                <li
                  key={post.id}
                  // Réponses en retrait, avec un filet qui relie le fil (limité à 3 niveaux)
                  className={post.depth ? "border-l-2 border-border pl-3 sm:pl-5" : ""}
                  style={post.depth ? { marginLeft: `${(post.depth - 1) * 1.25}rem` } : undefined}
                >
                  <Post
                    post={post}
                    isFirst={i === 0}
                    isNew={isNewPost(post, lastReadAt)}
                    replying={replyTo === post.id}
                    onReply={() => setReplyTo(post.id)}
                    onCloseReply={() => setReplyTo(null)}
                    onSend={(message) => send(post.id, message)}
                    onCancelSend={() => setToCancel(post)}
                  />
                </li>
              ))}
            </ol>

            {firstPost && replyTo === null && (
              <section className="mt-8 rounded-xl border border-border bg-muted/30 p-4 sm:p-5" aria-labelledby="reply-discussion">
                <h2 id="reply-discussion" className="mb-3 text-sm font-semibold text-foreground">{t("forums.replyDiscussion")}</h2>
                <ReplyBox label={t("forums.replyDiscussion")} onSend={(message) => send(firstPost.id, message)} />
              </section>
            )}
          </>
        )}
      </main>

      <Dialog open={toCancel !== null} onOpenChange={(v) => !v && setToCancel(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("forums.cancelSend")}</DialogTitle>
            <DialogDescription>{t("forums.cancelConfirm")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToCancel(null)}>{t("common.cancel")}</Button>
            <Button variant="destructive" onClick={confirmCancel}>{t("forums.cancelSend")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
