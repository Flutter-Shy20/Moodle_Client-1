import Hint from "@/components/simple/Hint";
import { isTyping } from "@/utils/shortcuts";
import { DocumentSkeleton } from "@/components/feedback/Skeletons";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";

const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];
// Pages dessinées à l'avance au-dessus et au-dessous de l'écran
const RENDER_MARGIN = "800px 0px";

/** pdf.js, chargé seulement à l'ouverture d'un PDF (gros module) */
async function loadPdfJs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  }
  return pdfjs;
}

/** Une page : un emplacement à la bonne taille, dessiné quand il approche de l'écran */
function PdfPage({ doc, number, width, height, scale, observer, registerSlot }) {
  const slotRef = useRef(null);
  const canvasRef = useRef(null);
  // Sans IntersectionObserver (vieux navigateur, tests) : on dessine tout
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === "undefined");

  useLayoutEffect(() => {
    const slot = slotRef.current;
    registerSlot(number, slot);
    if (!observer) return () => registerSlot(number, null);
    slot.__onVisible = setVisible;
    observer.observe(slot);
    return () => {
      observer.unobserve(slot);
      registerSlot(number, null);
    };
  }, [number, observer, registerSlot]);

  useEffect(() => {
    if (!visible || !doc) return undefined;
    let task = null;
    let cancelled = false;
    doc.getPage(number).then((page) => {
      if (cancelled) return;
      const ratio = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale: scale * ratio });
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      task = page.render({ canvas, viewport });
      task.promise.catch(() => {}); // rendu annulé (zoom, page quittée)
    });
    return () => {
      cancelled = true;
      task?.cancel?.();
    };
  }, [visible, doc, number, scale]);

  return (
    <div
      ref={slotRef}
      data-page={number}
      className="relative mx-auto bg-white shadow-md ring-1 ring-black/5"
      style={{ width, height }}
    >
      <canvas ref={canvasRef} aria-label={`Page ${number}`} className="block h-full w-full" />
      {!visible && <span className="absolute inset-0 grid place-items-center text-xs text-neutral-400">{number}</span>}
    </div>
  );
}

/**
 * Lecteur PDF intégré. Signale la page lue (onPage) et rouvre à `startPage`.
 * `url` : adresse blob du fichier servi par le backend local.
 */
export default function PdfReader({ url, startPage = 1, jump = null, onPage, onError, toolbarStart, toolbarEnd }) {
  const scrollRef = useRef(null);
  const slotsRef = useRef(new Map());
  const resumedRef = useRef(false);
  const [doc, setDoc] = useState(null);
  const [baseSize, setBaseSize] = useState(null); // taille de la page 1 à l'échelle 1
  const [containerWidth, setContainerWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(startPage);
  const [pageInput, setPageInput] = useState(String(startPage));
  const [observer, setObserver] = useState(null);

  // Chargement du document
  useEffect(() => {
    let cancelled = false;
    let loadingTask = null;
    loadPdfJs()
      .then((pdfjs) => {
        if (cancelled) return null;
        loadingTask = pdfjs.getDocument({ url });
        return loadingTask.promise;
      })
      .then(async (pdf) => {
        if (!pdf || cancelled) return;
        const first = await pdf.getPage(1);
        const viewport = first.getViewport({ scale: 1 });
        if (cancelled) return;
        setBaseSize({ width: viewport.width, height: viewport.height });
        setDoc(pdf);
      })
      .catch((error) => { if (!cancelled) onError?.(error); });
    return () => {
      cancelled = true;
      loadingTask?.destroy?.();
    };
  }, [url, onError]);

  // Largeur disponible (adaptée à l'écran, recalculée au redimensionnement)
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const measure = () => setContainerWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pages à dessiner : celles qui approchent de l'écran
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.__onVisible?.(true); }),
      { root: scrollRef.current, rootMargin: RENDER_MARGIN },
    );
    setObserver(io);
    return () => io.disconnect();
  }, []);

  const registerSlot = useCallback((number, el) => {
    if (el) slotsRef.current.set(number, el); else slotsRef.current.delete(number);
  }, []);

  const numPages = doc?.numPages ?? 0;
  // Largeur de page : toute la largeur (moins les marges), au plus 900 px, multipliée par le zoom
  const fitWidth = Math.min(Math.max(containerWidth - 32, 200), 900);
  const scale = baseSize ? (fitWidth / baseSize.width) * zoom : 1;
  const pageWidth = baseSize ? baseSize.width * scale : 0;
  const pageHeight = baseSize ? baseSize.height * scale : 0;

  const scrollToPage = useCallback((number, behavior = "auto") => {
    const slot = slotsRef.current.get(number);
    const el = scrollRef.current;
    if (!slot || !el) return;
    el.scrollTo({ top: slot.offsetTop - 16, behavior });
  }, []);

  // Reprise : une seule fois, quand les emplacements ont leur taille
  useLayoutEffect(() => {
    if (resumedRef.current || !numPages || !pageWidth) return;
    resumedRef.current = true;
    if (startPage > 1) scrollToPage(Math.min(startPage, numPages));
    onPage?.(Math.min(startPage, numPages), numPages);
  }, [numPages, pageWidth, startPage, scrollToPage, onPage]);

  // « Revenir au début » (ou autre saut demandé par la page)
  useEffect(() => {
    if (jump?.page) scrollToPage(jump.page);
  }, [jump, scrollToPage]);

  // Page courante : celle qui occupe le haut de l'écran
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || !numPages) return;
    const mark = el.scrollTop + el.clientHeight * 0.3;
    let current = 1;
    for (const [number, slot] of slotsRef.current) {
      if (slot.offsetTop <= mark && number > current) current = number;
    }
    if (current !== page) {
      setPage(current);
      setPageInput(String(current));
      onPage?.(current, numPages);
    }
  };

  // Garder la même page à l'écran quand on zoome
  const changeZoom = (next) => {
    setZoom(next);
    requestAnimationFrame(() => scrollToPage(page));
  };
  const zoomIndex = ZOOM_STEPS.indexOf(zoom);

  // « + » et « − » zooment (hors saisie), comme indiqué dans l'infobulle des boutons
  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const delta = e.key === "+" || e.key === "=" ? 1 : e.key === "-" || e.key === "−" ? -1 : 0;
      const target = ZOOM_STEPS[zoomIndex + delta];
      if (!delta || target === undefined) return;
      e.preventDefault();
      setZoom(target);
      requestAnimationFrame(() => scrollToPage(page));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [zoomIndex, page, scrollToPage]);

  const goTo = (e) => {
    e.preventDefault();
    const n = Math.min(Math.max(parseInt(pageInput, 10) || 1, 1), numPages || 1);
    setPageInput(String(n));
    scrollToPage(n, "smooth");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2 sm:px-4">
        {toolbarStart}
        <div className="ml-auto flex items-center gap-1.5">
          <form onSubmit={goTo} className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <label htmlFor="pdf-page" className="sr-only">Aller à la page</label>
            <input
              id="pdf-page"
              inputMode="numeric"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/\D/g, ""))}
              onBlur={goTo}
              disabled={!numPages}
              className="h-8 w-12 rounded-md border border-input bg-background text-center text-sm tabular-nums text-foreground"
            />
            <span className="tabular-nums">/ {numPages || "…"}</span>
          </form>
          <div className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <Hint label="Réduire" shortcut="zoomOut">
            <Button
              variant="ghost" size="icon" className="h-8 w-8" aria-label="Dézoomer" aria-keyshortcuts="-"
              disabled={zoomIndex <= 0} onClick={() => changeZoom(ZOOM_STEPS[zoomIndex - 1])}
            >
              <Minus className="h-4 w-4" />
            </Button>
          </Hint>
          <span className="w-11 text-center text-xs tabular-nums text-muted-foreground">{Math.round(zoom * 100)} %</span>
          <Hint label="Agrandir" shortcut="zoomIn">
            <Button
              variant="ghost" size="icon" className="h-8 w-8" aria-label="Zoomer" aria-keyshortcuts="+"
              disabled={zoomIndex >= ZOOM_STEPS.length - 1} onClick={() => changeZoom(ZOOM_STEPS[zoomIndex + 1])}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </Hint>
          {toolbarEnd}
        </div>
      </div>

      <div
        ref={scrollRef}
        onScroll={handleScroll}
        data-testid="pdf-scroll"
        className="relative min-h-0 flex-1 overflow-auto bg-neutral-200/70 dark:bg-neutral-900"
      >
        {!doc ? (
          <DocumentSkeleton label="Ouverture du PDF…" pages={2} />
        ) : (
          <div className="flex flex-col gap-4 px-4 py-4" style={{ minWidth: pageWidth + 32 }}>
            {Array.from({ length: numPages }, (_, i) => (
              <PdfPage
                key={i + 1}
                doc={doc}
                number={i + 1}
                width={pageWidth}
                height={pageHeight}
                scale={scale}
                observer={observer}
                registerSlot={registerSlot}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
