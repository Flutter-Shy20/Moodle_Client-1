// src/sync/pull/pullCalendarEvents.ts
import { moodleFetch } from "../../config/moodleApi.js";
import { diagnose, diagnoseNew, SyncCase } from "../diagnose.js";
import { resolveConflict } from "../resolve.js";
import type { PullStep } from "../types.js";
import { errorMessage } from "../../utils/errors.js";
import type { MoodleCalendarEventsResponse } from "../../types/moodle.js";
import { sanitizeHtmlContent } from "../../utils/html.js";

export const pullCalendarEvents: PullStep = async ({ prisma, token, cursor, servertime, emitter }) => {
  emitter.emit("progress", { step: "PULL", entity: "calendar_events", status: "start" });

  // 1. Récupérer les ID serveur des cours activés pour la synchro
  const enrollments = await prisma.courseEnrollment.findMany({ where: { syncEnabled: true } });
  const courseServerIds = enrollments.map(e => e.courseServerId);

  // S'il n'y a aucun cours, on force au moins un tableau vide pour ne pas faire planter Moodle,
  // mais on demande toujours les événements utilisateur et site.
  const params = {
    events: {
      courseids: courseServerIds.length > 0 ? courseServerIds : [],
    },
    options: {
      userevents: 1, // Récupérer les événements personnels de l'utilisateur
      siteevents: 1, // Récupérer les événements globaux du site
    }
  };

  let pulled = 0;
  let conflicts = 0;

  try {
    const { data: result } = await moodleFetch<MoodleCalendarEventsResponse>("core_calendar_get_calendar_events", params, token);
    const events = result.events || [];

    for (const event of events) {
      const serverTimemodified = event.timemodified ?? 0;

      // 2. Gestion de la liaison au Cours
      let localCourseId: number | null = null;
      if (event.courseid && event.courseid > 0) {
        // Attention : event.courseid est l'ID Moodle. Il faut trouver notre ID local.
        const localCourse = await prisma.course.findUnique({ 
          where: { server_id: event.courseid } 
        });
        if (localCourse) {
          localCourseId = localCourse.id;
        }
      }

      // 3. Diagnostic Offline-First
      const local = await prisma.calendarEvent.findFirst({ where: { server_id: event.id } });
      let action = local ? diagnose(local, serverTimemodified, cursor) : diagnoseNew();

      if (action === SyncCase.CONFLICT) {
        // En général, le calendrier est géré par le serveur (profs/admin). 
        // Si vous permettez la création d'événements 100% locaux plus tard, ajustez resolveConflict("event").
        action = resolveConflict("event"); // Typiquement -> PULL
        conflicts++;
      }

      // 4. Écriture en base locale
      if (action === SyncCase.PULL) {
        await prisma.calendarEvent.upsert({
          where:  { server_id: event.id },
          update: {
            name:                event.name,
            description:         sanitizeHtmlContent(event.description),
            eventType:           event.eventtype,
            timeStart:           event.timestart,
            timeDuration:        event.timeduration ?? 0,
            courseId:            localCourseId,
            server_timemodified: serverTimemodified,
            sync_status:         "SYNCED",
            last_synced_at:      servertime,
          },
          create: {
            server_id:           event.id,
            name:                event.name,
            description:         sanitizeHtmlContent(event.description),
            eventType:           event.eventtype,
            timeStart:           event.timestart,
            timeDuration:        event.timeduration ?? 0,
            courseId:            localCourseId,
            server_timemodified: serverTimemodified,
            sync_status:         "SYNCED",
            last_synced_at:      servertime,
          },
        });
        pulled++;
      }
    }

    // 5. Suppressions faites sur Moodle : un événement synchronisé qui n'est plus renvoyé
    // a été supprimé (ou masqué) sur le serveur. Moodle renvoie tous les événements, sans
    // limite de date, pour les cours demandés + les événements perso et site : on ne
    // supprime que dans ce périmètre, et jamais une modification locale non envoyée.
    const serverIds = events.map((e) => e.id);
    const { count: deleted } = await prisma.calendarEvent.deleteMany({
      where: {
        server_id:   { not: null, notIn: serverIds },
        sync_status: "SYNCED",
        OR: [
          { courseId: null },
          { course: { server_id: { in: courseServerIds } } },
        ],
      },
    });
    pulled += deleted;
  } catch (err) {
    emitter.emit("progress", { step: "PULL_ERROR", entity: "calendar_events", error: errorMessage(err) });
  }

  emitter.emit("progress", { step: "PULL", entity: "calendar_events", status: "done", pulled, conflicts });
  return { pulled, conflicts };
};
