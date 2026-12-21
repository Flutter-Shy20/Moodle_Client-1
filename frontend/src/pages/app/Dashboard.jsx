// pages/DashboardPage.tsx
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Calender from "@/components/content/Calender";
import { Chronologie } from "@/components/content/Chronologie";
import apiClient from "@/client/apiClient";
import { formatEventsForCalendar } from "@/services/events.service";
import { ENDPOINTS } from "@/config/endpoints";
// AJout d'import
import { useNavigate } from "react-router-dom";
import { BookOpen, Clock, FolderDown, PlusCircle, ArrowUpRight } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { PATHS } from "@/router/paths";
// import { getFiles } from "@/services/files.service";

export default function Dashboard() {
  // Ajout de la logique de recuperation des compteurs
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isTeacher, isAdmin } = useUserRole();
  const isStaff = isTeacher || isAdmin;

  // const [stats, setStats] = useState({ courses: 0, files: 0, loading: true });

  const [courses, setCourses] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editEvent, setEditEvent] = useState(null);
  const [filesCount, setFilesCount] = useState(0);

  useEffect(() => {
    loadDashboardData();
    apiClient
      .get(ENDPOINTS.files.root)
      .then((res) => {
        const list = Array.isArray(res) ? res : res?.files || res?.data || [];
        setFilesCount(list.length);
      })
      .catch(() => setFilesCount(0));
  }, []);

/*
  useEffect(() => {
    loadDashboardData();
  }, []);
*/

  async function loadDashboardData() {
    try {
      setLoading(true);
      setError(null);

      // 🔵 Appel 1: Récupérer tous les cours de l'utilisateur
      const coursesResponse = await apiClient.get(ENDPOINTS.courses.root);
      const fetchedCourses = coursesResponse.courses || [];
      setCourses(fetchedCourses);

      // 🟢 Appel 2: Récupérer tous les événements (y compris personnels, site et cours)
      const eventsResponse = await apiClient.get(ENDPOINTS.events.root);
      const fetchedEvents = eventsResponse.events || [];
      const formattedEvents = formatEventsForCalendar(fetchedEvents);

      const enrichedEvents = formattedEvents.map((event) => {
        const rawEvent = fetchedEvents.find((e) => e.id === event.id);
        const courseTitle = rawEvent?.course?.title || (event.courseId ? t("calendar.course") : null);
        return {
          ...event,
          courseName: courseTitle
        };
      });

      setEvents(enrichedEvents);
    } catch (err) {
      setError(err.message || t("dashboard.loadError"));
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-4rem)] bg-background flex items-center justify-center">
        <div className="text-center rounded-2xl border border-border bg-card px-10 py-8 shadow-sm">
          <div className="animate-spin w-12 h-12 border-4 border-primary/25 border-t-primary rounded-full mx-auto mb-4"></div>
          <p className="text-muted-foreground font-medium">{t("dashboard.loading")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-4rem)] bg-background">
      <div className="max-w-[1400px] mx-auto px-6 py-8">
        <div className="mb-8 rounded-2xl border border-border bg-card/70 px-6 py-5 shadow-sm">
          <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("dashboard.title")}</h1>
          <p className="text-muted-foreground text-sm mt-1.5 font-medium">
            {t("dashboard.subtitle")}
          </p>
        </div>

        {error && (
          <div className="mb-6 mx-auto rounded-xl border border-destructive/20 bg-destructive/10 p-4 text-sm font-medium text-destructive shadow-sm">
            {error}
          </div>
        )}

        {/* Bannière d'accueil et cartes de synthèse KPIs */}
        <div className="mb-6 space-y-4">
          {/* Bannière d'accueil */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-border bg-card p-5">
            <div>
              <h1 className="text-2xl font-bold text-foreground">
                Bonjour, {user?.fullname || user?.username || "Utilisateur"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {isStaff ? "Espace Enseignant & Gestion" : "Votre espace d'apprentissage Moodle"}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => navigate(PATHS.app.courses)}
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-background hover:bg-muted px-4 py-2 text-sm font-medium cursor-pointer"
              >
                <BookOpen className="h-4 w-4 text-primary" /> Mes cours
              </button>
              {isStaff && (
                <button
                  onClick={() => navigate("/app/course/create")}
                  className="inline-flex items-center gap-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold cursor-pointer"
                >
                  <PlusCircle className="h-4 w-4" /> Créer un cours
                </button>
              )}
            </div>
          </div>

          {/* 3 Cartes de synthèse */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div
              onClick={() => navigate(PATHS.app.courses)}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 hover:border-primary/50 cursor-pointer transition-colors"
            >
              <div>
                <p className="text-xs text-muted-foreground">Cours actifs</p>
                <p className="text-2xl font-bold text-foreground">{courses.length}</p>
              </div>
              <BookOpen className="h-6 w-6 text-primary" />
            </div>

            <div
              onClick={() => navigate(PATHS.app.assignment)}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 hover:border-primary/50 cursor-pointer transition-colors"
            >
              <div>
                <p className="text-xs text-muted-foreground">Évaluations & Devoirs</p>
                <p className="text-sm font-semibold text-foreground mt-1 flex items-center gap-1">
                  Accéder <ArrowUpRight className="h-4 w-4 text-primary" />
                </p>
              </div>
              <Clock className="h-6 w-6 text-amber-500" />
            </div>

            <div
              onClick={() => navigate(PATHS.app.mediatheque)}
              className="flex items-center justify-between rounded-2xl border border-border bg-card p-4 hover:border-primary/50 cursor-pointer transition-colors"
            >
              <div>
                <p className="text-xs text-muted-foreground">Ressources hors-ligne</p>
                <p className="text-2xl font-bold text-foreground">{filesCount}</p>
              </div>
              <FolderDown className="h-6 w-6 text-emerald-500" />
            </div>
          </div>
        </div>

        <div className="flex flex-col xl:flex-row gap-8 items-start">
          <div className="w-full xl:w-[350px] shrink-0 xl:sticky xl:top-24">
            <Chronologie events={events} onEventClick={setEditEvent} />
          </div>

          <div className="flex-1 w-full min-w-0 rounded-2xl border border-border bg-card shadow-sm p-2 sm:p-4">
            <Calender
              events={events}
              courses={courses}
              onEventCreated={loadDashboardData}
              editEvent={editEvent}
              onEditEventClose={() => setEditEvent(null)}
              onEventClick={setEditEvent}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
