import { useEffect, useState, useCallback, useMemo } from "react";
import { Search, CheckCircle, ListTodo, ClipboardCheck, RefreshCw, ArrowLeft, BookOpen } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  getAllAssignments,
  getTeacherAssignments,
  groupAssignmentsByCourse,
  isStudentTodo,
  isStudentInSubmissionsTab,
  isTeacherAssignmentTermine,
  isTeacherAssignmentAFaire,
} from "@/services/assignments.service";
import { useUserRole } from "@/hooks/useUserRole";
import { AssignmentCard } from "./components/AssignmentCard";
import { AssignmentDetailsStudent } from "./components/AssignmentDetailsStudent";
import { AssignmentDetailsTeacher } from "./components/AssignmentDetailsTeacher";
import { TeacherGradePage } from "./components/TeacherGradePage";
import { StudentCourseList } from "./components/StudentCourseList";
import { StudentAssignmentListItem } from "./components/StudentAssignmentListItem";

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-card border border-border p-5 animate-pulse h-44" />
      ))}
    </div>
  );
}

export default function Assignment() {
  const { role, isTeacher, user } = useUserRole();

  const [activeTab, setActiveTab] = useState("a-faire");
  const [query, setQuery] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [devoirActuel, setDevoirActuel] = useState(null);
  const [correctionCible, setCorrectionCible] = useState(null);
  const [selectedCourseGroup, setSelectedCourseGroup] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = isTeacher
        ? await getTeacherAssignments(user)
        : await getAllAssignments({ moodleUserId: user?.moodleUserId });
      setAssignments(data || []);
    } catch (err) {
      const isNetwork = err?.status === 0 || !navigator.onLine;
      setError(
        isNetwork
          ? "Impossible de joindre le serveur. Vérifiez votre connexion."
          : "Une erreur s'est produite lors de la récupération des devoirs."
      );
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [user?.moodleUserId, isTeacher]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isAFaire = (a) => isStudentTodo(a);
  const isTermine = (a) => isStudentInSubmissionsTab(a);

  const isTeacherAFaire = (a) => isTeacherAssignmentAFaire(a);
  const isTeacherTermine = (a) => isTeacherAssignmentTermine(a);

  const currentList = useMemo(() => {
    if (isTeacher) {
      return activeTab === "a-faire"
        ? assignments.filter(isTeacherAFaire)
        : assignments.filter(isTeacherTermine);
    }
    return activeTab === "a-faire"
      ? assignments.filter(isAFaire)
      : assignments.filter(isTermine);
  }, [assignments, activeTab, isTeacher]);

  const filteredList = useMemo(
    () =>
      currentList.filter(
        (a) =>
          a.name?.toLowerCase().includes(query.toLowerCase()) ||
          a.course?.title?.toLowerCase().includes(query.toLowerCase()) ||
          a.course?.shortName?.toLowerCase().includes(query.toLowerCase())
      ),
    [currentList, query]
  );

  const studentCourseGroups = useMemo(() => {
    if (isTeacher) return [];
    return groupAssignmentsByCourse(filteredList).map((group) => ({
      ...group,
      assignments: group.assignments.filter((a) =>
        group.assignments.some((x) => x.id === a.id)
      ),
    }));
  }, [filteredList, isTeacher]);

  const handleTabChange = (tab) => {
    setActiveTab(tab);
    setSelectedCourseGroup(null);
    setDevoirActuel(null);
    setCorrectionCible(null);
  };

  if (isTeacher && correctionCible && devoirActuel) {
    return (
      <TeacherGradePage
        assignment={devoirActuel}
        submission={correctionCible.submission}
        studentName={correctionCible.studentName}
        gradableQueue={correctionCible.gradableQueue || []}
        onRetour={() => setCorrectionCible(null)}
        onNavigate={(target) =>
          setCorrectionCible((prev) => ({
            ...prev,
            submission: target.submission,
            studentName: target.studentName,
            participant: target.participant,
          }))
        }
        onSaved={() => {
          setCorrectionCible(null);
          fetchData();
        }}
      />
    );
  }

  if (devoirActuel) {
    return (
      <div className="min-h-screen bg-muted/40 font-sans">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
          {isTeacher ? (
            <AssignmentDetailsTeacher
              assignment={devoirActuel}
              sessionUser={user}
              onOpenGrade={setCorrectionCible}
              onRetour={() => {
                setDevoirActuel(null);
                fetchData();
              }}
            />
          ) : (
            <AssignmentDetailsStudent
              assignment={devoirActuel}
              moodleUserId={user?.moodleUserId}
              onRetour={() => {
                setDevoirActuel(null);
                fetchData();
              }}
            />
          )}
        </div>
      </div>
    );
  }

  const tabClass = (active) =>
    `flex items-center gap-2 px-5 h-11 rounded-full text-sm font-bold transition-all duration-200 ${
      active
        ? "bg-primary text-primary-foreground shadow-sm"
        : "text-muted-foreground hover:text-foreground hover:bg-muted"
    }`;

  return (
    <div className="min-h-screen bg-background font-sans">
      {/* Bandeau orange */}
      <div className="bg-gradient-to-br from-primary to-primary/70 rounded-b-[3rem] px-4 sm:px-6 lg:px-8 pt-8 md:pt-10 pb-24 text-primary-foreground">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">Évaluations</h1>
            <p className="text-sm md:text-base mt-1 opacity-90">
              {isTeacher
                ? "Suivez les remises et corrigez les copies de vos étudiants."
                : "Parcourez vos cours, consultez les consignes et remettez vos travaux."}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={fetchData}
            disabled={loading}
            className="rounded-full h-11 px-5 shrink-0 bg-white/25 hover:bg-white/35 text-primary-foreground border-0"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-10">
        {/* Carte onglets + recherche (chevauche le bandeau) */}
        <div className="mb-8 bg-card border border-border shadow-lg rounded-2xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="inline-flex gap-1 max-w-fit">
            <button
              onClick={() => handleTabChange("a-faire")}
              className={tabClass(activeTab === "a-faire")}
            >
              <ListTodo className="w-4 h-4" />
              {isTeacher ? "À évaluer" : "À faire"}
            </button>
            <button
              onClick={() => handleTabChange("termines")}
              className={tabClass(activeTab === "termines")}
            >
              <ClipboardCheck className="w-4 h-4" />
              {isTeacher ? "Terminés" : "Mes soumissions"}
            </button>
          </div>

          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isTeacher
                  ? "Rechercher par cours ou devoir..."
                  : selectedCourseGroup
                    ? "Rechercher dans ce cours..."
                    : "Rechercher un cours..."
              }
              className="pl-11 bg-background border-border h-11 text-sm rounded-xl"
            />
          </div>
        </div>

        {loading ? (
          <SkeletonGrid />
        ) : error ? (
          <div className="text-center py-20 bg-card border border-red-100 rounded-2xl">
            <p className="text-red-600 font-medium mb-4">{error}</p>
            <Button onClick={fetchData} variant="outline" className="rounded-xl">
              Réessayer
            </Button>
          </div>
        ) : !isTeacher && selectedCourseGroup ? (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <button
              type="button"
              onClick={() => setSelectedCourseGroup(null)}
              className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary mb-6 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Retour aux cours
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-foreground">{selectedCourseGroup.course.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {selectedCourseGroup.assignments.length} devoir
                  {selectedCourseGroup.assignments.length > 1 ? "s" : ""} —{" "}
                  {activeTab === "a-faire" ? "À faire" : "Mes soumissions"}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              {selectedCourseGroup.assignments
                .filter(
                  (a) =>
                    a.name?.toLowerCase().includes(query.toLowerCase()) ||
                    a.course?.title?.toLowerCase().includes(query.toLowerCase())
                )
                .map((assignment) => (
                  <StudentAssignmentListItem
                    key={assignment.id}
                    assignment={assignment}
                    showGrade={activeTab === "termines"}
                    onClick={() => setDevoirActuel(assignment)}
                  />
                ))}
            </div>
          </div>
        ) : filteredList.length > 0 ? (
          <div className="animate-in fade-in duration-500">
            {isTeacher ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {filteredList.map((assignment) => (
                  <AssignmentCard
                    key={assignment.id}
                    assignment={assignment}
                    role={role}
                    onClick={() => setDevoirActuel(assignment)}
                  />
                ))}
              </div>
            ) : (
              <StudentCourseList
                courseGroups={studentCourseGroups}
                onSelectCourse={setSelectedCourseGroup}
              />
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 bg-card border border-dashed border-border rounded-2xl">
            <CheckCircle className="w-10 h-10 text-success mb-4" />
            <p className="text-foreground font-bold">Aucun résultat</p>
            <p className="text-muted-foreground text-sm mt-1 text-center max-w-md">
              {activeTab === "a-faire"
                ? "Aucun devoir non envoyé ou en brouillon pour le moment."
                : isTeacher
                  ? "Aucun devoir terminé (échéance passée et copies corrigées)."
                  : "Aucun devoir envoyé ou corrigé pour le moment."}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}