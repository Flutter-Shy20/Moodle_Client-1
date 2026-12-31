import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { toast } from "sonner";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  Info,
  Layers,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Folder,
  ClipboardList,
  ExternalLink,
  UserPlus,
  Plus,
  CheckCircle,
  FileText,
  FileEdit,
  Loader2,
  CloudDownload,
  MessagesSquare,
} from "lucide-react";
import apiClient from "@/client/apiClient";
import { stripHtml } from "@/services/assignments.service";
import CourseForums from "@/components/forums/CourseForums";
import { formatSectionsForUI, enrollCourseOnline, createSection, getParticipantsByCourse } from "@/services/courses.service.js";
import { downloadFile, getAllLocalFiles } from "@/services/files.service.js";
import FolderView from "./FolderView.jsx";
import RessourcesActicityModal from "@/components/courses/RessourcesActicityModal.jsx";
import CourseGradebook from "@/components/courses/CourseGradebook.jsx";
import ParticipantsList from "@/components/courses/ParticipantsList.jsx";
import { CompletionToggle } from "@/components/courses/CompletionToggle.jsx";
import CourseProgressCard from "@/components/courses/CourseProgressCard.jsx";
import { CourseCompletionContext } from "@/components/courses/courseCompletion";
import { setModuleCompletion } from "@/services/completion.service";
import { completionMode, completionsFromSections, computeProgress } from "@/utils/progress";
import { useAuth } from "@/hooks/useAuth";
import { useOpenFile } from "@/hooks/useOpenFile";
import { useUserRole } from "@/hooks/useUserRole";
import { userRole, isStaffRole } from "@/services/user.service";
import { ENDPOINTS } from "@/config/endpoints";
import { loadDownloadedFiles, saveDownloadedFiles } from "@/utils/downloads";
import ErrorState from "@/components/feedback/ErrorState";
import { notifyError } from "@/utils/errors";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/layout/PageHeader";
import NoteEditor from "@/components/notes/NoteEditor";
import { NoteButton, NotePreview } from "@/components/notes/NoteButton";
import { CourseNotesContext } from "@/components/notes/courseNotes";
import { listNotes } from "@/services/notes.service";
import { openExternalLink } from "@/utils/links";

// ─── Icône colorée selon le type de ressource ─────────────────────────────────
function ContentIcon({ type, isDownloaded }) {
  if (type === 'file') {
    if (isDownloaded) {
      return (
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <CheckCircle className="w-4 h-4" />
        </div>
      );
    }
    return (
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-blue-500/10 text-blue-600 dark:text-blue-400">
        <FileText className="w-4 h-4" />
      </div>
    );
  }

  const config = {
    folder: { icon: Folder, bg: "bg-amber-500/10", text: "text-amber-600 dark:text-amber-400" },
    link: { icon: ExternalLink, bg: "bg-purple-500/10", text: "text-purple-600 dark:text-purple-400" },
    assign: { icon: FileEdit, bg: "bg-orange-500/10", text: "text-orange-600 dark:text-orange-400" },
    forum: { icon: MessagesSquare, bg: "bg-sky-500/10", text: "text-sky-600 dark:text-sky-400" },
  };

  const { icon: Icon, bg, text } = config[type] ?? { icon: Folder, bg: "bg-muted", text: "text-muted-foreground" };

  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${bg} ${text}`}>
      <Icon className="w-4 h-4" />
    </div>
  );
}

// ─── Élément de contenu avec ses boutons d'action ─────────────────────────────
function ContentItem({ item, onFolderClick, onFileDownload, onFileOpen, downloadedFiles = new Set() }) {
  const [isDownloading, setIsDownloading] = useState(false);
  const { role } = useUserRole();
  const isTeacher = isStaffRole(role);
  const navigate = useNavigate();

  const handleFileAction = async (e) => {
    e.stopPropagation();
    setIsDownloading(true);
    try {
      const fileId = item.fileData?.id || item.resourceId;
      if (!fileId) {
        toast.error("Fichier introuvable : resynchronisez le cours.");
        return;
      }

      if (downloadedFiles.has(fileId)) {
        await onFileOpen(fileId, item.fileData?.filename, item.fileData?.mimeType);
      } else {
        await onFileDownload(fileId);
      }
    } catch (error) {
      notifyError(error, "Le fichier n'est pas accessible");
    } finally {
      setIsDownloading(false);
    }
  };

  const handleLinkClick = (e) => {
    if (item.url) {
      e.stopPropagation();
      if (!openExternalLink(item.url)) toast.error("Ce lien n'est pas valide : il n'a pas été ouvert.");
    }
  };

  const fileId = item.fileData?.id || item.resourceId;
  const isFileDownloadedState = fileId ? downloadedFiles.has(fileId) : false;

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 px-2 sm:px-4 hover:bg-muted/40 transition-colors rounded-lg group gap-3">
      <div className="flex items-start sm:items-center gap-3 flex-1 min-w-0">
        <ContentIcon type={item.type} isDownloaded={isFileDownloadedState && item.type === 'file'} />
        <div className="min-w-0 flex-1">
          {item.type === 'link' ? (
            <button
              onClick={handleLinkClick}
              className="text-[15px] font-semibold text-foreground hover:text-primary transition-colors text-left font-sans break-words">
              <span className="group-hover:underline">{item.nom}</span>
              <ExternalLink className="w-3.5 h-3.5 inline ml-1.5 opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          ) : (
            <p className="text-[15px] font-semibold text-foreground font-sans break-words">
              {item.nom}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 mt-1">
            <p className="text-xs font-medium text-muted-foreground">{item.detail}</p>
            {item.type === 'assign' && (
              <Badge variant="secondary" className="text-xs h-5 px-1.5 font-semibold bg-warning/15 text-warning border-none">
                À rendre
              </Badge>
            )}
            {item.type === 'file' && isFileDownloadedState && (
              <Badge variant="secondary" className="text-xs h-5 px-1.5 font-semibold bg-success/15 text-success border-none">
                Disponible hors ligne
              </Badge>
            )}
          </div>
          <NotePreview item={item} />
        </div>
      </div>

      <div className="flex-shrink-0 flex items-center justify-end gap-1.5">
        <CompletionToggle item={item} />
        <NoteButton item={item} />
        {item.type === 'file' && (
          <Button
            onClick={handleFileAction}
            size="sm"
            variant={isFileDownloadedState ? "outline" : "default"}
            disabled={isDownloading}
            className="text-xs shadow-sm h-8"
          >
            {isDownloading ? (
              <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> En cours...</>
            ) : isFileDownloadedState ? (
              <><Eye className="w-3.5 h-3.5 mr-1.5" /> Ouvrir</>
            ) : (
              <><CloudDownload className="w-3.5 h-3.5 mr-1.5" /> Télécharger</>
            )}
          </Button>
        )}

        {item.type === 'folder' && (
          <Button onClick={(e) => { e.stopPropagation(); onFolderClick(item); }} size="sm" variant="outline" className="text-xs h-8 bg-card border-border text-foreground/90">
            <Folder className="w-3.5 h-3.5 mr-1.5" /> Ouvrir
          </Button>
        )}

        {item.type === 'forum' && (
          <Button onClick={(e) => { e.stopPropagation(); navigate(PATHS.app.forum(item.forumId)); }} size="sm" variant="outline" className="text-xs h-8 bg-card border-border text-foreground/90">
            <MessagesSquare className="w-3.5 h-3.5 mr-1.5" /> Ouvrir
          </Button>
        )}

        {item.type === 'assign' && (
          <Button onClick={(e) => { e.stopPropagation(); navigate(item.assignmentData?.id ? PATHS.app.assignmentDetail(item.assignmentData.id) : PATHS.app.assignment); }} size="sm" className="text-xs h-8 bg-foreground text-background hover:bg-foreground/90">
            {isTeacher ? "Soumissions" : "Ma remise"}
          </Button>
        )}
      </div>
    </div>
  );
}

// ─── Section dépliable ────────────────────────────────────────────────────────
function CourseSection({ section, courseId, onFolderClick, onFileDownload, onFileOpen, downloadedFiles = new Set(), onModuleAdded }) {
  const [open, setOpen] = useState(true);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const { role } = useUserRole();
  const isTeacher = isStaffRole(role);

  return (
    <div className="border border-border shadow-sm rounded-xl overflow-hidden bg-card">
      <div className="flex items-center gap-2 pr-3 sm:pr-4 hover:bg-muted/40 transition-colors">
        <button
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="flex-1 min-w-0 px-4 sm:px-6 py-4 flex items-center justify-between gap-2 text-left group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-primary/10 text-primary group-data-[state=open]:bg-card group-data-[state=open]:shadow-sm transition-all">
              <Layers className="w-4 h-4" />
            </div>
            <span className="text-base font-bold text-foreground truncate">{section.titre}</span>
          </div>
          {open
            ? <ChevronUp className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
        </button>

        {/* Enseignant : ajout d'un devoir, fichier, dossier ou lien, visible directement sur la section */}
        {isTeacher && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setIsActivityModalOpen(true)}
            className="flex-shrink-0 gap-1.5 border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
            title="Ajouter un devoir, un fichier, un dossier ou un lien à cette section"
            aria-label="Ajouter un élément à cette section"
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">Ajouter</span>
          </Button>
        )}
      </div>

      {/* Corps */}
      {open && (
        <div className="px-2 sm:px-4 pb-3 pt-1 border-t border-border">
          <div className="flex flex-col divide-y divide-border">
            {section.items.length === 0 && (
              <p className="py-4 px-2 text-sm text-muted-foreground">Cette section est vide pour le moment.</p>
            )}
            {section.items.map((item, i) => (
              <ContentItem
                key={i}
                item={item}
                onFolderClick={onFolderClick}
                onFileDownload={onFileDownload}
                onFileOpen={onFileOpen}
                downloadedFiles={downloadedFiles}
              />
            ))}
          </div>
        </div>
      )}

      {/* Modal d'ajout d'activité/ressource */}
      <RessourcesActicityModal
        open={isActivityModalOpen}
        onOpenChange={setIsActivityModalOpen}
        courseId={courseId}
        sectionId={section.id}
        onModuleAdded={onModuleAdded}
      />
    </div>
  );
}


function NavItem({ label, active, onClick, isDetails }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium
        transition-all text-left
        ${active
          ? "bg-primary/10 text-primary"
          : "text-muted-foreground hover:bg-primary/10 hover:text-primary"
        }`}
    >
      {isDetails
        ? <Info className={`w-3.5 h-3.5 flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
        : <Layers className={`w-3.5 h-3.5 flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
      }
      {label}
    </button>
  );
}

// ─── VUE : Détail d'un cours ──────────────────────────────────────────────────
const COURSE_TABS = ["cours", "participants", "notes", "forums"];

export default function CourseDetail({ cours = defaultCours, onRetour }) {
  const [activeNav, setActiveNav] = useState("details");
  // Onglet dans l'adresse (?tab=forums) : actualiser ou revenir en arrière rouvre le même onglet
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = COURSE_TABS.includes(searchParams.get("tab")) ? searchParams.get("tab") : "cours";
  const setTab = (value) =>
    setSearchParams((p) => {
      const next = new URLSearchParams(p);
      if (value === "cours") next.delete("tab"); else next.set("tab", value);
      return next;
    }, { replace: true });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [coursData, setCoursData] = useState(cours);
  const [sections, setSections] = useState([]);
  const [grades, setGrades] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [downloadedFiles, setDownloadedFiles] = useState(loadDownloadedFiles);
  const [selectedFolder, setSelectedFolder] = useState(null);
  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [isEnrolling, setIsEnrolling] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [newSectionName, setNewSectionName] = useState("");
  const [isCreatingSection, setIsCreatingSection] = useState(false);
  const { role: currentRole } = useUserRole();
  const { user } = useAuth();
  const openFile = useOpenFile();

  // Notes personnelles du cours (une par ressource), gardées sur cet ordinateur
  const [notes, setNotes] = useState([]);
  const [noteTarget, setNoteTarget] = useState(null);

  // Cases « Terminé » cochées depuis l'ouverture du cours (par-dessus ce qu'a renvoyé le backend)
  const [completionOverrides, setCompletionOverrides] = useState(() => new Map());

  // Refs pour le scroll vers chaque section
  const detailsRef = useRef(null);
  const sectionRefs = useRef({});

  // ─── Gestion du téléchargement des fichiers ─────────────────────────────────
  const handleFileDownload = async (fileId) => {
    try {
      await downloadFile(fileId);
      setDownloadedFiles(prev => new Set([...prev, fileId]));
      toast.success("Fichier disponible hors ligne");
    } catch (error) {
      console.error("Erreur lors du téléchargement:", error);
      throw error;
    }
  };

  // PDF et vidéos : lecteur intégré qui reprend là où l'on s'était arrêté ; le reste : navigateur
  const handleFileOpen = (fileId, fileName = null, mimeType = null) =>
    openFile({ id: fileId, filename: fileName, mimeType });


  // ─── Gestion de l'inscription au cours ─────────────────────────────────────
  const handleEnrollClick = () => {
    setIsEnrollModalOpen(true);
  };

  const handleEnrollConfirm = async () => {
    try {
      setIsEnrolling(true);
      const serverId = coursData.serverId || coursData.id;

      if (!serverId) {
        toast.error("Ce cours n'est pas relié au serveur Moodle : inscription impossible.");
        return;
      }

      await enrollCourseOnline(serverId);

      setIsEnrollModalOpen(false);
      setIsSuccessModalOpen(true);

      // Recharger les données pour mettre à jour l'état
      loadCourseData();
    } catch (error) {
      console.error("Erreur lors de l'inscription:", error);
      notifyError(error, "L'inscription n'a pas abouti");
    } finally {
      setIsEnrolling(false);
    }
  };

  // ─── Gestion de la création de section ─────────────────────────────────────
  // Enseignants et administrateurs, sur un cours de la base locale (pas le catalogue).
  const handleAddSectionClick = () => {
    setIsSectionModalOpen(true);
    setNewSectionName("");
  };

  const handleCreateSection = async () => {
    if (!newSectionName.trim()) {
      toast.error("Veuillez entrer un nom pour la section");
      return;
    }

    try {
      setIsCreatingSection(true);
      // POST /courses/:id/sections attend l'id LOCAL du cours (jamais l'id Moodle)
      const courseId = coursData.id;

      if (!courseId) {
        toast.error("Cours introuvable : rechargez la page.");
        return;
      }

      await createSection(courseId, newSectionName.trim());

      setIsSectionModalOpen(false);
      setNewSectionName("");

      // Recharger les sections
      const sectionsResponse = await apiClient.get(ENDPOINTS.courses.sections(courseId));
      const backendSections = sectionsResponse.sections || [];
      const transformedSections = formatSectionsForUI(backendSections);
      setSections(transformedSections);
      setCompletionOverrides(new Map());
      toast.success("Section créée");
    } catch (error) {
      console.error("Erreur lors de la création de la section:", error);
      notifyError(error, "La section n'a pas pu être créée");
    } finally {
      setIsCreatingSection(false);
    }
  };

  const handleSectionNameKeyDown = (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleCreateSection();
    }
  };

  // ─── Charger les données du backend au montage ─────────────────────────────
  useEffect(() => {
    loadCourseData();
  }, [cours?.id]);

  useEffect(() => {
    if (!coursData?.id) return;
    let cancelled = false;
    listNotes(coursData.id)
      .then((list) => { if (!cancelled) setNotes(list); })
      .catch(() => {}); // sans notes, le cours reste utilisable
    return () => { cancelled = true; };
  }, [coursData?.id]);

  const notesByModule = useMemo(() => new Map(notes.map((n) => [n.moduleId, n])), [notes]);
  const openNote = useCallback((item) => {
    setNoteTarget({
      moduleId: item.moduleId,
      title: item.nom,
      subtitle: coursData?.title || coursData?.titre,
      note: notesByModule.get(item.moduleId) ?? null,
    });
  }, [coursData, notesByModule]);
  const onNoteChange = useCallback((note) => {
    setNotes((prev) => {
      const others = prev.filter((n) => n.moduleId !== noteTarget?.moduleId);
      return note ? [note, ...others] : others;
    });
  }, [noteTarget]);
  const notesContext = useMemo(() => ({ byModule: notesByModule, openNote }), [notesByModule, openNote]);

  // ─── Progression (étudiant) ────────────────────────────────────────────────
  const isStudent = String(currentRole || "").toLowerCase() === "student";
  const completions = useMemo(() => {
    const map = completionsFromSections(sections);
    for (const [moduleId, value] of completionOverrides) map.set(moduleId, value);
    return map;
  }, [sections, completionOverrides]);
  const progress = useMemo(() => computeProgress(completions), [completions]);

  const toggleCompletion = useCallback(async (moduleId) => {
    const current = completions.get(moduleId);
    const mode = completionMode(current, progress.tracked);
    if (mode !== "manual" && mode !== "local") return;
    const optimistic = { ...current, moduleId, completed: !current?.completed, pending: mode === "manual" };
    setCompletionOverrides((prev) => new Map(prev).set(moduleId, optimistic));
    try {
      const saved = await setModuleCompletion(moduleId, optimistic.completed);
      setCompletionOverrides((prev) => new Map(prev).set(moduleId, saved));
    } catch (error) {
      setCompletionOverrides((prev) => {
        const next = new Map(prev);
        if (current) next.set(moduleId, current); else next.delete(moduleId);
        return next;
      });
      notifyError(error, "La progression n'a pas pu être enregistrée");
    }
  }, [completions, progress.tracked]);

  const completionContext = useMemo(
    () => ({ enabled: isStudent, tracked: progress.tracked, completions, toggle: toggleCompletion }),
    [isStudent, progress.tracked, completions, toggleCompletion],
  );

  // ─── Sauvegarder les fichiers téléchargés dans localStorage ────────────────
  useEffect(() => {
    saveDownloadedFiles(downloadedFiles);
  }, [downloadedFiles]);

  // Le backend sait quels fichiers de ce profil sont vraiment sur le disque.
  useEffect(() => {
    getAllLocalFiles()
      .then((files) => {
        const onDisk = files.filter((f) => f.isDownloaded).map((f) => f.id);
        setDownloadedFiles((prev) => new Set([...prev, ...onDisk]));
      })
      .catch(() => {});
  }, []);

  async function loadCourseData() {
    try {
      setLoading(true);
      setError(null);

      if (!cours?.id) {
        setLoading(false);
        return;
      }

      // 🔵 Appel 1: Détails du cours
      const courseResponse = await apiClient.get(ENDPOINTS.courses.byId(cours.id));
      setCoursData(courseResponse.course || cours);

      // 🟢 Appel 2: Sections du cours (Super-Endpoint avec modules imbriqués)
      try {
        const sectionsResponse = await apiClient.get(ENDPOINTS.courses.sections(cours.id));
        const backendSections = sectionsResponse.sections || [];
        // Transformer les sections en structure pour l'interface
        const transformedSections = formatSectionsForUI(backendSections);
        setSections(transformedSections);
        setCompletionOverrides(new Map());
      } catch (sectionsError) {
        console.error("Erreur lors du chargement des sections:", sectionsError);
        setSections([]);
      }

      // Les fichiers, devoirs et événements ne sont plus chargés ici : la page
      // ne les affichait pas (ils passent par les sections et la page Évaluations).

      // 🟠 Appel 5: Grades
      try {
        const gradesResponse = await apiClient.get(ENDPOINTS.courses.grades(cours.id));
        setGrades(gradesResponse.grades || []);
      } catch (gradesError) {
        console.error("Erreur lors du chargement des notes:", gradesError);
        setGrades([]);
      }

      // 🟤 Appel 7: Participants du cours (tout le monde ; emails réservés aux enseignants)
      try {
        const participantsData = await getParticipantsByCourse(cours.id);
        setParticipants(participantsData || []);
      } catch (participantsError) {
        console.error("Erreur lors du chargement des participants:", participantsError);
        setParticipants([]);
      }

    } catch (err) {
      // Erreur critique (ex: détails du cours)
      setError(err);
      console.error("Erreur chargement détails cours:", err);
    } finally {
      setLoading(false);
    }
  }

  function scrollTo(id) {
    setActiveNav(id);
    const ref = id === "details" ? detailsRef : sectionRefs.current[id];
    ref?.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ─── État de chargement ──────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-muted" aria-busy="true">
        <span className="sr-only">Chargement du cours…</span>
        <div className="border-b border-border bg-card">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-3">
            <Skeleton className="h-4 w-36" />
            <Skeleton className="h-9 w-2/3 max-w-md" />
          </div>
        </div>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-4">
          <Skeleton className="h-9 w-full rounded-lg" />
          <Skeleton className="h-44 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  // ─── État d'erreur ──────────────────────────────────────────────────────────
  if (error) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background flex items-center justify-center">
        <ErrorState error={error} title="Le cours n'a pas pu être chargé" onRetry={() => loadCourseData()} />
      </div>
    );
  }

  // Utiliser les sections du backend
  const displaySections = sections;

  const courseTitle = coursData.title || cours.title;
  // Ajouter une section : enseignant/admin, et cours présent dans la base locale
  const canAddSection = isStaffRole(currentRole) && Boolean(coursData.id);
  const summary = stripHtml(coursData.summary || "");
  const formatDate = (ts) =>
    ts ? new Date(ts * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : "Non définie";
  const pagePadding = "px-4 sm:px-6 lg:px-8";

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-muted flex flex-col">
      <PageHeader
        variant="banner"
        overlap={false}
        back={{ label: "Espace cours", onClick: onRetour }}
        title={courseTitle}
        subtitle={coursData.categoryName}
        actions={coursData.serverId && (
          // Inscription : uniquement pour les cours du catalogue (« Explorer »)
          <Button onClick={handleEnrollClick} className="bg-card text-foreground shadow-md hover:bg-muted h-11 w-full sm:w-auto gap-2 rounded-full px-5 font-semibold">
            <UserPlus className="w-4 h-4" />
            S'inscrire
          </Button>
        )}
      />

      {/* Barre d'onglets */}
      <Tabs value={tab} onValueChange={setTab} className="w-full max-w-5xl mx-auto">
        <div className={`${pagePadding} pt-4 sm:pt-6`}>
          <TabsList className="w-full">
            <TabsTrigger value="cours">Contenu</TabsTrigger>
            <TabsTrigger value="participants">Participants</TabsTrigger>
            <TabsTrigger value="notes">Notes</TabsTrigger>
            <TabsTrigger value="forums">Forums</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="cours">
          {selectedFolder ? (
            <div className={`${pagePadding} py-6`}>
              <FolderView
                folder={selectedFolder}
                onRetour={() => setSelectedFolder(null)}
                downloadedFiles={downloadedFiles}
              />
            </div>
          ) : (
          <div className={`${pagePadding} py-6 flex gap-6`}>

            {/* Sommaire : seulement sur grand écran, collé sous la navbar */}
            <aside className="hidden lg:block w-52 flex-shrink-0">
              <div className="sticky top-24">
                <p className="text-sm font-semibold text-foreground mb-2 px-3">
                  Sommaire
                </p>
                <nav className="flex flex-col gap-0.5">
                  <NavItem
                    label="Détails"
                    active={activeNav === "details"}
                    onClick={() => scrollTo("details")}
                    isDetails
                  />
                  {displaySections.map((s) => (
                    <NavItem
                      key={s.id}
                      label={s.titre.split("—")[0].trim()}
                      active={activeNav === s.id}
                      onClick={() => scrollTo(s.id)}
                    />
                  ))}
                </nav>
              </div>
            </aside>

            {/* Contenu principal */}
            <div className="flex-1 min-w-0 flex flex-col gap-4">
              <CourseCompletionContext.Provider value={completionContext}>
              {isStudent && <CourseProgressCard progress={progress} />}

              {/* ── Carte Détails du cours ── */}
              <Card
                ref={detailsRef}
                className="border border-border shadow-none rounded-xl py-0 gap-0 scroll-mt-24"
              >
                <CardContent className="p-4 sm:p-6">
                  <h2 className="text-lg font-bold text-foreground mb-4 sm:mb-5">Détails du cours</h2>

                  <div className="grid grid-cols-2 gap-x-6 sm:gap-x-10 gap-y-4 sm:gap-y-5">
                    <div className="min-w-0">
                      <p className="text-xs text-muted-foreground mb-1">Nom court</p>
                      <p className="text-[15px] font-semibold text-foreground truncate">
                        {coursData.shortName ?? coursData.title?.slice(0, 8)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Sections</p>
                      <p className="text-[15px] font-semibold text-foreground">
                        {displaySections.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Début</p>
                      <p className="text-[15px] font-semibold text-foreground">{formatDate(coursData.startDate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Fin</p>
                      <p className="text-[15px] font-semibold text-foreground">{formatDate(coursData.endDate)}</p>
                    </div>
                  </div>

                  <Separator className="my-5" />

                  <div>
                    <p className="text-xs text-muted-foreground mb-1.5">Description</p>
                    {/* Le résumé Moodle est du HTML : on l'affiche en texte brut */}
                    <p className={`text-sm leading-relaxed whitespace-pre-line ${summary ? "text-foreground/90" : "text-muted-foreground italic"}`}>
                      {summary || "Aucune description disponible."}
                    </p>
                  </div>
                </CardContent>
              </Card>

              {/* ── Sections dépliables ── */}
              <CourseNotesContext.Provider value={notesContext}>
              {displaySections.length > 0 ? (
                displaySections.map((section) => {
                  const ref = (el) => {
                    if (el && !sectionRefs.current[section.id]) {
                      sectionRefs.current[section.id] = { current: el };
                    }
                  };
                  return (
                    <div key={section.id} ref={ref} className="scroll-mt-24">
                      <CourseSection
                        section={section}
                        courseId={cours.id}
                        onFolderClick={setSelectedFolder}
                        onFileDownload={handleFileDownload}
                        onFileOpen={handleFileOpen}
                        downloadedFiles={downloadedFiles}
                        onModuleAdded={loadCourseData}
                      />
                    </div>
                  );
                })
              ) : (
                <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
                  <CardContent className="p-6 text-center">
                    <p className="text-sm text-muted-foreground">
                      Le contenu du cours n'est pas disponible pour le moment.
                    </p>
                    <p className="text-xs text-muted-foreground mt-2">
                      Inscrivez-vous, synchronisez le cours ou contactez l'administrateur.
                    </p>
                  </CardContent>
                </Card>
              )}
              </CourseNotesContext.Provider>
              </CourseCompletionContext.Provider>
              <NoteEditor target={noteTarget} onOpenChange={(open) => { if (!open) setNoteTarget(null); }} onChange={onNoteChange} />

              {/* ── Bouton Ajouter une section (enseignant, cours local) ── */}
              {canAddSection && (
                <button
                  type="button"
                  onClick={handleAddSectionClick}
                  className="group w-full rounded-xl border-2 border-dashed border-border py-5 flex items-center justify-center gap-2 text-sm font-semibold text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent/40 hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
                >
                  <Plus className="w-5 h-5 transition-transform group-hover:scale-110" aria-hidden="true" />
                  Ajouter une section
                </button>
              )}

            </div>
          </div>
          )}
        </TabsContent>

        <TabsContent value="participants">
          <div className={`${pagePadding} py-6`}>
            <Card className="border border-border shadow-none rounded-xl py-0 gap-0">
              <CardContent className="p-4 sm:p-6">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="text-lg font-bold text-foreground">Participants</h3>
                  {participants.length > 0 && (
                    <Badge variant="secondary">{participants.length}</Badge>
                  )}
                </div>
                <ParticipantsList
                  participants={participants}
                  currentMoodleUserId={user?.moodleUserId}
                  isTeacher={isStaffRole(userRole())}
                />
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="notes">
          <div className={`${pagePadding} py-6`}>
            <CourseGradebook grades={grades} isTeacher={isStaffRole(userRole())} />
          </div>
        </TabsContent>

        <TabsContent value="forums">
          <div className={`${pagePadding} py-6`}>
            <CourseForums courseId={cours.id} />
          </div>
        </TabsContent>
      </Tabs>

      {/* Modal de confirmation d'inscription */}
      <Dialog open={isEnrollModalOpen} onOpenChange={setIsEnrollModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Confirmer inscription</DialogTitle>
            <DialogDescription>
              Voulez-vous vraiment vous inscrire au cours « {courseTitle} » ?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsEnrollModalOpen(false)}
              disabled={isEnrolling}
            >
              Annuler
            </Button>
            <Button
              onClick={handleEnrollConfirm}
              disabled={isEnrolling}
            >
              {isEnrolling ? "Inscription..." : "Confirmer inscription"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de succès d'inscription */}
      <Dialog open={isSuccessModalOpen} onOpenChange={setIsSuccessModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="flex items-center justify-center mb-4">
              <div className="w-16 h-16 bg-success/15 rounded-full flex items-center justify-center">
                <CheckCircle className="w-8 h-8 text-success" />
              </div>
            </div>
            <DialogTitle className="text-center">Inscription réussie !</DialogTitle>
            <DialogDescription className="text-center">
              Vous êtes maintenant inscrit au cours « {courseTitle} ».
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="sm:justify-center">
            <Button onClick={() => setIsSuccessModalOpen(false)}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal de création de section */}
      <Dialog open={isSectionModalOpen} onOpenChange={setIsSectionModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Créer une nouvelle section</DialogTitle>
            <DialogDescription>
              Entrez le nom de la nouvelle section pour le cours « {courseTitle} ».
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input
              placeholder="Nom de la section..."
              value={newSectionName}
              onChange={(e) => setNewSectionName(e.target.value)}
              onKeyDown={handleSectionNameKeyDown}
              autoFocus
              disabled={isCreatingSection}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setIsSectionModalOpen(false)}
              disabled={isCreatingSection}
            >
              Annuler
            </Button>
            <Button
              onClick={handleCreateSection}
              disabled={isCreatingSection || !newSectionName.trim()}
            >
              {isCreatingSection ? "Création..." : "Créer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
}

// ─── Valeur par défaut si cours non fourni (alignée sur schema.prisma) ────────
const defaultCours = {
  title: "Machine Learning",
  shortName: "ML",
  categoryName: "Catégorie 1",
  summary: "Cours complet de Machine Learning couvrant les fondamentaux, les algorithmes classiques et les réseaux de neurones.",
  startDate: 1737081600, // 16/01/2026
  endDate: null,
  visible: true,
};