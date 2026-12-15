/**
 * Carte centrale des endpoints de l'API backend.
 * ───────────────────────────────────────────────
 * Miroir de backend/src/routes/index.ts (ROUTE_MODULES).
 * Tous les chemins sont relatifs à API_CONFIG.baseURL (".../api/v1").
 * Règle : aucun chemin d'API écrit en dur ailleurs dans le frontend,
 * toujours passer par ENDPOINTS.xxx.
 *
 * En développement, GET /api/v1/routes liste les routes réellement montées
 * côté backend : pratique pour vérifier que cette carte est à jour.
 */

const id = (value) => encodeURIComponent(value);

export const ENDPOINTS = {
  health: "/health",

  auth: {
    profiles:     "/auth/profiles",        // GET (liste) / POST (création) — public
    login:        "/auth/login",           // POST — public
    me:           "/auth/me",              // GET / PATCH
    password:     "/auth/me/password",     // PATCH { currentPassword, newPassword }
    refreshToken: "/auth/server-token/refresh",
    moodleStatus: "/auth/moodle-status",
  },

  courses: {
    root:         "/courses",                                  // GET (locaux) / POST (création)
    catalogue:    "/courses/catalogue",
    enroll:       (serverId) => `/courses/${id(serverId)}/enroll`, // POST / DELETE
    byId:         (courseId) => `/courses/${id(courseId)}`,
    assignments:  (courseId) => `/courses/${id(courseId)}/assignments`,
    files:        (courseId) => `/courses/${id(courseId)}/files`,
    sections:     (courseId) => `/courses/${id(courseId)}/sections`, // GET (POST pas encore implémenté côté backend)
    grades:       (courseId) => `/courses/${id(courseId)}/grades`,
    events:       (courseId) => `/courses/${id(courseId)}/events`,
    participants: (courseId) => `/courses/${id(courseId)}/participants`,
  },

  modules: {
    create: (courseId, sectionId) => `/modules/courses/${id(courseId)}/sections/${id(sectionId)}`,
  },

  assignments: {
    draft:  (assignmentId) => `/assignments/${id(assignmentId)}/draft`,
    submit: (assignmentId) => `/assignments/${id(assignmentId)}/submit`,
  },

  submissions: {
    root:  "/submissions",
    grade: (submissionId) => `/submissions/${id(submissionId)}/grade`,
  },

  events: {
    root: "/events",
    byId: (eventId) => `/events/${id(eventId)}`,
  },

  files: {
    root:         "/files",
    serve:        (fileId) => `/files/${id(fileId)}/serve`,
    download:     (fileId) => `/files/${id(fileId)}/download`,
    downloadBulk: "/files/download-bulk",
  },

  sync: {
    start:    "/sync/start",
    status:   "/sync/status",
    logs:     "/sync/logs",
    progress: (syncId) => `/sync/${id(syncId)}/progress`,
  },
};

export default ENDPOINTS;
