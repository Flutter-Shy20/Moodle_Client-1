// src/services/calendar.service.ts
import { HttpError } from "../utils/errors.js";
import type { UserDb } from "../config/db.js";
import type { Prisma } from "../../prisma/user/generated/index.js";
import { sanitizeHtmlContent } from "../utils/html.js";

/** Filtres de GET /events (valeurs brutes issues de req.query) */
export interface EventFilters {
  courseId?: unknown;
  startBefore?: unknown;
  endAfter?: unknown;
}

export interface CreateEventInput {
  name: string;
  description?: string | null;
  parsedStart: number;
  parsedDuration: number;
  parsedCourseId: number | null;
}

/** Mise à jour partielle : undefined = champ inchangé */
export interface UpdateEventInput {
  name?: string;
  description?: string;
  parsedStart?: number;
  parsedDuration?: number;
  parsedCourseId?: number | null;
}

const toInt = (value: unknown): number => parseInt(String(value));

export const getLocalEvents = async (prisma: UserDb, filters: EventFilters = {}) => {
  const { courseId, startBefore, endAfter } = filters;

  // On exclut formellement les événements marqués comme supprimés
  const where: Prisma.CalendarEventWhereInput = { isDeleted: false };

  if (courseId) where.courseId = toInt(courseId);
  
  if (startBefore || endAfter) {
    const timeStart: Prisma.IntFilter = {};
    if (startBefore) timeStart.lte = toInt(startBefore);
    if (endAfter) timeStart.gte = toInt(endAfter);
    where.timeStart = timeStart;
  }

  return prisma.calendarEvent.findMany({
    where,
    orderBy: { timeStart: "asc" },
    include: { course: { select: { id: true, title: true } } }
  });
};

export const createLocalEvent = async (prisma: UserDb, eventData: CreateEventInput) => {
  const { name, description, parsedStart, parsedDuration, parsedCourseId } = eventData;

  return prisma.calendarEvent.create({
    data: {
      name: name.trim(),
      description: sanitizeHtmlContent(description),
      timeStart: parsedStart,
      timeDuration: parsedDuration,
      courseId: parsedCourseId || null,
      eventType: "user", // Forcé : L'étudiant ne crée que des événements personnels
      sync_status: "PENDING_PUSH",
    },
  });
};

export const updateLocalEvent = async (prisma: UserDb, id: string, updateData: UpdateEventInput) => {
  const localEvent = await prisma.calendarEvent.findUnique({ where: { id: toInt(id) } });

  if (!localEvent || localEvent.isDeleted) {
    throw new HttpError(404, "Événement introuvable.");
  }

  if (localEvent.eventType !== "user") {
    throw new HttpError(403, "Vous ne pouvez modifier que vos événements personnels.");
  }

  const { name, description, parsedStart, parsedDuration, parsedCourseId } = updateData;

  return prisma.calendarEvent.update({
    where: { id: localEvent.id },
    data: {
      name: name !== undefined ? name.trim() : localEvent.name,
      description: description !== undefined ? sanitizeHtmlContent(description) : localEvent.description,
      timeStart: parsedStart !== undefined ? parsedStart : localEvent.timeStart,
      timeDuration: parsedDuration !== undefined ? parsedDuration : localEvent.timeDuration,
      courseId: parsedCourseId !== undefined ? parsedCourseId : localEvent.courseId,
      sync_status: "PENDING_PUSH", // Déclenche une mise à jour au prochain PUSH
    },
  });
};

export const deleteLocalEvent = async (prisma: UserDb, id: string) => {
  const localEvent = await prisma.calendarEvent.findUnique({ where: { id: toInt(id) } });

  if (!localEvent || localEvent.isDeleted) {
    throw new HttpError(404, "Événement introuvable.");
  }

  if (localEvent.eventType !== "user") {
    throw new HttpError(403, "Vous ne pouvez supprimer que vos événements personnels.");
  }

  // S'il n'a pas de server_id, il n'existe pas sur Moodle. On peut le détruire physiquement.
  if (!localEvent.server_id) {
    await prisma.calendarEvent.delete({ where: { id: localEvent.id } });
    return { message: "Événement local supprimé définitivement." };
  }

  // Soft Delete : S'il existe sur Moodle, on le marque comme supprimé + PENDING_PUSH
  await prisma.calendarEvent.update({
    where: { id: localEvent.id },
    data: { 
      isDeleted: true, 
      sync_status: "PENDING_PUSH" 
    },
  });

  return { message: "Événement masqué et mis en file d'attente pour suppression sur le serveur." };
};
