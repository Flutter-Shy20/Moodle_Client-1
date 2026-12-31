export const PATHS = {

  // Zone publique (avec header/footer site)
  public: {
    home:     "/",
  },

  // Zone auth (sans layout)
  auth: {
    login:    "/login",
  },

  // Zone application / dashboard
  app: {
    dashboard: "/app",
    profile:   "/app/profile",
    settings:  "/app/settings",
    sync:      "/app/sync",
    notes:     "/app/notes",
    activity:  "/app/activity",
    assignment: "/app/assignment",
    course:"/app/course",
    mediatheque: "/app/mediatheque",
    // Une adresse par cours et par devoir : actualiser et « Précédent » fonctionnent.
    courseDetail:     (id) => `/app/course/${id}`,
    // Cours du catalogue Moodle (« Explorer ») : pas encore dans la base locale, donc
    // pas d'id local ; on les retrouve par leur id Moodle (serverId).
    catalogueCourse:  (serverId) => `/app/course/catalogue/${serverId}`,
    assignmentDetail: (id) => `/app/assignment/${id}`,
    // Lecteur PDF / vidéo qui reprend là où l'on s'était arrêté
    reader:           (fileId) => `/app/read/${fileId}`,
    // Forums d'un cours : liste des discussions, puis une discussion
    forum:            (forumId) => `/app/forums/${forumId}`,
    forumDiscussion:  (discussionId) => `/app/forums/discussions/${discussionId}`,
  },
};