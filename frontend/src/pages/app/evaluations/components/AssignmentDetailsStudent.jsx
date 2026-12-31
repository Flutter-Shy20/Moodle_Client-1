import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { safeHtml } from "@/utils/safeHtml";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft,
  File,
  BookOpen,
  FileText,
  Eye,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { FileUploadZone } from "@/components/upload/FileUploadZone";
import { MAX_UPLOAD_BYTES } from "@/utils/file.utils";
import {
  submitAssignmentComplete,
  saveStudentDraft,
  fetchStudentAssignment,
  getDraftSuccessMessage,
  isStudentSubmitted,
  getStudentSubmissionStatus,
  getStudentStatusHint,
  parseSubmissionText,
  STUDENT_SUBMISSION_STATUS,
} from "@/services/assignments.service";
import { downloadFile, serveFile } from "@/services/files.service";
import { DocumentSplitViewer } from "./DocumentSplitViewer";
import { StudentStatusBadge } from "./StudentStatusBadge";
import { toast } from "sonner";
import { errorText, notifyError } from "@/utils/errors";

function buildContentSnapshot(text, remark, existingFiles, selectedFiles) {
  return JSON.stringify({
    body: text.trim(),
    remark: remark.trim(),
    fileIds: [...existingFiles.map((f) => f.id)].sort((a, b) => a - b),
    pending: selectedFiles.map((f) => `${f.name}:${f.size}`).sort(),
  });
}

export function AssignmentDetailsStudent({ assignment, onRetour, moodleUserId: moodleUserIdProp }) {
  const { user } = useAuth();
  const moodleUserId = moodleUserIdProp ?? user?.moodleUserId;

  const [submissionLive, setSubmissionLive] = useState(assignment.submission);
  const [loadingDraft, setLoadingDraft] = useState(true);
  const assignmentView = { ...assignment, submission: submissionLive };

  const initialParsed = parseSubmissionText(submissionLive?.submissionText || "");
  const [textResponse, setTextResponse] = useState(initialParsed.body);
  const [studentRemark, setStudentRemark] = useState(initialParsed.remark);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [existingFiles, setExistingFiles] = useState(
    () => submissionLive?.submittedFiles || []
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [errorSubmit, setErrorSubmit] = useState(null);
  const [successMessage, setSuccessMessage] = useState(null);
  const [preview, setPreview] = useState(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const lastSavedSnapshot = useRef(
    buildContentSnapshot(initialParsed.body, initialParsed.remark, submissionLive?.submittedFiles || [], [])
  );

  const submissionStatus = getStudentSubmissionStatus(assignmentView);
  const isSubmitted = isStudentSubmitted(assignmentView);
  const isGraded = submissionStatus === STUDENT_SUBMISSION_STATUS.GRADED;
  const isDraft = submissionStatus === STUDENT_SUBMISSION_STATUS.DRAFT;
  const maxGrade = assignment.gradeMax ?? assignment.maxGrade ?? 20;
  const requiresText = Boolean(Number(assignment.requiresText));
  const requiresFile = Boolean(Number(assignment.requiresFile));

  const wordCount = textResponse.trim() ? textResponse.trim().split(/\s+/).length : 0;
  const isWordLimitExceeded = Boolean(
    assignment.wordLimit && wordCount > assignment.wordLimit
  );
  const totalFilesCount = existingFiles.length + selectedFiles.length;
  const isMaxFilesExceeded = Boolean(
    assignment.maxFiles && totalFilesCount > assignment.maxFiles
  );
  const introFiles = assignment.introFiles || [];

  const submittedContent = useMemo(
    () => parseSubmissionText(submissionLive?.submissionText || ""),
    [submissionLive?.submissionText]
  );

  const applySubmissionFromApi = (submission, { keepPendingFiles = false } = {}) => {
    if (!submission) return;
    const merged = {
      ...submission,
      submittedFiles: submission.submittedFiles || [],
    };
    setSubmissionLive(merged);
    setExistingFiles(merged.submittedFiles);
    const parsed = parseSubmissionText(merged.submissionText || "");
    setTextResponse(parsed.body);
    setStudentRemark(parsed.remark);
    const pending = keepPendingFiles ? selectedFiles : [];
    if (!keepPendingFiles) setSelectedFiles([]);
    lastSavedSnapshot.current = buildContentSnapshot(
      parsed.body,
      parsed.remark,
      merged.submittedFiles,
      pending
    );
  };

  const isDirty = useCallback(() => {
    return (
      lastSavedSnapshot.current !==
      buildContentSnapshot(textResponse, studentRemark, existingFiles, selectedFiles)
    );
  }, [textResponse, studentRemark, existingFiles, selectedFiles]);

  const reloadFromServer = useCallback(async () => {
    if (!assignment.course?.id) return null;
    const fresh = await fetchStudentAssignment(assignment.course.id, assignment.id, {
      moodleUserId,
      course: assignment.course,
    });
    if (fresh?.submission) {
      applySubmissionFromApi(fresh.submission);
    } else if (fresh) {
      setSubmissionLive(null);
      setExistingFiles([]);
      lastSavedSnapshot.current = buildContentSnapshot("", "", [], []);
    }
    return fresh;
  }, [assignment.course, assignment.id, moodleUserId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoadingDraft(true);
        await reloadFromServer();
      } catch (err) {
        console.warn("Rechargement brouillon:", err);
      } finally {
        if (!cancelled) setLoadingDraft(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [assignment.id, reloadFromServer]);

  const validateBeforeSave = (forFinalSubmit = false) => {
    const hasTextContent = Boolean(textResponse.trim() || studentRemark.trim());

    if (forFinalSubmit) {
      if (requiresText && !textResponse.trim()) {
        setErrorSubmit("Une réponse textuelle est requise pour remettre le devoir.");
        return false;
      }
      if (requiresFile && totalFilesCount === 0) {
        setErrorSubmit("Au moins un fichier est requis pour remettre le devoir.");
        return false;
      }
      if (!requiresText && !requiresFile && !hasTextContent && totalFilesCount === 0) {
        setErrorSubmit("Ajoutez une réponse, une remarque ou un fichier avant de remettre.");
        return false;
      }
    }

    if (isWordLimitExceeded || isMaxFilesExceeded) {
      setErrorSubmit("Vérifiez les contraintes du devoir.");
      return false;
    }
    return true;
  };

  const handleSaveDraft = async () => {
    if (!validateBeforeSave(false)) return;

    try {
      setIsSavingDraft(true);
      setErrorSubmit(null);
      setSuccessMessage(null);
      const data = await saveStudentDraft(assignment.id, {
        text: textResponse,
        remark: studentRemark,
        files: selectedFiles,
      });
      if (data?.submission) {
        applySubmissionFromApi({
          ...data.submission,
          submittedFiles: data.submission.submittedFiles?.length
            ? data.submission.submittedFiles
            : existingFiles,
        });
      }
      await reloadFromServer();
      const msg = getDraftSuccessMessage();
      setSuccessMessage(msg);
      toast.success("Brouillon enregistré", { description: msg });
    } catch (err) {
      setErrorSubmit(`Le brouillon n'a pas été enregistré. ${errorText(err)}`);
      notifyError(err, "Le brouillon n'a pas été enregistré");
    } finally {
      setIsSavingDraft(false);
    }
  };

  useEffect(() => {
    return () => {
      if (preview?.revoke) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  const closePreview = useCallback(() => {
    if (preview?.revoke) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }, [preview]);

  const openServerFilePreview = async (file) => {
    try {
      setLoadingPreview(true);
      closePreview();
      try {
        await downloadFile(file.id);
      } catch {
        /* déjà en cache possible */
      }
      const url = await serveFile(file.id);
      setPreview({
        url,
        filename: file.filename,
        mimeType: file.mimeType || "",
        revoke: false,
      });
    } catch (err) {
      notifyError(err, "Le fichier n'a pas pu être ouvert");
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleUploadFiles = async (files) => {
    const data = await saveStudentDraft(assignment.id, {
      text: textResponse,
      remark: studentRemark,
      files,
    });
    if (data?.submission) {
      applySubmissionFromApi({
        ...data.submission,
        submittedFiles: data.submission.submittedFiles?.length
          ? data.submission.submittedFiles
          : existingFiles,
      });
    }
    await reloadFromServer();
  };

  const persistDraftIfNeeded = async () => {
    if (isSubmitted || !isDirty()) return true;
    const data = await saveStudentDraft(assignment.id, {
      text: textResponse,
      remark: studentRemark,
      files: selectedFiles,
    });
    if (data?.submission) {
      applySubmissionFromApi({
        ...data.submission,
        submittedFiles: data.submission.submittedFiles?.length
          ? data.submission.submittedFiles
          : existingFiles,
      });
    }
    await reloadFromServer();
    return true;
  };

  const handleBack = async () => {
    if (isSubmitted) {
      onRetour();
      return;
    }
    if (isDirty()) {
      try {
        setIsSavingDraft(true);
        await persistDraftIfNeeded();
        toast.success("Brouillon enregistré", {
          description: "Vos modifications ont été sauvegardées.",
        });
      } catch (err) {
        notifyError(err, "Le brouillon n'a pas été enregistré");
        return;
      } finally {
        setIsSavingDraft(false);
      }
    }
    onRetour();
  };

  const handleSubmit = async () => {
    if (
      !confirm(
        "Confirmer la remise de ce devoir ? Vous ne pourrez plus le modifier après envoi."
      )
    ) {
      return;
    }

    if (!validateBeforeSave(true)) return;

    try {
      setIsSubmitting(true);
      setErrorSubmit(null);
      setSuccessMessage(null);
      const data = await submitAssignmentComplete(assignment.id, {
        text: textResponse,
        remark: studentRemark,
        files: selectedFiles,
      });
      const msg = data.message;
      toast.success("Devoir remis", { description: msg });
      onRetour();
    } catch (err) {
      setErrorSubmit(`Le devoir n'a pas été remis. ${errorText(err)}`);
      notifyError(err, "Le devoir n'a pas été remis");
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDueDate = () => {
    if (!assignment.dueDate) return "Pas de date limite";
    return new Date(assignment.dueDate * 1000).toLocaleString("fr-FR", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const maxFileSizeMb = Math.round((assignment.maxFileSize || MAX_UPLOAD_BYTES) / 1024 / 1024);

  const detailContent = (
    <>
      <div className="mb-6">
        <button
          type="button"
          onClick={handleBack}
          disabled={isSavingDraft || isSubmitting}
          className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary transition-colors mb-4 disabled:opacity-50"
        >
          <ArrowLeft className="w-4 h-4" /> Retour
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
          {assignment.name}
        </h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <p className="text-muted-foreground">{assignment.course?.title}</p>
          <StudentStatusBadge assignment={assignmentView} />
        </div>
      </div>

      <div className={preview ? "space-y-4" : "grid grid-cols-1 xl:grid-cols-3 gap-6"}>
        <div className={preview ? "space-y-4" : "xl:col-span-2 space-y-5"}>
          <div className="bg-card rounded-2xl border border-border p-4 sm:p-6 shadow-sm">
            <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-4">
              Consignes
            </h2>
            <div
              className="rich-text text-sm text-foreground/90"
              dangerouslySetInnerHTML={{
                  __html: safeHtml(assignment.intro || assignment.activity || "Aucune consigne définie."),
                }}
            />

            {introFiles.length > 0 && (
              <div className="mt-5 pt-4 border-t border-border">
                <p className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-3">
                  Documents du professeur
                </p>
                <ul className="space-y-2">
                  {introFiles.map((file) => (
                    <li key={file.id}>
                      <button
                        type="button"
                        disabled={loadingPreview}
                        onClick={() => openServerFilePreview(file)}
                        className="w-full flex items-center gap-3 rounded-xl border border-border px-4 py-3 text-left hover:bg-primary/10 hover:border-primary/30 transition-colors"
                      >
                        <FileText className="w-4 h-4 text-primary shrink-0" />
                        <span className="text-sm font-medium text-foreground truncate flex-1">
                          {file.filename}
                        </span>
                        <Eye className="w-4 h-4 text-muted-foreground shrink-0" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {!isSubmitted ? (
            <div className="bg-card rounded-2xl border border-primary/20 p-6 shadow-sm">
              <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-4">
                Votre remise
              </h2>

              {(requiresText || requiresFile) && (
                <div className="mb-5 p-3 rounded-xl bg-muted/40 text-xs text-muted-foreground space-y-1">
                  {requiresText && (
                    <p>
                      Texte requis
                      {assignment.wordLimit ? ` — max ${assignment.wordLimit} mots` : ""}
                    </p>
                  )}
                  {requiresFile && (
                    <p>
                      Fichier(s) requis
                      {assignment.maxFiles ? ` — max ${assignment.maxFiles} fichier(s)` : ""}
                      {` — max ${maxFileSizeMb} Mo par fichier`}
                    </p>
                  )}
                </div>
              )}

              {isDraft && (
                <div className="mb-4 p-3 rounded-xl bg-amber-500/10 text-amber-800 dark:text-amber-200 text-sm border border-amber-500/25">
                  {getStudentStatusHint(STUDENT_SUBMISSION_STATUS.DRAFT)}
                </div>
              )}

              {loadingDraft && (
                <div className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Chargement de votre brouillon...
                </div>
              )}

              {successMessage && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 text-emerald-800 dark:text-emerald-200 text-sm border border-emerald-500/25">
                  {successMessage}
                </div>
              )}

              {errorSubmit && (
                <div className="mb-4 p-3 rounded-xl bg-red-500/10 text-red-800 dark:text-red-200 text-sm border border-red-500/25">
                  {errorSubmit}
                </div>
              )}

              {(requiresText || !requiresFile) && (
                <div className="mb-5">
                  <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                    Réponse textuelle
                    {requiresText && <span className="text-red-600 dark:text-red-400 ml-1">*</span>}
                  </label>
                  <Textarea
                    placeholder="Saisissez votre réponse..."
                    className="min-h-[140px] rounded-xl border-border"
                    value={textResponse}
                    onChange={(e) => setTextResponse(e.target.value)}
                  />
                  {assignment.wordLimit && (
                    <p
                      className={`text-xs mt-1.5 ${
                        isWordLimitExceeded ? "text-red-600 dark:text-red-400 font-semibold" : "text-muted-foreground"
                      }`}
                    >
                      {wordCount} / {assignment.wordLimit} mots
                    </p>
                  )}
                </div>
              )}

              <div className="mb-5">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                  Remarque pour l&apos;enseignant
                  <span className="text-muted-foreground font-normal normal-case ml-1">(optionnel)</span>
                </label>
                <Textarea
                  placeholder="Ex. : précision sur un point du devoir, difficulté rencontrée..."
                  className="min-h-[80px] rounded-xl border-border text-sm"
                  value={studentRemark}
                  onChange={(e) => setStudentRemark(e.target.value)}
                  maxLength={2000}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Cette note sera transmise à l&apos;enseignant avec votre devoir.
                </p>
              </div>

              <div className="mb-6">
                <label className="block text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">
                  Fichiers
                  {requiresFile && <span className="text-red-600 dark:text-red-400 ml-1">*</span>}
                  {!requiresFile && (
                    <span className="text-muted-foreground font-normal normal-case ml-1">(optionnel)</span>
                  )}
                </label>

                  {existingFiles.length > 0 && (
                    <ul className="mb-3 space-y-2">
                      {existingFiles.map((file) => (
                        <li key={file.id}>
                          <button
                            type="button"
                            onClick={() => openServerFilePreview(file)}
                            className="w-full flex items-center gap-3 rounded-xl border border-border px-4 py-2.5 text-left hover:bg-muted/40"
                          >
                            <File className="w-4 h-4 text-muted-foreground" />
                            <span className="text-sm truncate flex-1">{file.filename}</span>
                            <Eye className="w-4 h-4 text-muted-foreground" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <FileUploadZone
                    multiple
                    disabled={loadingDraft || isSavingDraft}
                    maxFileSize={assignment.maxFileSize || MAX_UPLOAD_BYTES}
                    maxFiles={assignment.maxFiles || undefined}
                    currentFileCount={existingFiles.length}
                    title="Glissez vos fichiers ici ou cliquez pour parcourir"
                    hint={`PDF, DOC, images, vidéos — max ${maxFileSizeMb} Mo par fichier`}
                    onUpload={handleUploadFiles}
                  />

                  {isMaxFilesExceeded && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-2 font-medium">
                      Maximum {assignment.maxFiles} fichier(s) autorisé(s).
                    </p>
                  )}
                </div>

              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleSaveDraft}
                  disabled={
                    isSavingDraft ||
                    isSubmitting ||
                    isWordLimitExceeded ||
                    isMaxFilesExceeded
                  }
                  className="rounded-xl h-12 font-semibold border-border"
                >
                  {isSavingDraft ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Enregistrement...
                    </>
                  ) : (
                    "Enregistrer le brouillon"
                  )}
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={
                    isSubmitting ||
                    isSavingDraft ||
                    isWordLimitExceeded ||
                    isMaxFilesExceeded
                  }
                  className="rounded-xl h-12 font-bold bg-primary hover:bg-primary/90"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Remise en cours...
                    </>
                  ) : (
                    "Remettre le devoir"
                  )}
                </Button>
              </div>
            </div>
          ) : (
            <div
              className={`rounded-2xl border p-6 ${
                isGraded
                  ? "bg-emerald-500/10 border-emerald-500/25"
                  : "bg-blue-500/10 border-blue-500/25"
              }`}
            >
              <h2 className="text-sm font-bold text-foreground mb-2">
                {isGraded ? "Devoir corrigé" : "Devoir remis"}
              </h2>
              <p className={`text-sm ${isGraded ? "text-emerald-800 dark:text-emerald-200" : "text-blue-800 dark:text-blue-200"}`}>
                {isGraded
                  ? "Votre enseignant a publié une note et un commentaire."
                  : "Votre travail a été transmis. Vous serez notifié après correction."}
              </p>
              {submittedContent.body && (
                <div className="mt-4 p-4 bg-card rounded-xl border border-emerald-500/25">
                  <p className="text-xs font-bold text-muted-foreground uppercase mb-2">Votre réponse</p>
                  <p className="text-sm text-foreground/90 whitespace-pre-wrap">{submittedContent.body}</p>
                </div>
              )}
              {submittedContent.remark && (
                <div className="mt-3 p-4 bg-card rounded-xl border border-emerald-500/25">
                  <p className="text-xs font-bold text-muted-foreground uppercase mb-2">Votre remarque</p>
                  <p className="text-sm text-foreground/90 whitespace-pre-wrap">{submittedContent.remark}</p>
                </div>
              )}
              {existingFiles.length > 0 && (
                <ul className="mt-4 space-y-2">
                  {existingFiles.map((file) => (
                    <li key={file.id}>
                      <button
                        type="button"
                        onClick={() => openServerFilePreview(file)}
                        className="w-full flex items-center gap-3 rounded-xl bg-card border border-emerald-500/25 px-4 py-2.5 text-left hover:bg-emerald-500/10"
                      >
                        <File className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-sm truncate">{file.filename}</span>
                        <Eye className="w-4 h-4 text-muted-foreground ml-auto" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {submissionLive?.grade != null && (
                <div className="mt-4 p-4 bg-card rounded-xl border border-emerald-500/25 flex justify-between items-center">
                  <span className="font-semibold text-muted-foreground">Note</span>
                  <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {submissionLive.grade} / {maxGrade}
                  </span>
                </div>
              )}
              {submissionLive?.feedback && (
                <div className="mt-4 p-4 bg-card rounded-xl border border-emerald-500/25">
                  <p className="text-xs font-bold text-muted-foreground uppercase mb-1">
                    Commentaire de l&apos;enseignant
                  </p>
                  <p className="text-sm text-foreground/90 whitespace-pre-wrap">
                    {submissionLive.feedback}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className={`space-y-5 ${preview ? "hidden lg:block" : ""}`}>
          <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
            <h2 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-4">
              Informations
            </h2>
            <div className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase mb-1">Statut</p>
                <StudentStatusBadge assignment={assignmentView} showGrade={isGraded} />
                <p className="text-xs text-muted-foreground mt-2">{getStudentStatusHint(submissionStatus)}</p>
              </div>
              <Separator />
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase mb-1">Échéance</p>
                <p className="font-semibold text-foreground">{formatDueDate()}</p>
              </div>
              <Separator />
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase mb-1">Cours</p>
                <div className="flex items-center gap-2">
                  <BookOpen className="w-3.5 h-3.5 text-muted-foreground" />
                  <p className="font-semibold text-foreground">{assignment.course?.title}</p>
                </div>
              </div>
              <Separator />
              <div>
                <p className="text-xs font-bold text-muted-foreground uppercase mb-1">Note max</p>
                <p className="font-semibold text-foreground">{maxGrade} pts</p>
              </div>
            </div>
          </div>

          {assignment.submission?.sync_status === "CONFLICT" && (
            <div className="bg-amber-500/10 border border-amber-500/25 rounded-2xl p-4 flex gap-3">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
                Une version plus récente existe sur le serveur. La version officielle a été
                conservée.
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );

  return (
    <DocumentSplitViewer preview={preview} onClose={closePreview}>
      {detailContent}
    </DocumentSplitViewer>
  );
}
