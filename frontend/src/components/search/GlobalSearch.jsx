import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Search, BookOpen, ClipboardList, FileText, LayoutDashboard, FolderOpen,
  User as UserIcon, Settings, CornerDownLeft, Loader2, History, NotebookPen, StickyNote, ScrollText,
} from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { PATHS } from "@/router/paths";
import { useUserRole } from "@/hooks";
import { getAllLocalCourses } from "@/services/courses.service";
import { getAllAssignments, getTeacherAssignments } from "@/services/assignments.service";
import { getAllLocalFiles } from "@/services/files.service";
import { listNotes } from "@/services/notes.service";
import { highlightParts, scoreText, splitTerms } from "@/utils/search";

const MAX_PER_GROUP = 6;

const PAGES = [
  { key: "dashboard", to: PATHS.app.dashboard, labelKey: "nav.dashboard", Icon: LayoutDashboard },
  { key: "courses", to: PATHS.app.course, labelKey: "nav.courses", Icon: BookOpen },
  { key: "assignments", to: PATHS.app.assignment, labelKey: "nav.assignments", Icon: ClipboardList },
  { key: "media", to: PATHS.app.mediatheque, labelKey: "nav.mediatheque", Icon: FolderOpen },
  { key: "profile", to: PATHS.app.profile, labelKey: "nav.profile", Icon: UserIcon },
  { key: "notes", to: PATHS.app.notes, labelKey: "notes.pageTitle", Icon: NotebookPen },
  { key: "sync", to: PATHS.app.sync, labelKey: "syncPage.title", Icon: History },
  { key: "activity", to: PATHS.app.activity, labelKey: "activity.pageTitle", Icon: ScrollText },
  { key: "settings", to: PATHS.app.settings, labelKey: "settings.title", Icon: Settings },
];

function Highlight({ text, terms }) {
  return highlightParts(text, terms).map((p, i) =>
    p.match ? (
      <mark key={i} className="rounded-[3px] bg-primary/20 px-px text-foreground">{p.text}</mark>
    ) : (
      <span key={i}>{p.text}</span>
    )
  );
}

function formatSize(bytes) {
  if (!bytes) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} Mo`;
}

/**
 * Recherche globale (Ctrl+K / ⌘K) : pages, cours, devoirs et fichiers du profil.
 * Tout vient de la base locale : la recherche marche aussi hors ligne.
 */
export default function GlobalSearch({ open, onOpenChange }) {
  const { isTeacher, user } = useUserRole();
  const [data, setData] = useState(null);

  // Nouvelle « session » à chaque ouverture : la saisie et la sélection repartent de zéro.
  // (Ajustement pendant le rendu, recommandé par React plutôt qu'un effet.)
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
  }

  // Recharge à chaque ouverture (après une synchro, les listes changent) ;
  // les anciens résultats restent affichés pendant le chargement.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.allSettled([
      getAllLocalCourses(),
      isTeacher ? getTeacherAssignments(user) : getAllAssignments({ moodleUserId: user?.moodleUserId }),
      getAllLocalFiles(),
      listNotes(),
    ]).then(([c, a, f, n]) => {
      if (cancelled) return;
      setData((prev) => ({
        courses: c.status === "fulfilled" ? c.value || [] : prev?.courses || [],
        assignments: a.status === "fulfilled" ? a.value || [] : prev?.assignments || [],
        files: f.status === "fulfilled" ? f.value || [] : prev?.files || [],
        notes: n.status === "fulfilled" ? n.value || [] : prev?.notes || [],
      }));
    });
    return () => { cancelled = true; };
  }, [open, isTeacher, user]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <SearchPanel key={session} data={data} onClose={() => onOpenChange(false)} />
    </Dialog>
  );
}

const EMPTY = { courses: [], assignments: [], files: [], notes: [] };

function SearchPanel({ data, onClose }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const listId = useId();
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const loading = data === null;
  const source = data || EMPTY;

  const terms = useMemo(() => splitTerms(query), [query]);

  const groups = useMemo(() => {
    const dateFmt = new Intl.DateTimeFormat(i18n.language, { day: "numeric", month: "short" });
    const rank = (items, fields) =>
      items
        .map((item) => ({ item, score: Math.max(...fields(item).map((f) => scoreText(f, terms))) }))
        .filter((r) => r.score > 0)
        .sort((x, y) => y.score - x.score)
        .slice(0, MAX_PER_GROUP)
        .map((r) => r.item);

    const pages = (terms.length
      ? PAGES.filter((p) => scoreText(t(p.labelKey), terms) > 0)
      : PAGES
    ).map((p) => ({
      id: `page-${p.key}`, Icon: p.Icon, title: t(p.labelKey), to: p.to,
    }));

    if (!terms.length) return [{ key: "pages", label: t("search.groups.pages"), items: pages }];

    const courses = rank(source.courses, (c) => [c.title, c.shortName, c.categoryName]).map((c) => ({
      id: `course-${c.id}`, Icon: BookOpen, title: c.title,
      meta: [c.shortName, c.categoryName].filter(Boolean).join(" · "),
      to: PATHS.app.courseDetail(c.id), state: { cours: c },
    }));

    const assignments = rank(source.assignments, (a) => [a.name, a.course?.title]).map((a) => ({
      id: `assign-${a.id}`, Icon: ClipboardList, title: a.name,
      meta: [
        a.course?.title,
        a.dueDate ? t("search.due", { date: dateFmt.format(new Date(a.dueDate * 1000)) }) : null,
      ].filter(Boolean).join(" · "),
      to: PATHS.app.assignmentDetail(a.id),
    }));

    const files = rank(source.files, (f) => [f.filename]).map((f) => ({
      id: `file-${f.id}`, Icon: FileText, title: f.filename,
      meta: [formatSize(f.fileSize), f.isDownloaded ? t("search.offline") : t("search.onMoodle")]
        .filter(Boolean).join(" · "),
      to: `${PATHS.app.mediatheque}?q=${encodeURIComponent(f.filename)}`,
    }));

    // Notes personnelles : on cherche aussi dans leur texte ; l'extrait montre le début
    const notes = rank(source.notes || [], (n) => [n.moduleName, n.content]).map((n) => ({
      id: `note-${n.id}`, Icon: StickyNote, title: n.moduleName,
      meta: [n.courseTitle, n.content.replace(/\s+/g, " ").slice(0, 80)].filter(Boolean).join(" · "),
      to: `${PATHS.app.notes}?open=${n.id}`,
    }));

    return [
      { key: "courses", label: t("search.groups.courses"), items: courses },
      { key: "assignments", label: t("search.groups.assignments"), items: assignments },
      { key: "files", label: t("search.groups.files"), items: files },
      { key: "notes", label: t("search.groups.notes"), items: notes },
      { key: "pages", label: t("search.groups.pages"), items: pages },
    ].filter((g) => g.items.length);
  }, [source, terms, t, i18n.language]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  // Garde l'élément actif visible pendant la navigation au clavier
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = useCallback((item) => {
    if (!item) return;
    onClose();
    navigate(item.to, item.state ? { state: item.state } : undefined);
  }, [navigate, onClose]);

  const onKeyDown = (e) => {
    if (!flat.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => (i + 1) % flat.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => (i - 1 + flat.length) % flat.length);
    } else if (e.key === "Home" && e.ctrlKey) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === "End" && e.ctrlKey) {
      e.preventDefault();
      setActive(flat.length - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      choose(flat[active]);
    }
  };

  let index = -1;
  const activeId = flat[active] ? `${listId}-${flat[active].id}` : undefined;

  return (
      <DialogContent
        showCloseButton={false}
        className={
          // En haut de l'écran partout (le clavier du téléphone ne la cache pas), hauteur selon le contenu
          "flex flex-col gap-0 overflow-hidden p-0 pb-0 " +
          "inset-x-3 top-3 bottom-auto w-auto rounded-2xl border-b max-h-[85dvh] " +
          "data-[state=open]:slide-in-from-top-4 data-[state=closed]:slide-out-to-top-4 " +
          "sm:left-1/2 sm:right-auto sm:top-[12vh] sm:w-full sm:translate-y-0 sm:pb-0 sm:max-w-xl"
        }
        onOpenAutoFocus={(e) => { e.preventDefault(); inputRef.current?.focus(); }}
      >
        <DialogTitle className="sr-only">{t("search.title")}</DialogTitle>
        <DialogDescription className="sr-only">{t("search.description")}</DialogDescription>

        <div className="flex items-center gap-3 border-b border-border px-4">
          {loading
            ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
            : <Search className="h-4 w-4 shrink-0 text-muted-foreground" />}
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0); }}
            onKeyDown={onKeyDown}
            placeholder={t("search.placeholder")}
            className="h-14 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeId}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd className="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground sm:inline-block">
            {t("search.esc")}
          </kbd>
        </div>

        <div ref={listRef} id={listId} role="listbox" aria-label={t("search.title")} className="max-h-[min(60vh,440px)] overflow-y-auto overscroll-contain p-2">
          {flat.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-foreground">
                {loading ? t("search.loading") : t("search.empty", { query })}
              </p>
              {!loading && (
                <p className="mt-1 text-xs text-muted-foreground">{t("search.emptyHint")}</p>
              )}
            </div>
          ) : (
            groups.map((group) => (
              <div key={group.key} role="group" aria-label={group.label} className="mb-1 last:mb-0">
                <p className="px-2 pb-1 pt-2 text-xs font-semibold text-muted-foreground">{group.label}</p>
                {group.items.map((item) => {
                  index += 1;
                  const i = index;
                  const selected = i === active;
                  const { Icon } = item;
                  return (
                    <div
                      key={item.id}
                      id={`${listId}-${item.id}`}
                      data-index={i}
                      role="option"
                      aria-selected={selected}
                      // Libellé explicite : le surlignage découpe le titre en morceaux
                      aria-label={item.meta ? `${item.title}, ${item.meta}` : item.title}
                      onMouseMove={() => { if (!selected) setActive(i); }}
                      onClick={() => choose(item)}
                      className={`flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors ${
                        selected ? "bg-accent text-accent-foreground" : "text-foreground"
                      }`}
                    >
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                        selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                      }`}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          <Highlight text={item.title} terms={terms} />
                        </span>
                        {item.meta && (
                          <span className="block truncate text-xs text-muted-foreground">{item.meta}</span>
                        )}
                      </span>
                      {selected && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
                    </div>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="hidden items-center gap-4 border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground sm:flex">
          <span><kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> {t("search.hintMove")}</span>
          <span><kbd className="font-sans">↵</kbd> {t("search.hintOpen")}</span>
          <span className="ml-auto">{t("search.hintOffline")}</span>
        </div>
      </DialogContent>
  );
}
