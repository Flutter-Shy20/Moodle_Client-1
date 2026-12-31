import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertTriangle, BookOpen, CalendarDays, ClipboardCheck, Download, FileUp, KeyRound, Loader2,
  Monitor, RefreshCw, ShieldAlert, ShieldCheck, StickyNote, User as UserIcon, MessagesSquare } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import ErrorState from "@/components/feedback/ErrorState";
import { getAudit, getAuditSummary } from "@/services/audit.service";
import {
  CATEGORY_FILTERS, PERIODS, actionKey, auditToCsv, dayLabel, detailParts, groupByDay, periodStart,
} from "@/utils/audit";
import { downloadTextFile } from "@/utils/ics";
import { notifyError } from "@/utils/errors";

const PAGE_SIZE = 50;
const EXPORT_PAGE = 500;
const EXPORT_MAX_PAGES = 20;

const CATEGORY_STYLE = {
  auth: { Icon: KeyRound, tone: "bg-info/10 text-info" },
  security: { Icon: ShieldAlert, tone: "bg-destructive/10 text-destructive" },
  profile: { Icon: UserIcon, tone: "bg-muted text-muted-foreground" },
  course: { Icon: BookOpen, tone: "bg-primary/10 text-primary" },
  assignment: { Icon: FileUp, tone: "bg-primary/10 text-primary" },
  grade: { Icon: ClipboardCheck, tone: "bg-success/10 text-success" },
  calendar: { Icon: CalendarDays, tone: "bg-info/10 text-info" },
  file: { Icon: Download, tone: "bg-muted text-muted-foreground" },
  note: { Icon: StickyNote, tone: "bg-warning/10 text-warning" },
  forum: { Icon: MessagesSquare, tone: "bg-info/10 text-info" },
  sync: { Icon: RefreshCw, tone: "bg-success/10 text-success" },
};

const localeOf = (lang) => (lang?.startsWith("fr") ? "fr-FR" : "en-US");

/** Puce de filtre : bouton à bascule */
function Chip({ pressed, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-8 rounded-full border px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        pressed
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-foreground hover:bg-muted"
      }`}
    >
      {children}
    </button>
  );
}

function LoginLine({ label, login, t, format }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{label}</p>
      {login ? (
        <>
          <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Monitor className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
            <span className="truncate">{login.device ?? t("activity.security.unknownDevice")}</span>
          </p>
          <p className="text-sm text-muted-foreground first-letter:uppercase">{format.format(new Date(login.at))}</p>
        </>
      ) : (
        <p className="mt-0.5 text-sm text-muted-foreground">{t("activity.security.none")}</p>
      )}
    </div>
  );
}

function SecuritySummary({ summary, t, format }) {
  const failed = summary.failedLogins30d;
  return (
    <Card className="border-border bg-card shadow-lg rounded-2xl gap-0">
      <CardHeader className="border-b border-border/70 pb-4">
        <CardTitle className="text-foreground">{t("activity.security.title")}</CardTitle>
        <CardDescription className="mt-1">{t("activity.security.retention", { days: summary.retentionDays })}</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 py-4 sm:grid-cols-2">
        <LoginLine label={t("activity.security.current")} login={summary.currentLogin} t={t} format={format} />
        <LoginLine label={t("activity.security.previous")} login={summary.previousLogin} t={t} format={format} />
        <div className={`sm:col-span-2 flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm ${
          failed ? "bg-warning/10 text-foreground" : "bg-muted/60 text-muted-foreground"
        }`}>
          {failed ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
          ) : (
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
          )}
          <div>
            <p className={failed ? "font-semibold" : undefined}>
              {failed ? t("activity.security.failedLogins", { count: failed }) : t("activity.security.noFailedLogins")}
            </p>
            {failed > 0 && <p className="text-muted-foreground">{t("activity.security.failedLoginsHint")}</p>}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function EntryRow({ entry, t, timeFormat }) {
  const { Icon, tone } = CATEGORY_STYLE[entry.category] ?? CATEGORY_STYLE.profile;
  const failed = entry.status === "FAILURE";
  const parts = detailParts(entry, t);
  const context = [entry.courseTitle && entry.courseTitle !== entry.target ? entry.courseTitle : null, ...parts].filter(Boolean);
  return (
    <li className="flex gap-3 py-3">
      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${failed ? "bg-destructive/10 text-destructive" : tone}`}>
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-sm text-foreground">
            <span className="font-semibold">{t(actionKey(entry), { defaultValue: t("activity.actions.unknown") })}</span>
            {entry.target && <span className="text-foreground/80">{t("activity.targetSep")}{entry.target}</span>}
          </p>
          <time className="shrink-0 text-xs tabular-nums text-muted-foreground" dateTime={entry.at}>
            {timeFormat.format(new Date(entry.at))}
          </time>
        </div>
        {(context.length > 0 || failed || entry.source === "auto" || entry.device) && (
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {failed && (
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">{t("activity.failure")}</span>
            )}
            {entry.source === "auto" && (
              <span className="rounded-full bg-muted px-2 py-0.5 font-medium">{t("activity.auto")}</span>
            )}
            {context.map((c, i) => <span key={i}>{c}</span>)}
            {entry.device && (
              <span className="inline-flex items-center gap-1">
                <Monitor className="h-3 w-3" aria-hidden />
                {entry.device}
              </span>
            )}
          </p>
        )}
      </div>
    </li>
  );
}

export default function Activity() {
  const { t, i18n } = useTranslation();
  const locale = localeOf(i18n.language);
  const formats = useMemo(() => ({
    time: new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" }),
    login: new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
  }), [locale]);

  const [filterKeys, setFilterKeys] = useState([]);
  const [failuresOnly, setFailuresOnly] = useState(false);
  const [period, setPeriod] = useState("30");

  const filters = useMemo(() => ({
    categories: CATEGORY_FILTERS.filter((f) => filterKeys.includes(f.key)).flatMap((f) => f.categories),
    failuresOnly,
    period,
  }), [filterKeys, failuresOnly, period]);
  const filtersKey = JSON.stringify(filters);

  // Données chargées pour un jeu de filtres : tant que la clé diffère, on affiche le chargement
  const [page, setPage] = useState({ key: null, entries: [], nextCursor: null, error: null });
  const [summary, setSummary] = useState(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [exporting, setExporting] = useState(false);
  const requestId = useRef(0);

  const query = useCallback((extra = {}) => getAudit({
    categories: filters.categories,
    failuresOnly: filters.failuresOnly,
    from: periodStart(filters.period) ?? undefined,
    ...extra,
  }), [filters]);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const res = await query({ limit: PAGE_SIZE });
      if (id === requestId.current) setPage({ key: filtersKey, ...res, error: null });
    } catch (error) {
      if (id === requestId.current) setPage({ key: filtersKey, entries: [], nextCursor: null, error });
    }
  }, [query, filtersKey]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    let alive = true;
    getAuditSummary().then((s) => alive && setSummary(s)).catch(() => {});
    return () => { alive = false; };
  }, []);

  const loading = page.key !== filtersKey;
  const groups = useMemo(() => groupByDay(page.entries), [page.entries]);
  const noFilter = filterKeys.length === 0 && !failuresOnly && period === "all";

  const toggleFilter = (key) =>
    setFilterKeys((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));

  const loadMore = async () => {
    setLoadingMore(true);
    const id = requestId.current;
    try {
      const res = await query({ limit: PAGE_SIZE, cursor: page.nextCursor });
      if (id === requestId.current) {
        setPage((p) => ({ ...p, entries: [...p.entries, ...res.entries], nextCursor: res.nextCursor }));
      }
    } catch (error) {
      notifyError(error, t("activity.loadError"));
    } finally {
      setLoadingMore(false);
    }
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const all = [];
      let cursor;
      for (let i = 0; i < EXPORT_MAX_PAGES; i++) {
        const res = await query({ limit: EXPORT_PAGE, cursor });
        all.push(...res.entries);
        if (!res.nextCursor) break;
        cursor = res.nextCursor;
      }
      if (!all.length) {
        toast.info(t("activity.exportEmpty"));
        return;
      }
      const today = new Date().toISOString().slice(0, 10);
      downloadTextFile(auditToCsv(all, t), `journal-activite-${today}.csv`, "text/csv;charset=utf-8");
    } catch (error) {
      notifyError(error, t("activity.loadError"));
    } finally {
      setExporting(false);
    }
  };

  const exportButton = (
    <Button
      onClick={exportCsv}
      disabled={exporting}
      size="sm"
      className="bg-card text-foreground shadow-md hover:bg-muted h-10 rounded-full px-4 font-semibold gap-2"
    >
      {exporting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
      {t("activity.export")}
    </Button>
  );

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader variant="banner" title={t("activity.pageTitle")} subtitle={t("activity.subtitle")} actions={exportButton} />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-8 grid gap-4 sm:gap-6">
        {summary ? (
          <SecuritySummary summary={summary} t={t} format={formats.login} />
        ) : (
          <Card className="rounded-2xl shadow-lg p-6 space-y-3" aria-hidden>
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-10 w-full" />
          </Card>
        )}

        <Card className="border-border bg-card shadow-lg rounded-2xl gap-0">
          <CardHeader className="border-b border-border/70 pb-4 space-y-3">
            <div role="group" aria-label={t("activity.filters")} className="flex flex-wrap gap-2">
              <Chip pressed={filterKeys.length === 0} onClick={() => setFilterKeys([])}>{t("activity.categories.all")}</Chip>
              {CATEGORY_FILTERS.map((f) => (
                <Chip key={f.key} pressed={filterKeys.includes(f.key)} onClick={() => toggleFilter(f.key)}>
                  {t(`activity.categories.${f.key}`)}
                </Chip>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label={t("activity.period")} className="inline-flex rounded-full bg-muted p-0.5">
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={period === p}
                    onClick={() => setPeriod(p)}
                    className={`h-7 rounded-full px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      period === p ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t(`activity.periods.${p}`)}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <Switch id="activity-failures" checked={failuresOnly} onCheckedChange={setFailuresOnly} />
                <Label htmlFor="activity-failures" className="text-sm text-foreground">{t("activity.failuresOnly")}</Label>
              </div>
            </div>
          </CardHeader>

          <CardContent className="py-1">
            {loading ? (
              <div className="space-y-3 py-4" aria-busy="true">
                <span className="sr-only">{t("pageLoader.text")}</span>
                {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11 w-full" />)}
              </div>
            ) : page.error ? (
              <ErrorState error={page.error} title={t("activity.loadError")} onRetry={load} />
            ) : page.entries.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {noFilter ? t("activity.emptyAll") : t("activity.empty")}
              </p>
            ) : (
              <>
                {groups.map((g) => (
                  <section key={g.day} aria-label={dayLabel(g.date, t, locale)}>
                    <h3 className="sticky top-16 z-[1] -mx-6 bg-card/95 px-6 pt-4 pb-1 text-xs font-semibold text-muted-foreground backdrop-blur first-letter:uppercase">
                      {dayLabel(g.date, t, locale)}
                    </h3>
                    <ol className="divide-y divide-border/70">
                      {g.entries.map((e) => <EntryRow key={e.id} entry={e} t={t} timeFormat={formats.time} />)}
                    </ol>
                  </section>
                ))}
                {page.nextCursor && (
                  <div className="border-t border-border/70 py-3 text-center">
                    <Button variant="ghost" size="sm" onClick={loadMore} disabled={loadingMore}>
                      {loadingMore ? t("activity.loadingMore") : t("activity.showMore")}
                    </Button>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
