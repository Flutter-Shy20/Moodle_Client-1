// src/routes/calendar.routes.ts
import { Router } from "express";
import * as calendarController from "../controllers/calendar.controller.js";

const router = Router();


router.get("/", calendarController.getEvents);
router.post("/", calendarController.createEvent);
router.put("/:id", calendarController.updateEvent);
router.delete("/:id", calendarController.deleteEvent);

export default router;