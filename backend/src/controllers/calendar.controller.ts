// src/controllers/calendar.controller.ts
import type { RequestHandler } from "express";
import { getAuthContext } from "../middlewares/authenticate.js";
import * as calendarService from "../services/calendar.service.js";
import { validateEvent } from "../validators/calendar.validator.js";

// GET /api/v1/events
export const getEvents: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const events = await calendarService.getLocalEvents(auth.prisma, req.query);
  res.json({ events });
};

// POST /api/v1/events
export const createEvent: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { name, description, timeStart, timeDuration, courseId } = req.body;
  
  const { errors, parsedStart, parsedDuration, parsedCourseId } = validateEvent({ name, timeStart, timeDuration, courseId });
  if (errors.length > 0) return res.status(400).json({ errors });

  const event = await calendarService.createLocalEvent(auth.prisma, {
    name, description, parsedStart, parsedDuration, parsedCourseId
  });

  res.status(201).json({ message: "Événement créé localement.", event });
};

// PUT /api/v1/events/:id
export const updateEvent: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const { name, description, timeStart, timeDuration, courseId } = req.body;
  const eventId = String(req.params.id);

  // On permet une mise à jour partielle, donc on ne valide que si les champs sont fournis
  const validationPayload = {
    name: name ?? "Keep_Name", // Bypass basique du required si non fourni
    timeStart: timeStart ?? 1, // Bypass basique du required si non fourni
    timeDuration, courseId
  };

  const { errors, parsedDuration, parsedCourseId } = validateEvent(validationPayload);
  
  if (errors.length > 0) return res.status(400).json({ errors });

  const updatedEvent = await calendarService.updateLocalEvent(auth.prisma, eventId, {
    name, description, 
    parsedStart: timeStart ? Number(timeStart) : undefined, 
    // Champs absents du body = inchangés (le validateur renvoie 0 / null par défaut)
    parsedDuration: timeDuration !== undefined ? parsedDuration : undefined,
    parsedCourseId: courseId !== undefined ? parsedCourseId : undefined
  });

  res.json({ message: "Événement mis à jour localement.", event: updatedEvent });
};

// DELETE /api/v1/events/:id
export const deleteEvent: RequestHandler = async (req, res) => {
  const auth = getAuthContext(req);
  const result = await calendarService.deleteLocalEvent(auth.prisma, String(req.params.id));
  res.json(result);
};