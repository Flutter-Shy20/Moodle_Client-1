import { useState, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  ArrowLeft,
  Info,
  Layers,
  ChevronDown,
  ChevronUp,
  FileText,
  Video,
  Link,
  ClipboardList,
  HelpCircle,
  User,
} from "lucide-react";

// ─── Données du cours (mock) ──────────────────────────────────────────────────
const sectionsData = [
  {
    id: "generalites",
    titre: "Généralités",
    items: [
      { type: "pdf",    nom: "Syllabus du cours",          detail: "PDF · 1.2 Mo" },
      { type: "video",  nom: "Vidéo de présentation",      detail: "Vidéo · 8 min" },
      { type: "link",   nom: "Ressources complémentaires", detail: "URL externe" },
    ],
  },
  {
    id: "chapitre1",
    titre: "Chapitre 1 — Fondamentaux",
    items: [
      { type: "pdf",    nom: "Cours — Chapitre 1",                detail: "PDF · 3.4 Mo" },
      { type: "video",  nom: "Conférence 1 — Introduction",       detail: "Vidéo · 42 min" },
      { type: "quiz",   nom: "Quiz — Chapitre 1",                 detail: "Quiz · 10 questions" },
      { type: "assign", nom: "Devoir 1 — Exercices fondamentaux", detail: "Échéance 25/01/2026" },
    ],
  },
  {
    id: "chapitre2",
    titre: "Chapitre 2 — Approfondissement",
    items: [
      { type: "pdf",    nom: "Cours — Chapitre 2",          detail: "PDF · 4.1 Mo" },
      { type: "video",  nom: "Conférence 2 — Algorithmes",  detail: "Vidéo · 55 min" },
      { type: "assign", nom: "TP Pratique — Implémentation", detail: "Échéance 05/02/2026" },
    ],
  },
  {
    id: "resume",
    titre: "Résumé",
    items: [
      { type: "pdf",  nom: "Fiche de synthèse",        detail: "PDF · 0.8 Mo" },
      { type: "link", nom: "Références bibliographiques", detail: "URL externe" },
    ],
  },
  {
    id: "evaluation",
    titre: "Évaluation finale",
    items: [
      { type: "assign", nom: "Examen final",           detail: "Échéance 20/04/2026" },
      { type: "quiz",   nom: "Quiz de révision final", detail: "Quiz · 30 questions" },
    ],
  },
];

// ─── Icône colorée selon le type de ressource ─────────────────────────────────
function ContentIcon({ type }) {
  const config = {
    pdf:    { icon: <FileText    className="w-3.5 h-3.5" />, bg: "bg-red-100",    text: "text-red-600" },
    video:  { icon: <Video       className="w-3.5 h-3.5" />, bg: "bg-blue-100",   text: "text-blue-600" },
    quiz:   { icon: <HelpCircle  className="w-3.5 h-3.5" />, bg: "bg-amber-100",  text: "text-amber-600" },
    link:   { icon: <Link        className="w-3.5 h-3.5" />, bg: "bg-purple-100", text: "text-purple-600" },
    assign: { icon: <ClipboardList className="w-3.5 h-3.5" />, bg: "bg-emerald-100", text: "text-emerald-600" },
  };
  const { icon, bg, text } = config[type] ?? config.link;
  return (
    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${bg} ${text}`}>
      {icon}
    </div>
  );
}

// ─── Section dépliable ────────────────────────────────────────────────────────
function CourseSection({ section, sectionRef }) {
  const [open, setOpen] = useState(true);

  return (
    <Card
      ref={sectionRef}
      className="border border-border shadow-none rounded-xl overflow-hidden bg-card"
    >
      {/* En-tête cliquable */}
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-6 py-4
          hover:bg-muted transition-colors text-left"
      >
        <div className="flex items-center gap-3">
          <Layers className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          <span className="text-[15px] font-bold text-foreground">{section.titre}</span>
        </div>
        {open
          ? <ChevronUp   className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          : <ChevronDown className="w-4 h-4 text-muted-foreground flex-shrink-0" />}
      </button>

      {/* Corps */}
      {open && (
        <CardContent className="px-6 pb-4 pt-0 border-t border-border">
          <div className="flex flex-col divide-y divide-border">
            {section.items.map((item, i) => (
              <div
                key={i}
                className="flex items-center gap-3 py-3 cursor-pointer group first:pt-3"
              >
                <ContentIcon type={item.type} />
                <div>
                  <p className="text-sm font-medium text-foreground
                    group-hover:text-primary transition-colors">
                    {item.nom}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">{item.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}

// ─── Élément de navigation latérale ──────────────────────────────────────────
function NavItem({ label, active, onClick, isDetails }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium
        transition-all text-left
        ${active
          ? "bg-accent text-accent-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
    >
      {isDetails
        ? <Info    className={`w-3.5 h-3.5 flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
        : <Layers  className={`w-3.5 h-3.5 flex-shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
      }
      {label}
    </button>
  );
}

// ─── VUE : Détail d'un cours ──────────────────────────────────────────────────
export default function CourseDetail({ cours = defaultCours, onRetour }) {
  const [activeNav, setActiveNav] = useState("details");

  // Refs pour le scroll vers chaque section
  const detailsRef  = useRef(null);
  const sectionRefs = useRef(
    Object.fromEntries(sectionsData.map((s) => [s.id, { current: null }]))
  );

  function scrollTo(id) {
    setActiveNav(id);
    const ref = id === "details" ? detailsRef : sectionRefs.current[id];
    ref?.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">

      {/* ── Header sombre avec nom du cours + enseignant ── */}
      {/*--<div className="bg-slate-800 text-white px-8 py-5">
        <div className="max-w-5xl mx-auto">
          <button
            onClick={onRetour}
            className="flex items-center gap-1.5 text-slate-400 hover:text-white
              text-sm mb-3 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l'espace cours
          </button>
          <h1 className="text-xl font-extrabold mb-1.5">{cours.title}</h1>
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <User className="w-3.5 h-3.5" />
            <span>Enseignant : {cours.animateur ?? "ledoux segning"}</span>
          </div>
        </div>
      </div>
      */}
      <Tabs defaultValue="cours" className="justify-center pt-10 w-full max-w-5xl mx-auto ">
  <TabsList className=" justify-center">
    <TabsTrigger value="cours">Contenu</TabsTrigger>
    <TabsTrigger value="participants">Participants</TabsTrigger>
    <TabsTrigger value="notes">Notes</TabsTrigger>
  </TabsList>
  <TabsContent value="cours">
        <button
            onClick={onRetour}
            className="flex items-center gap-1.5 text-muted-foreground hover:text-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l'espace cours
          </button>
      {/* ── Layout principal : sidebar + contenu ── */}
      <div className="flex-1 max-w-5xl mx-auto w-full px-8 py-6 flex gap-6">
        
        {/* Sidebar navigation */}
        <aside className="w-52 flex-shrink-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-3 px-1">
            Navigation
          </p>
          <nav className="flex flex-col gap-0.5">
            <NavItem
              label="Détails"
              active={activeNav === "details"}
              onClick={() => scrollTo("details")}
              isDetails
            />
            {sectionsData.map((s) => (
              <NavItem
                key={s.id}
                label={s.titre.split("—")[0].trim()}
                active={activeNav === s.id}
                onClick={() => scrollTo(s.id)}
              />
            ))}
          </nav>
        </aside>

        {/* Contenu principal */}
        <main className="flex-1 min-w-0 flex flex-col gap-4">

          {/* ── Carte Détails du cours ── */}
          <Card
            ref={detailsRef}
            className="border border-border shadow-none rounded-xl bg-card"
          >
            <CardContent className="p-6">
              <h2 className="text-lg font-bold text-foreground mb-5">Détails du cours</h2>

              {/* Grille 2 colonnes */}
              <div className="grid grid-cols-2 gap-x-10 gap-y-5">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Nom court</p>
                  <p className="text-[15px] font-semibold text-foreground">
                    {cours.shortName ?? cours.title?.slice(0, 8)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Sections</p>
                  <p className="text-[15px] font-semibold text-foreground">
                    {sectionsData.length}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Début</p>
                  <p className="text-[15px] font-semibold text-foreground">
                    {cours.startDate ? new Date(cours.startDate * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : "Non définie"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Fin</p>
                  <p className="text-[15px] font-semibold text-foreground">
                    {cours.endDate ? new Date(cours.endDate * 1000).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : "Non définie"}
                  </p>
                </div>
              </div>

              <Separator className="my-5" />

              <div>
                <p className="text-xs text-muted-foreground mb-1.5">Description</p>
                <p className="text-sm text-muted-foreground italic leading-relaxed">
                  {cours.summary ?? "Aucune description disponible."}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* ── Sections dépliables ── */}
          {sectionsData.map((section) => (
            <CourseSection
              key={section.id}
              section={section}
              sectionRef={{
                current: null,
                // On attache la ref dynamiquement via callback ref
                get current() { return sectionRefs.current[section.id]?.current; },
                set current(el) {
                  if (!sectionRefs.current[section.id]) {
                    sectionRefs.current[section.id] = { current: null };
                  }
                  sectionRefs.current[section.id].current = el;
                },
              }}
            />
          ))}

        </main>
      </div>
      </TabsContent>
      <TabsContent value="participants">Change your password here.</TabsContent>
  <TabsContent value="notes">Change your password here.</TabsContent>
</Tabs>

    </div>
  );
}

// ─── Valeur par défaut si cours non fourni (alignée sur schema.prisma) ────────
const defaultCours = {
  title:       "Machine Learning",
  shortName:   "ML",
  categoryName: "Catégorie 1",
  summary:     "Cours complet de Machine Learning couvrant les fondamentaux, les algorithmes classiques et les réseaux de neurones.",
  startDate:   1737081600, // 16/01/2026
  endDate:     null,
  visible:     true,
};