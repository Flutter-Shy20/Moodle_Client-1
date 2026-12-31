import { useEffect, useState, useCallback, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import PageHeader from "@/components/layout/PageHeader";
import { PATHS } from "@/router/paths";
import { Search, CheckCircle, ListTodo, ClipboardCheck, RefreshCw, ArrowLeft, BookOpen, CalendarPlus } from "lucide-react";
import CalendarExportDialog from "@/components/calendar/CalendarExportDialog";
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
import ErrorState from "@/components/feedback/ErrorState";
import { Skeleton } from "@/components/ui/skeleton";

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="rounded-2xl bg-card border border-border p-5 h-44 space-y-4">
          <div className="flex justify-between"><Skeleton className="h-11 w-11 rounded-xl" /><Skeleton className="h-6 w-20 rounded-md" /></div>
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export default function Assignment() {
  const { t } = useTranslation();
  const { role, isTeacher, user } = useUserRole();
  const { assignmentId } = useParams();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState("a-faire");
  const [query, setQuery] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [correctionCible, setCorrectionCible] = useState(null);
  const [selectedCourseGroup, setSelectedCourseGroup] = useState(null);

  // Le devoir ouvert vient de l'adresse : /app/assignment/:assignmentId
  const devoirActuel = useMemo(
    () => (assignmentId ? assignments.find((a) => String(a.id) === assignmentId) ?? null : null),
    [assignments, assignmentId]
  );
  const ouvrirDevoir = (a) => navigate(PATHS.app.assignmentDetail(a.id));
  const fermerDevoir = () => {
    navigate(PATHS.app.assignment);
    fetchData();
  };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = isTeacher
        ? await getTeacherAssignments(user)
        : await getAllAssignments({ moodleUserId: user?.moodleUserId });
      setAssignments(data || []);
    } catch (err) {
      setError(err);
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
    setCorrectionCible(null);
  };

  if (isTeacher && correctionCible && devoirActuel) {
    return (
      <TeacherGradePage
        key={correctionCible.submission?.id}
        assignment={devoirActuel}
        submission={correctionCible.submission}
        gradableQueue={correctionCible.gradableQueue || []}
        onRetour={(changed) => {
          setCorrectionCible(null);
          if (changed) fetchData();
        }}
      />
    );
  }

  if (devoirActuel) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-muted/40 font-sans">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-10">
          {isTeacher ? (
            <AssignmentDetailsTeacher
              assignment={devoirActuel}
              sessionUser={user}
              onOpenGrade={setCorrectionCible}
              onRetour={fermerDevoir}
            />
          ) : (
            <AssignmentDetailsStudent
              assignment={devoirActuel}
              moodleUserId={user?.moodleUserId}
              onRetour={fermerDevoir}
            />
          )}
        </div>
      </div>
    );
  }

  // Adresse d'un devoir ouverte directement : chargement, puis introuvable le cas échéant.
  if (assignmentId) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center px-4">
        {loading ? (
          <p className="text-muted-foreground">{t("common.loading")}</p>
        ) : (
          <div className="text-center bg-card border border-border rounded-2xl p-8 max-w-md">
            <p className="font-bold text-foreground">{error || t("assignmentsPage.notFound")}</p>
            <Button className="mt-4" onClick={fermerDevoir}>{t("assignmentsPage.backToList")}</Button>
          </div>
        )}
      </div>
    );
  }

  const tabClass = (active) =>
    `flex flex-1 md:flex-none items-center justify-center gap-2 px-3 sm:px-4 h-9 rounded-lg text-sm font-semibold whitespace-nowrap transition-colors duration-150 ${
      active
        ? "bg-card text-foreground shadow-sm"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <PageHeader
        variant="banner"
        width="max-w-7xl"
        title={t("assignmentsPage.title")}
        subtitle={isTeacher ? t("assignmentsPage.introTeacher") : t("assignmentsPage.introStudent")}
        actions={
          <div className="flex flex-wrap gap-2">
            {!isTeacher && (
              <CalendarExportDialog
                trigger={(open) => (
                  <Button variant="ghost" onClick={open} className="bg-white/25 text-inherit hover:bg-white/35 hover:text-inherit border-0 h-11 rounded-lg px-5 gap-2">
                    <CalendarPlus className="w-4 h-4" />
                    {t("calendarExport.button")}
                  </Button>
                )}
              />
            )}
            <Button variant="ghost" onClick={fetchData} disabled={loading} className="bg-white/25 text-inherit hover:bg-white/35 hover:text-inherit border-0 h-11 rounded-lg px-5 gap-2">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
              {t("common.refresh")}
            </Button>
          </div>
        }
      />

      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-12 pb-10">
        {/* Onglets + recherche (chevauchent le bandeau) */}
        <div className="mb-6 sm:mb-8 flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-border bg-card p-2 sm:p-3 shadow-lg">
          <div className="flex gap-1 w-full md:w-auto rounded-xl bg-muted p-1" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "a-faire"}
              onClick={() => handleTabChange("a-faire")}
              className={tabClass(activeTab === "a-faire")}
            >
              <ListTodo className="w-4 h-4" />
              {isTeacher ? t("assignmentsPage.toGrade") : t("assignmentsPage.todo")}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "termines"}
              onClick={() => handleTabChange("termines")}
              className={tabClass(activeTab === "termines")}
            >
              <ClipboardCheck className="w-4 h-4" />
              {isTeacher ? t("assignmentsPage.finished") : t("assignmentsPage.submissions")}
            </button>
          </div>

          <div className="relative w-full md:max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                isTeacher
                  ? t("assignmentsPage.searchTeacher")
                  : selectedCourseGroup
                    ? t("assignmentsPage.searchInCourse")
                    : t("coursesPage.searchPlaceholder")
              }
              aria-label={t("common.search")}
              className="pl-11 bg-background border-border h-11 text-sm rounded-xl"
            />
          </div>
        </div>

        {loading ? (
          <SkeletonGrid />
        ) : error ? (
          <div className="rounded-2xl border border-border bg-card">
            <ErrorState error={error} title={t("assignmentsPage.loadError")} onRetry={fetchData} />
          </div>
        ) : !isTeacher && selectedCourseGroup ? (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300">
            <button
              type="button"
              onClick={() => setSelectedCourseGroup(null)}
              className="flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-primary mb-6 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              {t("assignmentsPage.backToCourses")}
            </button>

            <div className="flex items-center gap-3 mb-6">
              <div className="shrink-0 w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center">
                <BookOpen className="w-6 h-6 text-primary" />
              </div>
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-foreground break-words">{selectedCourseGroup.course.title}</h2>
                <p className="text-sm text-muted-foreground">
                  {t("assignmentsPage.count", { count: selectedCourseGroup.assignments.length })} ·{" "}
                  {activeTab === "a-faire" ? t("assignmentsPage.todo") : t("assignmentsPage.submissions")}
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
                    onClick={() => ouvrirDevoir(assignment)}
                  />
                ))}
            </div>
          </div>
        ) : filteredList.length > 0 ? (
          <div className="animate-in fade-in duration-500">
            {isTeacher ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                {filteredList.map((assignment) => (
                  <AssignmentCard
                    key={assignment.id}
                    assignment={assignment}
                    role={role}
                    onClick={() => ouvrirDevoir(assignment)}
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
          <div className="flex flex-col items-center justify-center py-14 sm:py-20 px-4 bg-card border border-dashed border-border rounded-2xl">
            <CheckCircle className="w-10 h-10 text-success mb-4" />
            <p className="text-foreground font-bold">{t("common.noResults")}</p>
            <p className="text-muted-foreground text-sm mt-1 text-center max-w-md">
              {activeTab === "a-faire"
                ? t("assignmentsPage.emptyTodo")
                : isTeacher
                  ? t("assignmentsPage.emptyFinished")
                  : t("assignmentsPage.emptySubmissions")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}