// src/routes/course.routes.ts
import { Router } from "express";
import * as course from "../controllers/course.controller.js";
import { authorize } from "../middlewares/authorize.js";
import { STAFF_ROLES } from "../types/auth.js";
import * as fileController from "../controllers/file.controller.js";
import { courseImageUpload } from "../middlewares/upload.js";

const router = Router();


// ── Online (nécessite connexion Moodle) ──────────────────────
router.get("/catalogue",             course.getCatalogue);
router.post("/:serverId/enroll",     course.enrollCourse);
router.delete("/:serverId/enroll",   course.unenrollCourse);

// ── Offline (lecture locale) ─────────────────────────────────
// Création de cours : enseignants et admins uniquement (authorize AVANT multer)
router.post("/", authorize(...STAFF_ROLES), courseImageUpload.single("image"), course.createLocalCourse);
router.get("/",                      course.getLocalCourses);
router.get("/:id",                   course.getLocalCourseById);
router.get("/:id/assignments",       course.getLocalAssignments);
router.get("/:id/files",             course.getLocalFiles);   // Remplace /resources
router.get("/:id/sections",          course.getLocalSections); // Le Super-Endpoint
router.post("/:id/sections", authorize(...STAFF_ROLES), course.createLocalSection);
router.get("/:id/grades",            course.getLocalGrades);
router.get("/:id/events",            course.getLocalEvents);  // Nouveau
router.get("/:id/participants",      course.getLocalParticipants); // Participants

export default router;
