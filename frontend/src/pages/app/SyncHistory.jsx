import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle, ArrowDown, ArrowUp, BookOpen, CalendarDays, CheckCircle2, CircleSlash, ClipboardCheck,
  CircleCheck, FileUp, GitCompare, Layers, Loader2, RefreshCw, User as UserIcon, XCircle, MessagesSquare } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorState from "@/components/feedback/ErrorState";
import { useAuth } from "@/context/AuthContext";
import { getPendingItems, getSyncLogs } from "@/services/sync.service";
import { SYNC_DONE_EVENT, SYNC_FAILED_EVENT, SYNC_REQUEST_EVENT } from "@/config/events";
import { describeSyncError, syncLogOutcome } from "@/utils/syncHistory";

const PAGE_SIZE = 10;

const KIND_ICONS = {
  profile: UserIcon,
  event: CalendarDays,
  submission: FileUp,
  grade: ClipboardCheck,
  course: BookOpen,
  module: Layers,
  completion: CircleCheck,
  forum_post: MessagesSquare,
};

const OUTCOME_STYLE = {
  success: { Icon: CheckCircle2, tone: "text-success bg-success/10" },
  partial: { Icon: AlertTriangle, tone: "text-warning bg-warning/10" },
  failed: { Icon: XCircle, tone: "text-destructive bg-destructive/10" },
  interrupted: { Icon: CircleSlash, tone: "text-muted-foreground bg-muted" },
  running: { Icon: Loader2, tone: "text-info bg-info/10" },
};

function useDateFormats(lang) {
  const locale = lang?.startsWith("fr") ? "fr-FR" : "en-US";
  return {
    full: new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
    short: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
  };
}

function duration(log, t) {
  if (!log.finishedAt) return null;
  const s = Math.max(0, Math.round((new Date(log.finishedAt) - new Date(log.startedAt)) / 1000));
  return s < 60 ? t("syncPage.seconds", { count: s }) : t("syncPage.minutes", { count: Math.round(s / 60) });
}

function PendingDetail({ item, t }) {
  const parts = [t(`syncPage.kinds.${item.kind}`)];
  if (item.kind === "submission" && item.detail) parts.push(t(`syncPage.submissionState.${item.detail}`, { defaultValue: item.detail }));
  if (item.kind === "event" && item.detail === "deleted") parts.push(t("syncPage.deletion"));
  if (item.kind === "grade" && item.detail) parts.push(t("syncPage.copyOf", { name: item.detail }));
  if (item.kind === "completion" && item.detail) parts.push(t(`syncPage.completionState.${item.detail}`));
  if (item.kind === "forum_post" && item.detail) parts.push(t(`syncPage.forumPostState.${item.detail}`));
  if (item.courseTitle && item.kind !== "course") parts.push(item.courseTitle);
  return <>{parts.join(" · ")}</>;
}

export default function SyncHistory() {
  const { t, i18n } = useTranslation();
  const { isMoodleOnline } = useAuth();
  const dates = useDateFormats(i18n.language);

  const [logs, setLogs] = useState(null);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState(null);
  const [shown, setShown] = useState(PAGE_SIZE);
  const [requested, setRequested] = useState(false);

  const load = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([getSyncLogs(), getPendingItems()]);
      setLogs(l);
      setPending(p);
      setError(null);
    } catch (err) {
      setError(err);
    } finally {
      setRequested(false);
    }
  }, []);

  useEffect(() => {
    load();
    window.addEventListener(SYNC_DONE_EVENT, load);
    window.addEventListener(SYNC_FAILED_EVENT, load);
    return () => {
      window.removeEventListener(SYNC_DONE_EVENT, load);
      window.removeEventListener(SYNC_FAILED_EVENT, load);
    };
  }, [load]);

  const syncNow = () => {
    setRequested(true);
    window.dispatchEvent(new Event(SYNC_REQUEST_EVENT));
  };

  const loading = logs === null || pending === null;
  const lastLog = logs?.[0];
  const lastOutcome = lastLog ? syncLogOutcome(lastLog) : null;

  const syncButton = (
    <Button
      onClick={syncNow}
      disabled={!isMoodleOnline || requested}
      size="sm"
      className="bg-card text-foreground shadow-md hover:bg-muted h-10 rounded-full px-4 font-semibold gap-2"
      title={!isMoodleOnline ? t("nav.syncRequired") : undefined}
    >
      <RefreshCw className={`h-4 w-4 ${requested ? "animate-spin" : ""}`} />
      {t("syncPage.syncNow")}
    </Button>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader
        variant="banner"
        title={t("syncPage.title")}
        subtitle={t("syncPage.subtitle")}
        actions={syncButton}
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-8 grid gap-4 sm:gap-6">
        {error && loading ? (
          <Card className="rounded-2xl shadow-lg">
            <ErrorState error={error} title={t("syncPage.loadError")} onRetry={load} />
          </Card>
        ) : loading ? (
          <Card className="rounded-2xl shadow-lg p-6 space-y-4" aria-busy="true">
            <span className="sr-only">{t("pageLoader.text")}</span>
            <Skeleton className="h-6 w-48" />
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}
          </Card>
        ) : (
          <>
            {/* La dernière synchro a échoué : on le dit tout de suite, avec la cause et quoi faire */}
            {lastOutcome === "failed" && (
              <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-card p-4 shadow-lg sm:flex-row sm:items-center">
                <XCircle className="h-5 w-5 shrink-0 text-destructive" aria-hidden />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">{t("syncPage.lastFailed")}</p>
                  <p className="text-sm text-muted-foreground">{(() => { const d = describeSyncError(lastLog.errorMessage); return t(d.key, d.values); })()}</p>
                </div>
                <Button size="sm" variant="outline" onClick={syncNow} disabled={!isMoodleOnline || requested}>
                  {t("syncPage.retry")}
                </Button>
              </div>
            )}

            {/* En attente d'envoi */}
            <Card className="border-border bg-card shadow-lg rounded-2xl gap-0">
              <CardHeader className="border-b border-border/70 pb-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <CardTitle className="text-foreground flex items-center gap-2">
                      <ArrowUp className="h-4 w-4 text-primary" aria-hidden />
                      {t("syncPage.pendingTitle")}
                      {pending.length > 0 && (
                        <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary tabular-nums">{pending.length}</span>
                      )}
                    </CardTitle>
                    <CardDescription className="mt-1">
                      {pending.length ? t("syncPage.pendingDesc") : t("syncPage.pendingNone")}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              {pending.length > 0 && (
                <CardContent className="py-1">
                  <ul className="divide-y divide-border/70">
                    {pending.map((item) => {
                      const Icon = KIND_ICONS[item.kind] ?? Layers;
                      const conflict = item.status === "CONFLICT";
                      return (
                        <li key={`${item.kind}-${item.id}`} className="flex items-center gap-3 py-3">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-foreground">{item.label}</p>
                            <p className="truncate text-xs text-muted-foreground"><PendingDetail item={item} t={t} /></p>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-1">
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${
                              conflict ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning"
                            }`}>
                              {conflict && <GitCompare className="h-3 w-3" aria-hidden />}
                              {conflict ? t("syncPage.conflict") : t("syncPage.waiting")}
                            </span>
                            <span className="hidden text-xs text-muted-foreground sm:block">
                              {dates.short.format(new Date(item.updatedAt))}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              )}
            </Card>

            {/* Historique */}
            <Card className="border-border bg-card shadow-lg rounded-2xl gap-0">
              <CardHeader className="border-b border-border/70 pb-4">
                <CardTitle className="text-foreground">{t("syncPage.historyTitle")}</CardTitle>
                <CardDescription className="mt-1">{t("syncPage.historyDesc")}</CardDescription>
              </CardHeader>
              <CardContent className="py-1">
                {logs.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{t("syncPage.historyEmpty")}</p>
                ) : (
                  <ol className="divide-y divide-border/70">
                    {logs.slice(0, shown).map((log) => {
                      const outcome = syncLogOutcome(log);
                      const { Icon, tone } = OUTCOME_STYLE[outcome];
                      const problem = log.errorMessage ? describeSyncError(log.errorMessage) : null;
                      const took = duration(log, t);
                      return (
                        <li key={log.id} className="flex gap-3 py-3.5">
                          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${tone}`}>
                            <Icon className={`h-4 w-4 ${outcome === "running" ? "animate-spin" : ""}`} aria-hidden />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                              <p className="text-sm font-semibold text-foreground">{t(`syncPage.outcome.${outcome}`)}</p>
                              <time className="text-xs text-muted-foreground first-letter:uppercase" dateTime={log.startedAt}>
                                {dates.full.format(new Date(log.startedAt))}
                              </time>
                            </div>
                            {(outcome === "success" || outcome === "partial") && (
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground tabular-nums">
                                <span className="inline-flex items-center gap-1"><ArrowUp className="h-3 w-3" aria-hidden />{t("syncPage.sent", { count: log.pushed })}</span>
                                <span className="inline-flex items-center gap-1"><ArrowDown className="h-3 w-3" aria-hidden />{t("syncPage.received", { count: log.pulled })}</span>
                                {log.conflicts > 0 && <span>{t("syncPage.conflicts", { count: log.conflicts })}</span>}
                                {took && <span>{took}</span>}
                              </p>
                            )}
                            {problem && (
                              <div className="mt-1">
                                <p className="text-xs text-foreground/80">{t(problem.key, problem.values)}</p>
                                <details className="mt-0.5 text-xs text-muted-foreground">
                                  <summary className="cursor-pointer select-none hover:text-foreground">{t("syncPage.details")}</summary>
                                  <p className="mt-1 break-words rounded-md bg-muted px-2 py-1.5 font-mono text-[11px]">{log.errorMessage}</p>
                                </details>
                              </div>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {logs.length > shown && (
                  <div className="border-t border-border/70 py-3 text-center">
                    <Button variant="ghost" size="sm" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                      {t("syncPage.showMore")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
