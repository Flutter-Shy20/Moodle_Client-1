// pages/DashboardPage.tsx
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import Calender from "@/components/content/Calender";
import { Chronologie } from "@/components/content/Chronologie";
import apiClient from "@/client/apiClient";
import { formatEventsForCalendar } from "@/services/events.service";
import { ENDPOINTS } from "@/config/endpoints";

export default function Dashboard() {
  const { t } = useTranslation();
  const [courses, setCourses] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editEvent, setEditEvent] = useState(null);

  useEffect(() => {
    loadDashboardData();
  }, []);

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
