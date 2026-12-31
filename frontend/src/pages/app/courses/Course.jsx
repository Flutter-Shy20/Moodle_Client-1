import { DetailSkeleton } from "@/components/feedback/Skeletons";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Plus, Search, BookOpen } from "lucide-react";
import CourseDetail from "@/pages/app/courses/CourseDetail";
import PageHeader from "@/components/layout/PageHeader";
import apiClient from "@/client/apiClient";
import CreateCourseModal from "@/components/courses/ModalFormCreationCours";
import { getCatalogueOnline } from "@/services/courses.service";
import { getCourseProgress } from "@/services/completion.service";
import { userRole, isStaffRole } from "@/services/user.service";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { ENDPOINTS } from "@/config/endpoints";
// Import (et non chemin "/src/...") : sinon l'image disparaît une fois l'appli buildée.
import defaultCourseImage from "@/assets/defaultCourseImage.jpg";
import ErrorState from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";

// Grille des cartes : 1 colonne sur petit téléphone, jusqu'à 4 sur grand écran.
const GRID_CLASS = "grid grid-cols-1 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4";

// ─── Image de couverture ──────────────────────────────────────────────────────
function CourseCover({ imagePath }) {
  return (
    <div
      className="w-full h-32 relative overflow-hidden bg-cover bg-center"
      style={{ backgroundImage: `url(${imagePath})` }}
    >
      <div className="absolute inset-0 bg-black/30"></div>
    </div>
  );
}

// ─── Vignette d'un cours sans image ───────────────────────────────────────────
// Le code du cours (ex. MATH-301) en grand, sur une teinte stable propre au cours :
// chaque cours se reconnaît d'un coup d'œil, en clair comme en sombre.
const COURSE_HUES = [24, 200, 152, 262, 340, 48, 182, 220];

function hueFor(cours) {
  const key = String(cours.id ?? cours.serverId ?? cours.title ?? "");
  let hash = 0;
  for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return COURSE_HUES[hash % COURSE_HUES.length];
}

function CourseMonogram({ cours }) {
  const code = (cours.shortName || cours.title || "?").trim();
  return (
    <div
      style={{ "--h": hueFor(cours) }}
      className="relative h-32 w-full overflow-hidden bg-[hsl(var(--h)_55%_94%)] dark:bg-[hsl(var(--h)_22%_19%)]"
      aria-hidden="true"
    >
      {/* Quadrillage discret, comme une feuille de calcul */}
      <div className="absolute inset-0 opacity-60 [background-image:linear-gradient(hsl(var(--h)_40%_50%/0.09)_1px,transparent_1px),linear-gradient(90deg,hsl(var(--h)_40%_50%/0.09)_1px,transparent_1px)] [background-size:16px_16px]" />
      <span className="absolute bottom-3 left-4 right-4 truncate text-2xl font-bold tracking-tight text-[hsl(var(--h)_45%_32%)] dark:text-[hsl(var(--h)_65%_78%)]">
        {code}
      </span>
    </div>
  );
}

// ─── Carte cours (dans la liste) ──────────────────────────────────────────────
function CourseCard({ cours, onClick, isExplorer = false, progress }) {
  const percent = progress?.total ? Math.round((progress.done / progress.total) * 100) : null;
  const imageUrl = cours.imageUrl || (isExplorer ? defaultCourseImage : null);

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="border border-border shadow-none rounded-xl overflow-hidden cursor-pointer gap-0 py-0
        hover:shadow-md hover:-translate-y-0.5 hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring outline-none transition-all duration-200"
    >
      {imageUrl ? (
        <CourseCover imagePath={imageUrl} />
      ) : (
        <CourseMonogram cours={cours} />
      )}
      <CardContent className="p-4">
        <p className="text-sm font-bold text-foreground mb-0.5 line-clamp-2">{cours.title}</p>
        <p className="text-xs text-muted-foreground truncate">{cours.categoryName}</p>
        {percent !== null && (
          <div className="mt-3">
            <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
              <span>{progress.done} / {progress.total} activités</span>
              <span className={percent === 100 ? "font-semibold text-success" : "font-semibold text-foreground"}>{percent} %</span>
            </div>
            <div
              role="progressbar"
              aria-label={`Progression : ${cours.title}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent}
              className="h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div className={`h-full rounded-full ${percent === 100 ? "bg-success" : "bg-primary"}`} style={{ width: `${percent}%` }} />
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── VUE 1 : Espace Cours ────────────────────────────────────────────────────
function EspaceCours({ onOuvrirCours }) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [coursInscrits, setCoursInscrits] = useState([]);
  const [coursExplorer, setCoursExplorer] = useState([]);
  const [coursCreés, setCoursCreés] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  // Avancement par cours (étudiant) : { [courseId]: { total, done } }
  const [progressByCourse, setProgressByCourse] = useState({});

  // ─── Charger les données au montage du composant ────────────────────
  useEffect(() => {
    loadCourses();
  }, []);

  async function loadCourses() {
    try {
      setLoading(true);
      setError(null);

      let enrolledCourses = [];

      // 🔵 Appel 1: Récupérer les cours inscrits (BD locale) - critique
      try {
        const responseInscrits = await apiClient.get(ENDPOINTS.courses.root);
        enrolledCourses = responseInscrits.courses || [];
        setCoursInscrits(enrolledCourses);
      } catch (localError) {
        console.error("Erreur lors du chargement des cours locaux:", localError);
        setCoursInscrits([]);
        // Ne pas bloquer si les cours locaux échouent, mais c'est critique
        setError(localError);
      }

      // Progression de l'étudiant (cases « Terminé ») - optionnel
      if (!isStaffRole(userRole())) {
        getCourseProgress()
          .then((list) => setProgressByCourse(Object.fromEntries(list.map((p) => [p.courseId, p]))))
          .catch(() => setProgressByCourse({}));
      }

      // 🟢 Appel 2: Récupérer le catalogue complet (Moodle) - optionnel (mode en ligne)
      try {
        const responseCatalogue = await getCatalogueOnline();
        const allCatalogueCourses = responseCatalogue.courses || [];

        // Filtrer les cours déjà inscrits par nom pour éviter les doublons
        const explorerCourses = filterCatalogueByName(allCatalogueCourses, enrolledCourses);

        setCoursExplorer(explorerCourses);
      } catch (onlineError) {
        console.warn("Catalogue non disponible (mode hors-ligne):", onlineError);
        setCoursExplorer([]);
        // Ne pas bloquer l'affichage si le catalogue échoue
      }

    } catch (err) {
      // Erreur critique seulement si les cours locaux échouent
      if (!coursInscrits || coursInscrits.length === 0) {
        setError(err);
      }
      console.error("Erreur chargement cours:", err);
    } finally {
      setLoading(false);
    }
  }

  function filter(arr) {
    if (!query) return arr;
    return arr.filter(c =>
      (c.title && c.title.toLowerCase().includes(query.toLowerCase())) ||
      (c.categoryName && c.categoryName.toLowerCase().includes(query.toLowerCase()))
    );
  }

  // Fonction pour filtrer le catalogue par nom de cours (exclure les cours inscrits)
  function filterCatalogueByName(catalogueCourses, enrolledCourses) {
    const enrolledNames = new Set(
      enrolledCourses.map(c => c.title?.toLowerCase().trim())
    );
    return catalogueCourses.filter(c =>
      !enrolledNames.has(c.title?.toLowerCase().trim())
    );
  }

  // Fonction appelée quand un cours est créé via la modal
  const handleCourseCreated = (newCourse) => {
    setCoursCreés((prev) => [...prev, newCourse]);
  };

  // ─── Afficher spinner pendant chargement ────────────────────────────
  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background" aria-busy="true">
        <PageHeader variant="banner" title={t("coursesPage.space")} subtitle={t("coursesPage.subtitle")} />
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 -mt-12 pb-10">
          <span className="sr-only">{t("coursesPage.loading")}</span>
          <div className="mb-8 rounded-2xl border border-border bg-card p-1 shadow-lg"><Skeleton className="h-11 w-full rounded-xl" /></div>
          <Skeleton className="h-5 w-32 mb-4" />
          <div className={GRID_CLASS}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-xl border border-border bg-card">
                <Skeleton className="h-32 w-full rounded-none" />
                <div className="space-y-2 p-4">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ─── Afficher message d'erreur ──────────────────────────────────────
  if (error) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background flex items-center justify-center">
        <ErrorState error={error} title={t("coursesPage.loadError")} onRetry={() => loadCourses()} />
      </div>
    );
  }

  const crees = filter(coursCreés);
  const inscrits = filter(coursInscrits);
  const explorer = filter(coursExplorer);
  const role = userRole();
  return (
    <div className="min-h-screen bg-background">
      <PageHeader
        variant="banner"
        title={t("coursesPage.space")}
        subtitle={t("coursesPage.subtitle")}
        actions={isStaffRole(role) && (
          <Button onClick={() => setIsCreateModalOpen(true)} className="bg-card text-foreground shadow-md hover:bg-muted h-11 px-5 font-semibold gap-2 w-full sm:w-auto rounded-full">
            <Plus className="w-4 h-4" />
            {t("coursesPage.create")}
          </Button>
        )}
      />

      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 md:px-8 -mt-12 pb-10">
        {/* Barre de recherche (chevauche le bandeau) */}
        <Card className="border border-border shadow-lg rounded-2xl mb-8 bg-card py-1 gap-0 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/20 transition-shadow">
          <CardContent className="px-4 flex items-center gap-2">
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            {/* Filtrage en direct pendant la saisie */}
            <Input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t("coursesPage.searchPlaceholder")}
              aria-label={t("coursesPage.searchPlaceholder")}
              className="border-none shadow-none bg-transparent dark:bg-transparent focus-visible:ring-0 text-sm h-11"
            />
          </CardContent>
        </Card>
                {/* État vide : aucun cours à afficher */}
        {crees.length + inscrits.length + (role === "student" ? explorer.length : 0) === 0 && (
          <div className="flex flex-col items-center justify-center py-14 sm:py-20 px-4 bg-card border border-dashed border-border rounded-2xl">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
              <BookOpen className="w-8 h-8 text-primary" />
            </div>
            <p className="text-foreground font-bold">
              {query ? t("common.noResults") : t("coursesPage.noCourses")}
            </p>
            <p className="text-muted-foreground text-sm mt-1 text-center max-w-md">
              {query
                ? t("coursesPage.noMatch")
                : t("coursesPage.emptyHint")}
            </p>
          </div>
        )}

        {/* Vos cours créés */}
        {crees && crees.length > 0 && (
          <div className="mb-8">

            {isStaffRole(role) &&(
               <h2 className="text-base font-bold text-foreground mb-3">
                 {t("coursesPage.created")}
               </h2>
              )}

            <Separator className="mb-4" />
            <div className={GRID_CLASS}>
              {crees.map((c, index) => (
                <CourseCard key={`created-${c.id || index}`} cours={c} onClick={() => onOuvrirCours(c)} />
              ))}
            </div>
          </div>
        )}

        {/* Cours inscrits */}
        {inscrits.length > 0 && (
          <div className="mb-8">
            <h2 className="text-base font-bold text-foreground mb-3">{t("coursesPage.title")}</h2>
            <Separator className="mb-4" />
            <div className={GRID_CLASS}>
              {inscrits.map((c, index) => (
                <CourseCard key={`enrolled-${c.id || index}`} cours={c} progress={progressByCourse[c.id]} onClick={() => onOuvrirCours(c)} />
              ))}
            </div>
          </div>
        )}

        {/* Explorer */}
        {explorer.length > 0 && role === "student" && (
          <div className="mb-8">
            <h2 className="text-base font-bold text-foreground mb-3">{t("coursesPage.explore")}</h2>
            <Separator className="mb-4" />
            <div className={GRID_CLASS}>
              {explorer.map((c, index) => (
                <CourseCard key={`explorer-${c.serverId ?? index}`} cours={c} onClick={() => onOuvrirCours(c)} isExplorer={true} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Modal de création de cours */}
      <CreateCourseModal
        open={isCreateModalOpen}
        onOpenChange={setIsCreateModalOpen}
        onCourseCreated={handleCourseCreated}
      />
    </div>
  );
}

// ─── Cours du catalogue ouvert par son adresse ────────────────────────────────
// /app/course/catalogue/:serverId. Le cours cliqué arrive par l'état de navigation ;
// après un F5 (ou une adresse ouverte directement), on le retrouve dans le catalogue.
function CatalogueCourse({ serverId, initial, onRetour }) {
  const { t } = useTranslation();
  const fromState = String(initial?.serverId) === serverId ? initial : null;
  const [cours, setCours] = useState(fromState);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (fromState) return;
    let cancelled = false;
    getCatalogueOnline()
      .then(({ courses }) => {
        if (cancelled) return;
        const found = courses.find((c) => String(c.serverId) === serverId);
        if (found) setCours(found);
        else setNotFound(true);
      })
      .catch(() => {
        if (!cancelled) setNotFound(true); // hors ligne : catalogue indisponible
      });
    return () => {
      cancelled = true;
    };
  }, [serverId, fromState]);

  if (cours) {
    return <CourseDetail key={`catalogue-${serverId}`} cours={cours} onRetour={onRetour} />;
  }

  if (!notFound) return <DetailSkeleton label={t("coursesPage.loading")} />;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background flex items-center justify-center px-4">
        <div className="text-center bg-card border border-border p-6 sm:p-8 rounded-xl shadow-md max-w-md">
          <p className="font-semibold text-foreground mb-2">{t("coursesPage.catalogueNotFound")}</p>
          <p className="text-sm text-muted-foreground mb-4">{t("coursesPage.catalogueNotFoundHint")}</p>
          <Button onClick={onRetour}>{t("coursesPage.backToCourses")}</Button>
        </div>
    </div>
  );
}

// ─── App principale ───────────────────────────────────────────────────────────
// /app/course → liste, /app/course/:courseId → détail d'un cours local,
// /app/course/catalogue/:serverId → détail d'un cours du catalogue Moodle.
export default function Course() {
  const { courseId, serverId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  // Le cours cliqué voyage dans l'état de navigation ; après une ouverture directe
  // de l'adresse, le détail se charge à partir du seul identifiant.
  const coursActuel = useMemo(() => {
    if (!courseId) return null;
    const fromList = location.state?.cours;
    return String(fromList?.id) === courseId ? fromList : { id: Number(courseId) };
  }, [courseId, location.state]);

  if (serverId) {
    return (
      <CatalogueCourse
        serverId={serverId}
        initial={location.state?.cours}
        onRetour={() => navigate(PATHS.app.course)}
      />
    );
  }

  if (coursActuel) {
    return (
      <CourseDetail
        key={courseId}
        cours={coursActuel}
        onRetour={() => navigate(PATHS.app.course)}
      />
    );
  }
  return (
    <EspaceCours
      onOuvrirCours={(c) =>
        navigate(
          // Les cours du catalogue n'ont pas d'id local : leur adresse utilise le serverId
          c.id != null ? PATHS.app.courseDetail(c.id) : PATHS.app.catalogueCourse(c.serverId),
          { state: { cours: c } }
        )
      }
    />
  );
}
