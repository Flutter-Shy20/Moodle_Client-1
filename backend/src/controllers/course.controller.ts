// src/controllers/course.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext, requireMoodleToken } from "../middlewares/authenticate.js";
import { errorMessage, statusOf } from "../utils/errors.js";
import * as courseService from "../services/course.service.js";

// ─── ONLINE ──────────────────────────────────────────────────

// GET /api/courses/catalogue?search=&categoryId=&page=&perPage=
export const getCatalogue: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { search, categoryId, page, perPage } = req.query;
  const result = await courseService.getCatalogue(requireMoodleToken(auth), {
    search:     typeof search === "string" ? search : "",
    categoryId: categoryId ? Number(categoryId) : undefined,
    page:       page       ? Number(page)       : 0,
    perPage:    perPage    ? Number(perPage)     : 20,
  });
  res.json(result);
};

// POST /api/courses/:serverId/enroll
export const enrollCourse: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseServerId = Number(req.params.serverId);
  if (!courseServerId) return res.status(400).json({ error: "Invalid course server ID" });

  const result = await courseService.enrollCourse(auth.prisma, requireMoodleToken(auth), courseServerId);
  res.status(201).json(result);
};

// DELETE /api/courses/:serverId/enroll
export const unenrollCourse: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courseServerId = Number(req.params.serverId);
  if (!courseServerId) return res.status(400).json({ error: "Invalid course server ID" });

  const result = await courseService.unenrollCourse(auth.prisma, requireMoodleToken(auth), courseServerId);
  res.json(result);
};

// ─── OFFLINE ─────────────────────────────────────────────────
export const createLocalCourse: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { title, shortName, summary, categoryId, numSections } = req.body;
  const file = req.file; // Géré par Multer

  if (!title) {
    return res.status(400).json({ error: "title is required" });
  }
  
  try {
    const course = await courseService.createCourseLocally(
      auth.prisma,
      auth.user.email,
      {
        title,
        shortName,
        summary,
        categoryId: categoryId ? Number(categoryId) : 1, // Par défaut 1 selon la demande
        numSections: numSections ? Number(numSections) : 1,
      },
      file
    );
    res.status(201).json({ message: "Course created locally. Ready for sync.", course });
  } catch (err) {
    res.status(statusOf(err)).json({ error: errorMessage(err) });
  }
};

export const getLocalCourses: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const courses = await courseService.getLocalCourses(auth.prisma);
  res.json({ courses });
};

export const getLocalCourseById: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const course = await courseService.getLocalCourseById(auth.prisma, Number(req.params.id));
  res.json({ course });
};

export const getLocalAssignments: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const assignments = await courseService.getLocalAssignmentsByCourse(auth.prisma, Number(req.params.id));
  res.json({ assignments });
};

// Remplace getLocalResources
export const getLocalFiles: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const files = await courseService.getLocalFilesByCourse(auth.prisma, Number(req.params.id));
  res.json({ files });
};

export const getLocalGrades: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const grades = await courseService.getLocalGradesByCourse(auth.prisma, Number(req.params.id));
  res.json({ grades });
};

export const getLocalSections: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const sections = await courseService.getLocalSectionsByCourse(auth.prisma, Number(req.params.id));
  res.json({ sections });
};

export const createLocalSection: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const localCourseId = Number(req.params.id);
  const { name } = req.body ?? {};

  if (!Number.isSafeInteger(localCourseId) || localCourseId <= 0) {
    return res.status(400).json({ error: "Identifiant de cours invalide." });
  }
  if (typeof name !== "string") {
    return res.status(400).json({ error: "Le nom de la section est obligatoire." });
  }

  const section = await courseService.createLocalSection(auth.prisma, localCourseId, name);
  res.status(201).json({ section });
};

// Nouvel endpoint pour le calendrier
export const getLocalEvents: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const events = await courseService.getLocalEventsByCourse(auth.prisma, Number(req.params.id));
  res.json({ events });
};

export const getLocalParticipants: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const participants = await courseService.getLocalParticipantsByCourse(auth.prisma, Number(req.params.id));
  res.json({ participants });
};
