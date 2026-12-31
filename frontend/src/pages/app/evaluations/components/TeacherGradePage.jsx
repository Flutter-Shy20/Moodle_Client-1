import { useState, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  ArrowLeft, BookOpen, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight,
  Clock, FileText, Loader2, Save, User,
} from "lucide-react";
import { gradeSubmission } from "@/services/grading.service";
import { parseSubmissionText } from "@/services/assignments.service";
import { downloadFile, serveFile } from "@/services/files.service";
import { toast } from "sonner";
import { notifyError } from "@/utils/errors";
import { loadDraft, saveDraft } from "@/utils/drafts";
import Hint from "@/components/simple/Hint";
import { ariaShortcut } from "@/utils/shortcuts";
import { isActiveContent } from "@/utils/file.utils";
import {
  formValues, gradingProgress, isDirty, nextToGrade, parseGrade, reusableComments,
} from "@/utils/gradingQueue";

function formatSubmissionDate(submission) {
  const ts = submission?.gradedAt || submission?.local_updated_at;
  if (!ts) return "—";
  const d = typeof ts === "number" ? new Date(ts * 1000) : new Date(ts);
  return d.toLocaleString("fr-FR", {
    day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit",
  });
}


/** Pastille d'état d'une copie dans la file */
function StateDot({ state, dirty }) {
  if (dirty) return <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" aria-label="Non enregistré" />;
  if (state === "GRADED") return <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-label="Évalué" />;
  return <span className="h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="À évaluer" />;
}

/**
 * Correction en série : on corrige les copies d'un devoir l'une après l'autre.
 * « Enregistrer et suivante » passe à la prochaine copie à évaluer ; une note tapée
 * sans être enregistrée est gardée quand on change de copie.
 * onRetour(changed) : changed = au moins une note enregistrée.
 */
export function TeacherGradePage({ assignment, submission: startSubmission, gradableQueue = [], onRetour }) {
  const maxGrade = assignment?.gradeMax ?? assignment?.maxGrade ?? 20;

  const [queue, setQueue] = useState(() =>
    gradableQueue.length ? gradableQueue : [{ submission: startSubmission, studentName: "Étudiant" }],
  );
  const [currentId, setCurrentId] = useState(startSubmission?.id);
  // id de copie → { grade, feedback } pas encore enregistrés. Gardés sur cet ordinateur :
  // quitter la correction (ou fermer l'application) ne perd rien, ils reviennent à la réouverture.
  const draftKey = `grade:${assignment?.id ?? "?"}`;
  const [drafts, setDrafts] = useState(() => loadDraft(draftKey) ?? {});
  const [saving, setSaving] = useState(false);
  const [gradeError, setGradeError] = useState(null);
  const [finished, setFinished] = useState(false);
  const [preview, setPreview] = useState(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const changed = useRef(false);
  const gradeInputRef = useRef(null);

  const currentIndex = queue.findIndex((row) => row.submission?.id === currentId);
  const row = queue[currentIndex] ?? queue[0];
  const submission = row?.submission;
  const studentName = row?.studentName;
  const values = formValues(submission, drafts[currentId]);
  const dirty = isDirty(submission, drafts[currentId]);
  const progress = gradingProgress(queue);
  const next = nextToGrade(queue, currentId);
  const comments = useMemo(() => reusableComments(queue), [queue]);
  const parsed = parseSubmissionText(submission?.submissionText || "");
  const files = submission?.submittedFiles || [];
  const unsavedCount = queue.filter((r) => isDirty(r.submission, drafts[r.submission?.id])).length;

  useEffect(() => {
    const kept = Object.fromEntries(
      Object.entries(drafts).filter(([id]) => isDirty(queue.find((r) => String(r.submission?.id) === id)?.submission, drafts[id])),
    );
    saveDraft(draftKey, Object.keys(kept).length ? kept : null);
  }, [drafts, queue, draftKey]);

  // L'aperçu appartient à une copie : il disparaît quand on en change
  const shownPreview = preview?.submissionId === currentId ? preview : null;
  useEffect(() => () => { if (preview?.url) URL.revokeObjectURL(preview.url); }, [preview]);

  const setField = (field, value) => {
    setGradeError(null);
    setDrafts((d) => ({ ...d, [currentId]: { ...formValues(submission, d[currentId]), [field]: value } }));
  };

  const goTo = (target) => {
    if (!target?.submission) return;
    setGradeError(null);
    setFinished(false);
    setCurrentId(target.submission.id);
    gradeInputRef.current?.focus();
  };
  const goSibling = (delta) => goTo(queue[currentIndex + delta]);

  const openFile = async (file) => {
    try {
      setLoadingFile(true);
      try { await downloadFile(file.id); } catch { /* déjà sur l'ordinateur */ }
      const url = await serveFile(file.id);
      const isPdf = file.mimeType?.includes("pdf") || file.filename?.toLowerCase().endsWith(".pdf");
      // SVG, HTML : envoyés en téléchargement (jamais exécutés), donc pas d'aperçu
      const isImage = !isActiveContent(file.mimeType) &&
        (file.mimeType?.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(file.filename || ""));
      setPreview({ url, filename: file.filename, isPdf, isImage, submissionId: currentId });
    } catch (err) {
      notifyError(err, "Le fichier n'a pas pu être ouvert");
    } finally {
      setLoadingFile(false);
    }
  };

  const handleSave = async ({ thenNext }) => {
    const check = parseGrade(values.grade, maxGrade);
    if (check.error) {
      setGradeError(check.error);
      gradeInputRef.current?.focus();
      return;
    }
    try {
      setSaving(true);
      const data = await gradeSubmission(submission.id, { grade: check.value, feedback: values.feedback.trim() });
      changed.current = true;
      const saved = { ...submission, ...(data.submission ?? {}), grade: check.value, feedback: values.feedback.trim(), state: "GRADED" };
      const updated = queue.map((r) => (r.submission?.id === submission.id ? { ...r, submission: saved } : r));
      setQueue(updated);
      setDrafts(({ [submission.id]: _saved, ...rest }) => rest);

      const following = nextToGrade(updated, submission.id);
      if (thenNext && following) {
        toast.success(`Note de ${studentName} enregistrée`, { description: `Copie suivante : ${following.studentName}` });
        goTo(following);
      } else if (!following) {
        toast.success(`Note de ${studentName} enregistrée`, { description: "Toutes les copies sont évaluées." });
        setFinished(true);
      } else {
        toast.success(`Note de ${studentName} enregistrée`, { description: data.message });
      }
    } catch (err) {
      notifyError(err, "La note n'a pas été enregistrée");
    } finally {
      setSaving(false);
    }
  };

  // Quitter sans « Êtes-vous sûr ? » : ce qui n'est pas enregistré reste en brouillon
  const leave = () => {
    if (unsavedCount > 0) {
      toast(unsavedCount === 1 ? "Une correction gardée en brouillon" : `${unsavedCount} corrections gardées en brouillon`, {
        description: "Elles vous attendront à votre retour sur ce devoir.",
      });
    }
    onRetour?.(changed.current);
  };

  // Raccourcis : Ctrl+Entrée enregistre et passe à la suivante, Alt+← / Alt+→ changent de copie
  const shortcuts = useRef();
  shortcuts.current = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      if (!saving) handleSave({ thenNext: true });
    } else if (e.altKey && e.key === "ArrowRight") {
      e.preventDefault();
      goSibling(1);
    } else if (e.altKey && e.key === "ArrowLeft") {
      e.preventDefault();
      goSibling(-1);
    }
  };
  useEffect(() => {
    const onKey = (e) => shortcuts.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const statusLabel = submission?.state === "GRADED" ? "Déjà évalué" : "À évaluer";
  const statusClass = submission?.state === "GRADED"
    ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-200"
    : "bg-primary/15 text-primary";

  return (
    <div className="min-h-screen bg-muted/40 font-sans">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
        {/* Fil d'Ariane */}
        <nav className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground mb-6">
          <button type="button" onClick={leave} className="inline-flex items-center gap-1.5 hover:text-primary transition-colors">
            <ArrowLeft className="w-4 h-4" />
            Retour au devoir
          </button>
          <span className="text-muted-foreground/50">/</span>
          <span className="text-foreground/90 font-medium truncate max-w-[140px] sm:max-w-[240px]">{assignment?.name}</span>
        </nav>

        {/* Avancement de la correction */}
        {queue.length > 1 && (
          <div className="mb-6 rounded-2xl border border-border bg-card p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
              <div className="min-w-[180px] flex-1">
                <p className="text-sm font-medium text-foreground">
                  {progress.done} / {progress.total} copies évaluées
                </p>
                <div
                  className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
                  role="progressbar" aria-label="Avancement de la correction"
                  aria-valuemin={0} aria-valuemax={progress.total} aria-valuenow={progress.done}
                >
                  <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${progress.percent}%` }} />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Hint label="Copie précédente" shortcut="prevCopy">
                  <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-lg"
                    disabled={currentIndex <= 0} onClick={() => goSibling(-1)} aria-label="Copie précédente" aria-keyshortcuts={ariaShortcut("prevCopy")}>
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                </Hint>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" className="h-9 rounded-xl gap-2 tabular-nums">
                      Copie {currentIndex + 1} / {queue.length}
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
                    <DropdownMenuLabel>Aller à une copie</DropdownMenuLabel>
                    {queue.map((r) => (
                      <DropdownMenuItem key={r.submission?.id} onSelect={() => goTo(r)}
                        className={r.submission?.id === currentId ? "bg-accent font-medium" : ""}>
                        <StateDot state={r.submission?.state} dirty={isDirty(r.submission, drafts[r.submission?.id])} />
                        <span className="min-w-0 flex-1 truncate">{r.studentName}</span>
                        {r.submission?.grade != null && (
                          <span className="text-xs tabular-nums text-muted-foreground">{r.submission.grade}</span>
                        )}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Hint label="Copie suivante" shortcut="nextCopy">
                  <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-lg"
                    disabled={currentIndex >= queue.length - 1} onClick={() => goSibling(1)} aria-label="Copie suivante" aria-keyshortcuts={ariaShortcut("nextCopy")}>
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </Hint>
              </div>
            </div>
          </div>
        )}

        {finished && (
          <div role="status" className="mb-6 flex flex-col gap-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 sm:flex-row sm:items-center">
            <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="flex-1">
              <p className="font-semibold text-foreground">Toutes les copies sont évaluées</p>
              <p className="text-sm text-muted-foreground">Les notes partiront vers Moodle à la prochaine synchronisation.</p>
            </div>
            <Button onClick={leave} className="rounded-xl">Retour au devoir</Button>
          </div>
        )}

        {/* En-tête élève */}
        <header className="mb-8 flex items-center gap-3">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-card border border-border flex items-center justify-center shadow-sm">
            <User className="w-5 h-5 text-muted-foreground" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold text-foreground tracking-tight truncate">{studentName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              <span className={`px-2.5 py-0.5 rounded-lg text-xs font-semibold ${statusClass}`}>{statusLabel}</span>
              <span className="inline-flex items-center gap-1.5"><Clock className="w-4 h-4" />Remis le {formatSubmissionDate(submission)}</span>
              {assignment?.course?.title && (
                <span className="inline-flex items-center gap-1.5"><BookOpen className="w-3.5 h-3.5" />{assignment.course.title}</span>
              )}
            </div>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Copie de l'étudiant */}
          <div className="lg:col-span-7 space-y-5">
            <section className="bg-card rounded-2xl border border-border/80 shadow-sm p-6">
              <h2 className="text-sm font-semibold text-foreground mb-4">Travail remis</h2>

              {parsed.body ? (
                <div className="rounded-xl bg-muted/40 border border-border p-5 mb-4">
                  <p className="text-xs font-medium text-muted-foreground mb-2">Réponse</p>
                  <p className="text-foreground leading-relaxed whitespace-pre-wrap text-[15px]">{parsed.body}</p>
                </div>
              ) : null}

              {parsed.remark ? (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-5 mb-4">
                  <p className="text-xs font-medium text-amber-800 dark:text-amber-200 mb-2">Remarque de l&apos;étudiant</p>
                  <p className="text-foreground leading-relaxed whitespace-pre-wrap text-[15px]">{parsed.remark}</p>
                </div>
              ) : null}

              {!parsed.body && !parsed.remark && files.length === 0 && (
                <p className="text-muted-foreground text-sm py-4">Aucun contenu textuel.</p>
              )}

              {files.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-3">Fichiers ({files.length})</p>
                  <ul className="space-y-2 mb-4">
                    {files.map((file) => (
                      <li key={file.id}>
                        <button
                          type="button"
                          disabled={loadingFile}
                          onClick={() => openFile(file)}
                          className={`w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                            shownPreview?.filename === file.filename ? "border-primary/40 bg-primary/10" : "border-border hover:bg-muted/40"
                          }`}
                        >
                          <FileText className="w-4 h-4 text-primary shrink-0" />
                          <span className="text-sm font-medium text-foreground truncate flex-1">{file.filename}</span>
                          {loadingFile && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                        </button>
                      </li>
                    ))}
                  </ul>

                  {shownPreview && (
                    <div className="rounded-xl border border-border overflow-hidden">
                      <p className="text-xs px-4 py-2 bg-muted text-muted-foreground font-medium truncate">{shownPreview.filename}</p>
                      {shownPreview.isImage ? (
                        <img src={shownPreview.url} alt={shownPreview.filename} className="w-full max-h-[60vh] object-contain p-4" />
                      ) : shownPreview.isPdf ? (
                        <iframe src={shownPreview.url} title={shownPreview.filename} className="w-full h-[60vh] sm:h-[520px] border-0" />
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-3 h-40 text-muted-foreground text-sm">
                          Pas d&apos;aperçu pour ce type de fichier.
                          <Button variant="outline" size="sm" onClick={() => window.open(shownPreview.url, "_blank")}>Ouvrir dans le navigateur</Button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Notation */}
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <section className="bg-card rounded-2xl border border-border/80 shadow-sm p-6 space-y-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground mb-1">Notation</h2>
                <p className="text-xs text-muted-foreground">Barème sur {maxGrade} points</p>
              </div>

              <Separator className="bg-muted" />

              <div>
                <label htmlFor="grade-input" className="block text-sm font-medium text-foreground/90 mb-2">Note</label>
                <div className="flex items-center gap-3">
                  <Input
                    id="grade-input"
                    ref={gradeInputRef}
                    inputMode="decimal"
                    autoComplete="off"
                    value={values.grade}
                    onChange={(e) => setField("grade", e.target.value)}
                    aria-invalid={Boolean(gradeError)}
                    aria-describedby={gradeError ? "grade-error" : undefined}
                    className="rounded-xl h-12 text-lg font-semibold text-center max-w-[120px] tabular-nums"
                  />
                  <span className="text-muted-foreground text-sm font-medium">/ {maxGrade}</span>
                </div>
                {gradeError && <p id="grade-error" className="mt-2 text-sm text-destructive">{gradeError}</p>}
                <div className="flex flex-wrap gap-2 mt-3">
                  {[0, maxGrade / 2, maxGrade * 0.75, maxGrade].map((val) => {
                    const label = val % 1 === 0 ? String(val) : val.toFixed(1);
                    return (
                      <button key={val} type="button" onClick={() => setField("grade", label)}
                        className="text-xs px-3 py-1.5 rounded-lg border border-border text-muted-foreground hover:bg-muted/40 transition-colors tabular-nums">
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="feedback-input" className="block text-sm font-medium text-foreground/90 mb-2">Commentaire pour l&apos;étudiant</label>
                <Textarea
                  id="feedback-input"
                  value={values.feedback}
                  onChange={(e) => setField("feedback", e.target.value)}
                  placeholder="Points forts, axes d'amélioration..."
                  className="min-h-[130px] rounded-xl border-border resize-y text-[15px] leading-relaxed"
                />
                {comments.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-2 text-xs text-muted-foreground">Réutiliser un commentaire</p>
                    <div className="flex flex-wrap gap-1.5">
                      {comments.map((text) => (
                        <button
                          key={text}
                          type="button"
                          title={text}
                          aria-label={`Réutiliser : ${text}`}
                          onClick={() => setField("feedback", values.feedback.trim() ? `${values.feedback.trim()}\n${text}` : text)}
                          className="max-w-full truncate rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs text-foreground/80 hover:border-primary/40 hover:bg-primary/5 sm:max-w-[16rem]"
                        >
                          {text}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <Hint label={next ? "Enregistrer et passer à la suivante" : "Enregistrer la note"} shortcut="saveNext" side="top">
                  <Button
                    type="button"
                    onClick={() => handleSave({ thenNext: true })}
                    disabled={saving}
                    aria-keyshortcuts={ariaShortcut("saveNext")}
                    className="w-full h-12 rounded-lg font-semibold shadow-sm"
                  >
                    {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                    {next ? "Enregistrer et passer à la suivante" : "Enregistrer la note"}
                  </Button>
                </Hint>
                {next && (
                  <Button type="button" variant="ghost" onClick={() => handleSave({ thenNext: false })} disabled={saving} className="w-full rounded-xl">
                    Enregistrer sans changer de copie
                  </Button>
                )}
              </div>

              <p className="text-xs text-muted-foreground text-center leading-relaxed">
                {dirty ? <span className="font-medium text-amber-700 dark:text-amber-300">Modifications non enregistrées (gardées en brouillon) · </span> : null}
                {next ? <>Suivante à évaluer : {next.studentName}. </> : null}
                <span className="hidden sm:inline">Survolez un bouton pour voir son raccourci clavier. </span>
                Les notes partent vers Moodle à la prochaine synchronisation.
              </p>
            </section>
          </div>
        </div>
      </div>

    </div>
  );
}
