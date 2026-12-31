// src/services/course.service.ts

import { moodleFetch } from "../config/moodleApi.js";
import { HttpError } from "../utils/errors.js";
import type { UserDb } from "../config/db.js";
import type { Prisma } from "../../prisma/user/generated/index.js";
import type { MoodleCourse, MoodleSelfEnrolResult } from "../types/moodle.js";
import { sanitizeHtmlContent } from "../utils/html.js";

export interface CatalogueOptions {
  search?: string;
  categoryId?: number;
  page?: number;
  perPage?: number;
}

export interface CreateCourseInput {
  title: string;
  shortName?: string;
  summary?: string;
  categoryId: number;
  numSections: number;
}

/** Fichier reçu par multer (memoryStorage) */
export type UploadedFile = Express.Multer.File;

// ─── ONLINE (Inchangé, code parfait) ─────────────────────────
// Note : search, categoryId, page et perPage ne sont pas encore exploités (filtrage à implémenter)
export const getCatalogue = async (token: string, _options: CatalogueOptions = {}) => {
  const { data } = await moodleFetch<MoodleCourse[]>("core_course_get_courses", {}, token);
  const realCourses = data.filter(course => course.format !== "site");
  return {
    total:   realCourses.length ?? 0,
    courses: (realCourses ?? []).map(_formatCatalogCourse),
  };
};

export const enrollCourse = async (prisma: UserDb, token: string, courseServerId: number) => {
  const existing = await prisma.courseEnrollment.findUnique({ where: { courseServerId } });
  if (existing?.enrolledOnServer) {
    throw new HttpError(409, "Already enrolled in this course");
  }
  const { data } = await moodleFetch<MoodleSelfEnrolResult>("enrol_self_enrol_user", { courseid: courseServerId }, token);
  if (data?.status !== true) {
    throw new HttpError(400, data?.warnings?.[0]?.message ?? "Enrollment failed on server");
  }
  const enrollment = await prisma.courseEnrollment.upsert({
    where:  { courseServerId },
    update: { enrolledOnServer: true, syncEnabled: true },
    create: { courseServerId, enrolledOnServer: true, syncEnabled: true },
  });
  return { enrollment, message: "Enrolled successfully. Run sync to download course content." };
};

export const unenrollCourse = async (prisma: UserDb, _token: string, courseServerId: number) => {
  const enrollment = await prisma.courseEnrollment.findUnique({ where: { courseServerId } });
  if (!enrollment) {
    throw new HttpError(404, "Not enrolled in this course");
  }
  await prisma.courseEnrollment.update({
    where: { courseServerId },
    data:  { syncEnabled: false },
  });
  return { message: "Course sync disabled. Local data retained." };
};

// ─── OFFLINE (Adapté au nouveau schéma Prisma) ───────────────

import fs from "fs";
import path from "path";
import { getUserMediaDir } from "../utils/storage.js";
import { writeMediaFile } from "../utils/mediaCrypto.js";

export const createCourseLocally = async (
  prisma: UserDb,
  userEmail: string,
  courseData: CreateCourseInput,
  file?: UploadedFile
) => {
  const { title, shortName, summary, categoryId, numSections } = courseData;

  let localImagePath: string | null = null;

  if (file) {
    const mediaDir = getUserMediaDir(userEmail);
    const coursesSubDir = path.join(mediaDir, "courses");
    if (!fs.existsSync(coursesSubDir)) {
      fs.mkdirSync(coursesSubDir, { recursive: true });
    }

    const filenameRaw = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    const relativeFilename = `course_${Date.now()}_${filenameRaw}`;
    const fullPath = path.join(coursesSubDir, relativeFilename);
    
    await writeMediaFile(userEmail, fullPath, file.buffer); // chiffré sur le disque
    localImagePath = path.join("courses", relativeFilename).replace(/\\/g, "/");
  }

  const course = await prisma.course.create({
    data: {
      title,
      shortName: shortName || title.substring(0, 10).trim(),
      summary: sanitizeHtmlContent(summary),
      categoryId,
      imageUrl: localImagePath,
      visible: true,
      sync_status: "PENDING_PUSH"
    }
  });

  // Création des sections
  const sectionsData: Prisma.SectionCreateManyInput[] = [];
  // Section 0 est généralement "Généralités"
  sectionsData.push({
    courseId: course.id,
    name: "Général",
    sectionIndex: 0,
    sync_status: "PENDING_PUSH"
  });

  for (let i = 1; i <= numSections; i++) {
    sectionsData.push({
      courseId: course.id,
      name: `Section ${i}`,
      sectionIndex: i,
      sync_status: "PENDING_PUSH"
    });
  }

  await prisma.section.createMany({ data: sectionsData });

  // Inscription automatique du créateur pour qu'il voit le cours
  const user = await prisma.localUser.findUnique({ where: { email: userEmail } });
  if (user) {
    await prisma.courseParticipant.create({
      data: {
        courseId: course.id,
        moodleUserId: user.moodleUserId || -1,
        fullname: user.name,
        email: user.email,
        role: "TEACHER",
      }
    });
    
    // Si nous voulons simuler l'enrollment local pour s'assurer qu'il s'affiche dans getLocalCourses
    // Par contre CourseEnrollment utilise courseServerId, qui est nul pour l'instant !
    // Donc getLocalCourses doit aussi retourner les cours créés localement (où server_id est null)
  }

  return prisma.course.findUnique({
    where: { id: course.id },
    include: { sections: true }
  });
};

export const getLocalCourses = async (prisma: UserDb) => {
  const enrollments = await prisma.courseEnrollment.findMany({
    where: { syncEnabled: true },
    select: { courseServerId: true },
  });
  const serverIds = enrollments.map(e => e.courseServerId);

  return prisma.course.findMany({
    where: {
      OR: [
        { server_id: { in: serverIds } },
        { server_id: null } // Inclus les cours créés hors-ligne non encore synchronisés
      ]
    },
    orderBy: { title: "asc" },
  });
};

export const getLocalCourseById = async (prisma: UserDb, localId: number) => {
  const course = await prisma.course.findUnique({
    where:   { id: localId },
    include: {
      grades:      true,
      events:      { orderBy: { timeStart: "asc" } }, // Ajout des événements
    },
  });
  if (!course) {
    throw new HttpError(404, "Course not found locally. Run sync first.");
  }
  return course;
};

export const getLocalAssignmentsByCourse = async (prisma: UserDb, localCourseId: number) => {
  return prisma.assignment.findMany({
    where:   { courseId: localCourseId },
    include: {
      submissions: {
        include: { submittedFiles: true },
      },
      introFiles: true,
    },
    orderBy: { dueDate: "asc" },
  });
};

// NOUVEAU : Récupération centralisée des fichiers physiques du cours
export const getLocalFilesByCourse = async (prisma: UserDb, localCourseId: number) => {
  return prisma.localFile.findMany({
    where: {
      OR: [
        { fileResource: { module: { courseId: localCourseId } } },
        { folderResource: { module: { courseId: localCourseId } } },
        { assignment: { courseId: localCourseId } }
      ]
    },
    orderBy: { filename: "asc" },
  });
};

/**
 * Notes du carnet Moodle pour un cours : une ligne par item et par élève.
 * Enrichies du nom de l'élève (via CourseParticipant), triées par élève puis par item.
 * Un étudiant ne reçoit que ses propres notes depuis Moodle ; un enseignant reçoit celles de tous.
 */
export const getLocalGradesByCourse = async (prisma: UserDb, localCourseId: number) => {
  const [grades, participants] = await Promise.all([
    prisma.grade.findMany({
      where: { courseId: localCourseId },
      orderBy: [{ moodleUserId: "asc" }, { id: "asc" }],
    }),
    prisma.courseParticipant.findMany({
      where: { courseId: localCourseId },
      select: { moodleUserId: true, fullname: true },
    }),
  ]);

  const nameByUserId = new Map(participants.map((p) => [p.moodleUserId, p.fullname]));

  return grades.map((g) => ({
    ...g,
    studentName: g.moodleUserId !== null ? (nameByUserId.get(g.moodleUserId) ?? null) : null,
  }));
};

export const getLocalEventsByCourse = async (prisma: UserDb, localCourseId: number) => {
  return prisma.calendarEvent.findMany({
    where: { courseId: localCourseId },
    orderBy: { timeStart: "asc" }
  });
};

/**
 * Participants d'un cours : enseignants d'abord, puis par nom.
 * L'email n'est renvoyé qu'au personnel enseignant (includeEmail).
 */
export const getLocalParticipantsByCourse = async (
  prisma: UserDb,
  localCourseId: number,
  { includeEmail = false }: { includeEmail?: boolean } = {},
) => {
  const participants = await prisma.courseParticipant.findMany({
    where: { courseId: localCourseId },
    orderBy: { fullname: "asc" },
  });
  const rank = (role: string | null) => (role === "TEACHER" ? 0 : 1);
  return participants
    .sort((a, b) => rank(a.role) - rank(b.role))
    .map((p) => ({
      id:              p.id,
      moodleUserId:    p.moodleUserId,
      fullname:        p.fullname,
      profileImageUrl: p.profileImageUrl,
      role:            p.role,
      ...(includeEmail && { email: p.email }),
    }));
};


// LE SUPER-ENDPOINT (L'arborescence complète pour le Frontend)
export const getLocalSectionsByCourse = async (prisma: UserDb, localCourseId: number) => {
  return prisma.section.findMany({
    where:   { courseId: localCourseId },
    orderBy: { sectionIndex: "asc" },
    include: {
      modules: {
        orderBy:  { sortOrder: "asc" },
        include:  { 
          // Remplacement de l'ancien "resources: true"
          fileResources:   { include: { files: true } },
          folderResources: { include: { files: true } },
          externalUrls:    true,
          assignments:     true,
          completion:      true,
          forum:           { select: { id: true, type: true } }, // forum lisible hors ligne
        },
      },
    },
  });
};

/** Crée une section locale en attente de synchronisation avec Moodle. */
export const createLocalSection = async (
  prisma: UserDb,
  localCourseId: number,
  sectionName: string,
) => {
  if (!Number.isSafeInteger(localCourseId) || localCourseId <= 0) {
    throw new HttpError(400, "Identifiant de cours invalide.");
  }

  const name = sectionName.trim();
  if (!name || name.length > 255) {
    throw new HttpError(400, "Le nom de la section doit contenir entre 1 et 255 caractères.");
  }

  const course = await prisma.course.findUnique({ where: { id: localCourseId }, select: { id: true } });
  if (!course) {
    throw new HttpError(404, "Cours introuvable.");
  }

  const highestSection = await prisma.section.aggregate({
    where: { courseId: localCourseId },
    _max: { sectionIndex: true },
  });
  const sectionIndex = (highestSection._max.sectionIndex ?? -1) + 1;

  return prisma.section.create({
    data: {
      courseId: localCourseId,
      name,
      sectionIndex,
      sync_status: "PENDING_PUSH",
    },
  });
};

// ─── Helpers ─────────────────────────────────────────────────
const _formatCatalogCourse = (c: MoodleCourse) => ({
  serverId:    c.id,
  title:       c.fullname,
  shortName:   c.shortname,
  summary:     sanitizeHtmlContent(c.summary),
  categoryId:  c.categoryid,
  imageUrl:    c.courseimage ?? null,
  startDate:   c.startdate  ?? null,
  endDate:     c.enddate    ?? null,
  visible:     Boolean(c.visible ?? 1),
});
