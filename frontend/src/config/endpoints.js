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
    logout:       "/auth/logout",          // POST — ferme toutes les sessions du profil
    me:           "/auth/me",              // GET / PATCH
    password:     "/auth/me/password",     // PATCH { currentPassword, newPassword }
    avatar:       "/auth/me/avatar",       // PUT { image } / DELETE — photo de profil locale
    resetPassword: "/auth/profiles/reset-password", // POST { username, serverPassword, newPassword } — public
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
    sections:     (courseId) => `/courses/${id(courseId)}/sections`, // GET / POST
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
    storage:      "/files/storage",                      // GET : place utilisée, par cours
    freeSpace:    "/files/free-space",                   // POST { courseId }
    removeLocal:  (fileId) => `/files/${id(fileId)}/local`, // DELETE : retire la copie hors ligne
  },

  notes: {
    root:   "/notes",                                        // GET ?courseId= : notes personnelles
    module: (moduleId) => `/notes/modules/${id(moduleId)}`,  // PUT { content } ; texte vide = suppression
    byId:   (noteId) => `/notes/${id(noteId)}`,              // DELETE
  },
  forums: {
    root:        "/forums",                                                   // GET ?courseId=
    discussions: (forumId) => `/forums/${id(forumId)}/discussions`,           // GET ; POST { subject, message }
    discussion:  (discussionId) => `/forums/discussions/${id(discussionId)}`, // GET (marque comme lue)
    replies:     (postId) => `/forums/posts/${id(postId)}/replies`,           // POST { message }
    post:        (postId) => `/forums/posts/${id(postId)}`,                   // DELETE (envoi en attente)
  },

  reading: {
    recent: "/reading/recent",                               // GET ?limit= : fichiers ouverts récemment
    file:   (fileId) => `/reading/files/${id(fileId)}`,      // GET / PUT { position?, total? } / DELETE
  },

  audit: {
    list:    "/audit",                                       // GET ?category=&status=&from=&to=&cursor=&limit= : journal d'activité
    summary: "/audit/summary",                               // GET : connexions récentes, échecs sur 30 jours
  },

  completion: {
    progress: "/completion/progress",                                   // GET ?courseId= : avancement par cours
    module:   (moduleId) => `/completion/modules/${id(moduleId)}`,      // PUT { completed } : case « Terminé »
  },

  sync: {
    start:    "/sync/start",
    status:   "/sync/status",
    logs:     "/sync/logs",
    pending:  "/sync/pending",   // GET : modifications pas encore envoyées à Moodle
    progress: (syncId) => `/sync/${id(syncId)}/progress`,
    // Synchronisation automatique : le backend décide quand synchroniser
    auto: {
      start:   "/sync/auto/start",     // POST : activer après la connexion
      stop:    "/sync/auto/stop",      // POST : arrêter à la déconnexion
      trigger: "/sync/auto/trigger",   // POST { reason } : retour réseau, retour sur l'onglet...
      status:  "/sync/auto/status",    // GET : état + battement (appelé toutes les 10 s)
    },
  },
};

export default ENDPOINTS;
