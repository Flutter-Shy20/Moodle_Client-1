import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ArrowLeft, Plus, Search, BookOpen } from "lucide-react";
import CourseDetail from "@/pages/app/courses/CourseDetail";
import apiClient from "@/client/apiClient";
import CreateCourseModal from "@/components/courses/ModalFormCreationCours";
import { getCatalogueOnline } from "@/services/courses.service";
import { userRole, isStaffRole } from "@/services/user.service";
import { useNavigate } from "react-router-dom";
import { ENDPOINTS } from "@/config/endpoints";
// Import (et non chemin "/src/...") : sinon l'image disparaît une fois l'appli buildée.
import defaultCourseImage from "@/assets/defaultCourseImage.jpg";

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

// ─── Carte cours (dans la liste) ──────────────────────────────────────────────
function CourseCard({ cours, onClick, isExplorer = false }) {
  const imageUrl = cours.imageUrl || (isExplorer ? defaultCourseImage : null);

  return (
    <Card
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); } }}
      className="border border-border shadow-none rounded-xl overflow-hidden cursor-pointer gap-0 py-0
        hover:shadow-md hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-ring outline-none transition-all duration-200"
    >
      {imageUrl ? (
        <CourseCover imagePath={imageUrl} />
      ) : (
        <div className="w-full h-32 bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
          <BookOpen className="w-10 h-10 text-primary/60" />
        </div>
      )}
      <CardContent className="p-4">
        <p className="text-sm font-bold text-foreground mb-0.5 line-clamp-2">{cours.title}</p>
        <p className="text-xs text-muted-foreground truncate">{cours.categoryName}</p>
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
  const navigate = useNavigate();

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
        setError("Impossible de charger les cours depuis la base locale");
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
        setError(err.message || "Erreur lors du chargement des cours");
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
      <div className="min-h-[calc(100vh-4rem)] bg-background flex items-center justify-center px-4">
        <div className="text-center">
          <div className="animate-spin w-12 h-12 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground">Chargement des cours...</p>
        </div>
      </div>
    );
  }

  // ─── Afficher message d'erreur ──────────────────────────────────────
  if (error) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background flex items-center justify-center px-4">
        <div className="text-center bg-card border border-border p-6 sm:p-8 rounded-xl shadow-md max-w-md">
          <p className="text-destructive font-semibold mb-4">{error}</p>
          <Button onClick={() => loadCourses()}>
            Réessayer
          </Button>
        </div>
      </div>
    );
  }

  const crees = filter(coursCreés);
  const inscrits = filter(coursInscrits);
  const explorer = filter(coursExplorer);
  const role = userRole();
  return (
    <div className="min-h-screen bg-background">
      {/* Bandeau orange */}
      <div className="bg-gradient-to-br from-primary to-primary/70 rounded-b-[2rem] sm:rounded-b-[3rem] px-4 sm:px-6 md:px-8 pt-6 sm:pt-8 pb-20 sm:pb-24 text-primary-foreground">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <button
               type="button"
               onClick={() => navigate("/app")}
               className="inline-flex items-center gap-1.5 text-sm font-medium bg-white/20 hover:bg-white/30 rounded-full px-4 h-9 sm:h-10 mb-3 sm:mb-4 cursor-pointer transition-colors"
            >
               <ArrowLeft className="w-4 h-4" />
               <span className="sm:hidden">Tableau de bord</span>
               <span className="hidden sm:inline">Retour au tableau de bord</span>
            </button>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight">Espace Cours</h1>
          </div>


          {isStaffRole(role) &&(<Button
            onClick={() => setIsCreateModalOpen(true)}
            className="bg-card text-foreground hover:bg-card/90 shadow-md rounded-xl h-11 px-5 font-semibold gap-2 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            {t("coursesPage.create")}
          </Button>)}


        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 md:px-8 -mt-12 pb-10">
        {/* Barre recherche (chevauche le bandeau) */}
        <Card className="border border-border shadow-lg rounded-2xl mb-8 bg-card py-2 gap-0">
          <CardContent className="px-4 flex items-center gap-2">
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            {/* Filtrage en direct pendant la saisie */}
            <Input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t("coursesPage.searchPlaceholder")}
              aria-label={t("coursesPage.searchPlaceholder")}
              className="border-none shadow-none focus-visible:ring-0 text-sm h-11"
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
              {query ? "Aucun résultat" : "Aucun cours disponible"}
            </p>
            <p className="text-muted-foreground text-sm mt-1 text-center max-w-md">
              {query
                ? "Aucun cours ne correspond à votre recherche."
                : "Vos cours apparaîtront ici dès qu'ils seront disponibles. Essayez de synchroniser."}
            </p>
          </div>
        )}

        {/* Vos cours créés */}
        {crees && crees.length > 0 && (
          <div className="mb-8">

            {isStaffRole(role) &&(
               <h2 className="text-base font-bold text-foreground mb-3">
                 Vos cours créés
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
                <CourseCard key={`enrolled-${c.id || index}`} cours={c} onClick={() => onOuvrirCours(c)} />
              ))}
            </div>
          </div>
        )}

        {/* Explorer */}
        {explorer.length > 0 && role === "student" && (
          <div className="mb-8">
            <h2 className="text-base font-bold text-foreground mb-3">Explorer d'autres cours</h2>
            <Separator className="mb-4" />
            <div className={GRID_CLASS}>
              {explorer.map((c, index) => (
                <CourseCard key={`explorer-${c.id || index}`} cours={c} onClick={() => onOuvrirCours(c)} isExplorer={true} />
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

// ─── App principale ───────────────────────────────────────────────────────────
export default function Course() {
  const [vue, setVue] = useState("liste"); // "liste" | "detail"
  const [coursActuel, setCoursActuel] = useState(null);

  function ouvrirCours(c) {
    setCoursActuel(c);
    setVue("detail");
  }

  if (vue === "detail" && coursActuel) {
    return <CourseDetail cours={coursActuel} onRetour={() => setVue("liste")} />;
  }
  return <EspaceCours onOuvrirCours={ouvrirCours} />;
}