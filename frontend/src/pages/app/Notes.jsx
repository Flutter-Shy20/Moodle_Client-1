import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRight, NotebookPen, Search, StickyNote } from "lucide-react";
import PageHeader from "@/components/layout/PageHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import ErrorState from "@/components/feedback/ErrorState";
import NoteEditor from "@/components/notes/NoteEditor";
import { listNotes } from "@/services/notes.service";
import { PATHS } from "@/router/paths";
import { highlightParts, scoreText, splitTerms } from "@/utils/search";

function Highlight({ text, terms }) {
  return highlightParts(text, terms).map((p, i) =>
    p.match ? <mark key={i} className="rounded-[3px] bg-primary/20 px-px text-foreground">{p.text}</mark> : <span key={i}>{p.text}</span>,
  );
}

/** Toutes les notes personnelles, regroupées par cours. */
export default function Notes() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [notes, setNotes] = useState(null);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState(null);

  const dateFmt = useMemo(
    () => new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }),
    [i18n.language],
  );

  // « Réessayer » relance le chargement en changeant cette clé
  const [reloadKey, setReloadKey] = useState(0);
  const load = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let cancelled = false;
    listNotes()
      .then((list) => { if (!cancelled) { setNotes(list); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err); });
    return () => { cancelled = true; };
  }, [reloadKey]);

  const openNote = useCallback((note) => {
    setTarget({ moduleId: note.moduleId, title: note.moduleName, subtitle: note.courseTitle, note });
  }, []);

  // /app/notes?open=12 (depuis la recherche globale) : ouvre directement la note
  const openParam = searchParams.get("open");
  const [handledOpen, setHandledOpen] = useState(null);
  if (notes && openParam && handledOpen !== openParam) {
    setHandledOpen(openParam);
    const note = notes.find((n) => String(n.id) === openParam);
    if (note) openNote(note);
  }

  const closeEditor = () => {
    setTarget(null);
    if (openParam) setSearchParams({}, { replace: true });
  };

  const onChange = (note) => {
    setNotes((prev) => {
      const others = prev.filter((n) => n.id !== target?.note?.id && (n.moduleId === null || n.moduleId !== target?.moduleId));
      return note ? [note, ...others] : others;
    });
  };

  const terms = useMemo(() => splitTerms(query), [query]);
  const groups = useMemo(() => {
    if (!notes) return [];
    const visible = terms.length
      ? notes.filter((n) => [n.content, n.moduleName, n.courseTitle].some((f) => scoreText(f, terms) > 0))
      : notes;
    const byCourse = new Map();
    for (const n of visible) {
      const key = n.courseTitle ?? "";
      if (!byCourse.has(key)) byCourse.set(key, { title: n.courseTitle, courseId: n.courseId, notes: [] });
      byCourse.get(key).notes.push(n);
    }
    return [...byCourse.values()];
  }, [notes, terms]);

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader variant="banner" title={t("notes.pageTitle")} subtitle={t("notes.pageSubtitle")} />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-8 space-y-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("notes.searchPlaceholder")}
            aria-label={t("notes.searchPlaceholder")}
            className="h-12 rounded-2xl bg-card dark:bg-card pl-11 shadow-lg"
          />
        </div>

        {error && !notes ? (
          <div className="rounded-2xl border border-border bg-card">
            <ErrorState error={error} title={t("notes.loadError")} onRetry={load} />
          </div>
        ) : !notes ? (
          <div className="grid gap-3 sm:grid-cols-2" aria-busy="true">
            <span className="sr-only">{t("pageLoader.text")}</span>
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)}
          </div>
        ) : notes.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
            <NotebookPen className="mx-auto h-10 w-10 text-muted-foreground" aria-hidden />
            <h2 className="mt-4 text-lg font-semibold text-foreground">{t("notes.emptyTitle")}</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{t("notes.emptyHint")}</p>
            <Button className="mt-5" onClick={() => navigate(PATHS.app.course)}>{t("notes.goToCourses")}</Button>
          </div>
        ) : groups.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">{t("notes.noMatch", { query })}</p>
        ) : (
          groups.map((group) => (
            <section key={group.title ?? "none"} aria-labelledby={`notes-${group.courseId ?? "none"}`}>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 id={`notes-${group.courseId ?? "none"}`} className="text-base font-bold text-foreground">
                  {group.title ?? t("notes.noCourse")}
                  <span className="ml-2 text-sm font-medium text-muted-foreground">{group.notes.length}</span>
                </h2>
                {group.courseId && (
                  <Button variant="link" size="sm" className="h-auto px-0 gap-1" onClick={() => navigate(PATHS.app.courseDetail(group.courseId))}>
                    {t("notes.openCourse")}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                )}
              </div>
              <ul className="grid gap-3 sm:grid-cols-2">
                {group.notes.map((note) => (
                  <li key={note.id}>
                    <button
                      type="button"
                      onClick={() => openNote(note)}
                      className="group flex h-full w-full flex-col rounded-2xl border border-border bg-card p-4 text-left shadow-sm transition-[box-shadow,border-color] hover:border-primary/40 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                        <StickyNote className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                        <span className="truncate"><Highlight text={note.moduleName} terms={terms} /></span>
                      </span>
                      <span className="mt-2 line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-foreground/80">
                        <Highlight text={note.content} terms={terms} />
                      </span>
                      <span className="mt-auto flex flex-wrap items-center gap-2 pt-3 text-xs text-muted-foreground">
                        {t("notes.updated", { date: dateFmt.format(new Date(note.updatedAt)) })}
                        {note.orphan && (
                          <span className="rounded-md bg-muted px-2 py-0.5 font-medium">{t("notes.orphanBadge")}</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      <NoteEditor target={target} onOpenChange={(open) => { if (!open) closeEditor(); }} onChange={onChange} />
    </div>
  );
}
