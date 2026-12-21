import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  ArrowLeft, Plus, Search, BookOpen, Calendar, User,
  Bell, Info, ChevronDown, ChevronUp, FileText,
  Video, Link, ClipboardList, HelpCircle,
} from "lucide-react";
import CourseDetail from "@/pages/app/courses/CourseDetail";
import apiClient from "@/client/apiClient";
import CreateCourseModal from "@/components/courses/ModalFormCreationCours";
import { getCatalogueOnline } from "@/services/courses.service";
import { userRole, isStaffRole } from "@/services/user.service";
import { useNavigate, useParams } from "react-router-dom";
import { ENDPOINTS } from "@/config/endpoints";
// ─── Image fond tableau math ──────────────────────────────────────────────────
function MathBackground({ imagePath }) {
  return (
    <div
      className="w-full h-32 relative overflow-hidden bg-cover bg-center"
      style={{
        backgroundImage: `url(${imagePath})`,
      }}
    >
      <div className="absolute inset-0 bg-black/40"></div>
    </div>
  );
}




// ─── Icône type de contenu ────────────────────────────────────────────────────
function ContentIcon({ type }) {
  const map = {
    pdf: { icon: <FileText className="w-4 h-4" />, bg: "bg-red-100", text: "text-red-600" },
    video: { icon: <Video className="w-4 h-4" />, bg: "bg-blue-100", text: "text-blue-600" },
    quiz: { icon: <HelpCircle className="w-4 h-4" />, bg: "bg-amber-100", text: "text-amber-600" },
    link: { icon: <Link className="w-4 h-4" />, bg: "bg-purple-100", text: "text-purple-600" },
    assign: { icon: <ClipboardList className="w-4 h-4" />, bg: "bg-emerald-100", text: "text-emerald-600" },
  };
  const { icon, bg, text } = map[type] || map.link;
  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${bg} ${text}`}>
      {icon}
    </div>
  );
}

// ───  dépliable ────────────────────────────────────────────────────────
function CourseSection({ section }) {
  const [open, setOpen] = useState(true);
  return (
    <Card className="border border-border shadow-none rounded-xl overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/40 transition-colors"
      >
        <div className="flex items-center gap-3">
          <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white
            ${section.isFinal ? "bg-red-600" : "bg-primary"}`}>
            {section.isFinal ? "✦" : section.id}
          </span>
          <span className="text-sm font-semibold text-foreground">{section.titre}</span>
        </div>
        {open
          ? <ChevronUp className="w-4 h-4 text-muted-foreground" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && (
        <CardContent className="px-5 pb-4 pt-0 border-t border-gray-100">
          <div className="flex flex-col divide-y divide-gray-100">
            {section.items.map((item, i) => (
              <div key={i}
                className="flex items-center gap-3 py-3 cursor-pointer group first:pt-2">
                <ContentIcon type={item.type} />
                <div>
                  <p className="text-sm font-medium text-foreground/90 group-hover:text-primary transition-colors">
                    {item.nom}
                  </p>
                  <p className="text-xs text-muted-foreground">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ─── Carte cours (dans la liste) ──────────────────────────────────────────────
function CourseCard({ cours, onClick, isExplorer = false }) {
  const imageUrl = cours.imageUrl || null;
  const defaultImage = isExplorer ? "/src/assets/defaultCourseImage.jpg" : null;

  return (
    <Card
      onClick={onClick}
      className="border border-border shadow-none rounded-xl overflow-hidden cursor-pointer
        hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
    >
      {imageUrl ? (
        <MathBackground imagePath={imageUrl} />
      ) : isExplorer ? (
        <MathBackground imagePath={defaultImage} />
      ) : (
        <div className="w-full h-32 bg-blue-100 flex items-center justify-center text-3xl">🖥️</div>
      )}
      <CardContent className="p-4">
        <p className="text-sm font-bold text-foreground mb-0.5">{cours.title}</p>
        <p className="text-xs text-muted-foreground mb-2">{cours.categoryName}</p>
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
      <div className="min-h-screen bg-muted flex items-center justify-center">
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
      <div className="min-h-screen bg-muted flex items-center justify-center">
        <div className="text-center bg-card p-8 rounded-xl shadow-md">
          <p className="text-red-600 font-semibold mb-4">{error}</p>
          <Button
            onClick={() => loadCourses()}
            className="bg-primary hover:bg-indigo-700 text-white"
          >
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
      <div className="bg-gradient-to-br from-primary to-primary/70 rounded-b-[3rem] px-6 md:px-8 pt-8 pb-24 text-primary-foreground">
        <div className="max-w-5xl mx-auto flex items-start justify-between gap-4">
          <div>
            <button
               type="button"
               onClick={() => navigate("/app")}
               className="inline-flex items-center gap-1.5 text-sm font-medium bg-white/25 hover:bg-white/35 rounded-full px-4 h-10 mb-4 cursor-pointer transition-colors"
            >
               <ArrowLeft className="w-4 h-4" />
               Retour au tableau de bord
            </button>
            <h1 className="text-4xl font-black tracking-tight">Espace Cours</h1>
          </div>


          {isStaffRole(role) &&(<Button
            onClick={() => setIsCreateModalOpen(true)}
            className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-11 px-5 font-semibold gap-2"
          >
            <Plus className="w-4 h-4" />
            {t("coursesPage.create")}
          </Button>)}


        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 md:px-8 -mt-12 pb-10">
        {/* Barre recherche (chevauche le bandeau) */}
        <Card className="border border-border shadow-lg rounded-2xl mb-8 bg-card py-2 gap-0">
          <CardContent className="p-1 pl-4 flex items-center gap-2">
            <Search className="w-4 h-4 text-muted-foreground flex-shrink-0" />
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t("coursesPage.searchPlaceholder")}
              className="border-none shadow-none focus-visible:ring-0 text-sm"
            />
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground rounded-xl h-11 px-6 font-semibold">
              {t("common.search")}
            </Button>
          </CardContent>
        </Card>
                {/* État vide : aucun cours à afficher */}
        {crees.length + inscrits.length + (role === "student" ? explorer.length : 0) === 0 && (
          <div className="flex flex-col items-center justify-center py-20 px-4 bg-card border border-dashed border-border rounded-2xl">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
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
// /app/course  → liste ;  /app/course/5/contenu  → détail du cours 5
export default function Course() {
  const navigate = useNavigate();
  const params = useParams();
  const [coursActuel, setCoursActuel] = useState(null);
  const [sansUrl, setSansUrl] = useState(false); // cours sans identifiant : ouvert depuis la mémoire
  const [coursId] = (params["*"] || "").split("/");

  function ouvrirCours(c) {
    const id = c.id ?? c.serverId;
    setCoursActuel(c);
    if (id != null) {
      setSansUrl(false);
      navigate(`/app/course/${id}/contenu`);
    } else {
      setSansUrl(true);
    }
  }

  function retourListe() {
    setCoursActuel(null);
    setSansUrl(false);
    navigate("/app/course");
  }

  if (coursId) {
    const memeCours =
      coursActuel && String(coursActuel.id ?? coursActuel.serverId) === coursId;
    return (
      <CourseDetail
        cours={memeCours ? coursActuel : { id: coursId }}
        onRetour={retourListe}
      />
    );
  }

  if (sansUrl && coursActuel) {
    return <CourseDetail cours={coursActuel} onRetour={retourListe} />;
  }

  return <EspaceCours onOuvrirCours={ouvrirCours} />;
}