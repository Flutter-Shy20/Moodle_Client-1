import { DocumentSkeleton } from "@/components/feedback/Skeletons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Download, ExternalLink, FileText, Loader2, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import ErrorState from "@/components/feedback/ErrorState";
import PdfReader from "@/components/reader/PdfReader";
import VideoReader from "@/components/reader/VideoReader";
import { useOpenFile } from "@/hooks/useOpenFile";
import { PATHS } from "@/router/paths";
import { downloadFile, serveFile } from "@/services/files.service";
import { getReading, saveReading } from "@/services/reading.service";
import { fileKind, formatDuration, resumePoint } from "@/utils/reading";
import { describeError } from "@/utils/errors";

// Au plus un enregistrement toutes les 2 s pendant la lecture
const SAVE_EVERY_MS = 2000;

/** Enregistre la position sans inonder le backend, et la dernière au départ */
function usePositionSaver(fileId) {
  const latest = useRef(null);
  const saved = useRef(null);
  const timer = useRef(null);

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = null;
    const p = latest.current;
    if (!p || (saved.current && saved.current.position === p.position && saved.current.total === p.total)) return;
    saved.current = p;
    saveReading(fileId, p).catch(() => { saved.current = null; });
  }, [fileId]);

  const push = useCallback((position, total) => {
    latest.current = { position, total: total || undefined };
    if (!timer.current) timer.current = setTimeout(flush, SAVE_EVERY_MS);
  }, [flush]);

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  return push;
}

export default function Reader() {
  const { fileId } = useParams();
  const navigate = useNavigate();
  const openFile = useOpenFile();
  const [reading, setReading] = useState(null);
  const [error, setError] = useState(null);
  const [url, setUrl] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [resumeShown, setResumeShown] = useState(true);
  const [jump, setJump] = useState(null);
  const savePosition = usePositionSaver(fileId);

  // Fichier et position enregistrée
  useEffect(() => {
    let cancelled = false;
    getReading(fileId)
      .then((r) => { if (!cancelled) { setReading(r); setError(null); } })
      .catch((e) => { if (!cancelled) setError(e); });
    return () => { cancelled = true; };
  }, [fileId, reloadKey]);

  const kind = reading ? fileKind(reading) : null;
  const canRead = reading?.downloaded && (kind === "pdf" || kind === "video");

  // Contenu du fichier, servi par le backend local (déchiffré, marche hors ligne)
  useEffect(() => {
    if (!canRead) return undefined;
    let cancelled = false;
    let blobUrl = null;
    serveFile(reading.fileId)
      .then((u) => {
        blobUrl = u;
        if (cancelled) URL.revokeObjectURL(u); else setUrl(u);
      })
      .catch((e) => { if (!cancelled) setError(e); });
    return () => {
      cancelled = true;
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [canRead, reading?.fileId]);

  const goBack = () => {
    if ((window.history.state?.idx ?? 0) > 0) navigate(-1);
    else navigate(reading?.courseId ? PATHS.app.courseDetail(reading.courseId) : PATHS.app.mediatheque);
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadFile(reading.fileId);
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error("Le fichier n'a pas pu être téléchargé", { description: describeError(e).reason });
    } finally {
      setDownloading(false);
    }
  };

  const handleBrowser = () =>
    openFile({ ...reading, id: reading.fileId, forceBrowser: true }).catch((e) =>
      toast.error("Le fichier n'a pas pu être ouvert", { description: describeError(e).reason }),
    );

  const handlePdfError = useCallback((e) => setError(e), []);
  const handlePdfPage = useCallback((page, total) => savePosition(page, total), [savePosition]);

  const resume = reading ? resumePoint(kind, reading.position, reading.total) : null;
  const resumeText = resume == null ? null
    : kind === "pdf" ? `Reprise à la page ${resume}` : `Reprise à ${formatDuration(resume)}`;

  const backButton = (
    <Button variant="ghost" size="sm" onClick={goBack} className="-ml-1 shrink-0">
      <ArrowLeft className="h-4 w-4 sm:mr-1.5" />
      <span className="hidden sm:inline">Retour</span>
    </Button>
  );
  const title = (
    <div className="min-w-0">
      <h1 className="truncate text-sm font-semibold text-foreground sm:text-base">{reading?.filename ?? "Fichier"}</h1>
      {reading?.courseTitle && <p className="truncate text-xs text-muted-foreground">{reading.courseTitle}</p>}
    </div>
  );
  const browserButton = (
    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleBrowser} aria-label="Ouvrir dans le navigateur" title="Ouvrir dans le navigateur">
      <ExternalLink className="h-4 w-4" />
    </Button>
  );

  const resumeBar = resumeText && resumeShown && url && (
    <div role="status" className="flex items-center gap-3 border-b border-primary/20 bg-primary/10 px-4 py-2 text-sm text-foreground">
      <RotateCcw className="h-4 w-4 shrink-0 text-primary" />
      <span className="min-w-0 flex-1 truncate">{resumeText}</span>
      <button
        type="button"
        className="shrink-0 font-medium text-primary underline-offset-2 hover:underline"
        onClick={() => { setJump(kind === "pdf" ? { page: 1, at: Date.now() } : { time: 0, at: Date.now() }); setResumeShown(false); }}
      >
        Revenir au début
      </button>
      <button type="button" aria-label="Fermer" className="shrink-0 rounded p-0.5 text-muted-foreground hover:text-foreground" onClick={() => setResumeShown(false)}>
        <X className="h-4 w-4" />
      </button>
    </div>
  );

  const shell = "flex h-[calc(100dvh-4rem)] flex-col bg-background";

  if (error) {
    return (
      <div className={shell}>
        <div className="flex items-center gap-2 border-b border-border bg-card px-3 py-2">{backButton}</div>
        <ErrorState error={error} title="Le fichier n'a pas pu être ouvert" onRetry={() => { setError(null); setReloadKey((k) => k + 1); }} />
      </div>
    );
  }

  if (!reading || (canRead && !url)) {
    return (
      <div className={shell}>
        <div className="flex items-center gap-2 border-b border-border bg-card px-3 py-2">{backButton}</div>
        <div className="min-h-0 flex-1 overflow-hidden bg-muted/50">
          <DocumentSkeleton label="Ouverture du fichier…" />
        </div>
      </div>
    );
  }

  if (!canRead) {
    const notDownloaded = !reading.downloaded;
    return (
      <div className={shell}>
        <div className="flex items-center gap-2 border-b border-border bg-card px-3 py-2">{backButton}{title}</div>
        <div className="mx-auto flex max-w-sm flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><FileText className="h-7 w-7" /></span>
          <p className="text-sm text-muted-foreground">
            {notDownloaded
              ? "Ce fichier n'est pas encore sur cet ordinateur. Téléchargez-le pour le lire, même hors ligne."
              : "Ce type de fichier s'ouvre dans le navigateur."}
          </p>
          {notDownloaded ? (
            <Button onClick={handleDownload} disabled={downloading}>
              {downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Télécharger pour lire
            </Button>
          ) : (
            <Button onClick={handleBrowser}><ExternalLink className="mr-2 h-4 w-4" />Ouvrir dans le navigateur</Button>
          )}
        </div>
      </div>
    );
  }

  if (kind === "pdf") {
    return (
      <div className={shell}>
        {resumeBar}
        <div className="min-h-0 flex-1">
          <PdfReader
            url={url}
            startPage={resume ?? 1}
            jump={jump}
            onPage={handlePdfPage}
            onError={handlePdfError}
            toolbarStart={<>{backButton}{title}</>}
            toolbarEnd={browserButton}
          />
        </div>
      </div>
    );
  }

  return (
    <div className={`${shell} bg-neutral-950`}>
      <div className="flex items-center gap-2 border-b border-border bg-card px-3 py-2">
        {backButton}{title}<div className="ml-auto">{browserButton}</div>
      </div>
      {resumeBar}
      <VideoReader url={url} startAt={resume} jump={jump} onPosition={savePosition} />
    </div>
  );
}
