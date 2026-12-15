// src/types/moodle.ts
// Réponses des Web Services Moodle utilisées par le backend.
// Seuls les champs exploités par le code sont décrits (Moodle en renvoie davantage).
// Usage : const { data } = await moodleFetch<MoodleSiteInfo>("core_webservice_get_site_info", {}, token);

/** core_webservice_get_site_info */
export interface MoodleSiteInfo {
  userid: number;
  username: string;
  fullname: string;
  firstname: string;
  lastname: string;
  sitename: string;
  siteurl: string;
  userpictureurl?: string;
  lang?: string;
  /** true si l'utilisateur est administrateur du site Moodle */
  userissiteadmin?: boolean;
}

/** Rôle d'un utilisateur dans un cours (core_enrol_get_enrolled_users → roles[]) */
export interface MoodleRole {
  roleid: number;
  name: string;
  shortname: string; // "student" | "editingteacher" | "teacher" | "manager" | ...
  sortorder?: number;
}

/** core_enrol_get_enrolled_users → élément du tableau */
export interface MoodleEnrolledUser {
  id: number;
  username?: string;
  fullname: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  profileimageurl?: string;
  roles?: MoodleRole[];
}

/** core_course_get_courses → élément du tableau */
export interface MoodleCourse {
  id: number;
  fullname: string;
  shortname: string;
  categoryid: number;
  summary: string;
  format: string; // "site" pour la page d'accueil, à exclure
  startdate: number;
  enddate: number;
  visible: number;
  timemodified?: number;
  courseimage?: string;
}

/** core_enrol_get_users_courses → élément du tableau */
export interface MoodleUserCourse {
  id: number;
  fullname: string;
  shortname: string;
  category?: number;
  summary?: string;
  format?: string;
  startdate?: number;
  enddate?: number;
  visible?: number;
  timemodified?: number;
  courseimage?: string;
}

/** enrol_self_enrol_user */
export interface MoodleSelfEnrolResult {
  status: boolean;
  warnings?: MoodleWarning[];
}

/** Avertissements renvoyés par de nombreuses fonctions Moodle */
export interface MoodleWarning {
  item?: string;
  itemid?: number;
  warningcode: string;
  message: string;
}

// ─── Fichiers ────────────────────────────────────────────────

/** Fichier Moodle (contentfiles, introattachments, fichiers de remise...) */
export interface MoodleFile {
  filename: string;
  fileurl: string;
  filepath?: string;
  filesize?: number;
  mimetype?: string;
  timemodified?: number;
}

/** Élément de "contents" d'un module (core_course_get_contents) */
export interface MoodleModuleContent extends MoodleFile {
  type: string; // "file" | "url" | "content"
}

// ─── Structure de cours (core_course_get_contents) ───────────

export interface MoodleCourseModule {
  id: number; // cmid
  name: string;
  modname: string; // "assign" | "resource" | "folder" | "url" | ...
  instance?: number;
  visible?: number;
  url?: string;
  contents?: MoodleModuleContent[];
}

export interface MoodleCourseSection {
  id: number;
  name: string;
  section?: number; // index de la section dans le cours
  summary?: string;
  visible?: number;
  modules?: MoodleCourseModule[];
}

// ─── Calendrier (core_calendar_get_calendar_events) ──────────

export interface MoodleCalendarEvent {
  id: number;
  name: string;
  description?: string;
  eventtype: string; // "user" | "course" | "site" | "due" | ...
  courseid?: number;
  timestart: number;
  timeduration?: number;
  timemodified?: number;
}

export interface MoodleCalendarEventsResponse {
  events?: MoodleCalendarEvent[];
  warnings?: MoodleWarning[];
}

// ─── Ressources (mod_resource / mod_folder / mod_url) ────────

interface MoodleModuleInstance {
  id: number;
  coursemodule: number; // cmid
  course: number;
  name: string;
  intro?: string;
  timemodified?: number;
}

export interface MoodleResource extends MoodleModuleInstance {
  contentfiles?: MoodleFile[];
}

export interface MoodleResourcesResponse {
  resources?: MoodleResource[];
  warnings?: MoodleWarning[];
}

export type MoodleFolder = MoodleModuleInstance;

export interface MoodleFoldersResponse {
  folders?: MoodleFolder[];
  warnings?: MoodleWarning[];
}

export interface MoodleUrl extends MoodleModuleInstance {
  externalurl: string;
}

export interface MoodleUrlsResponse {
  urls?: MoodleUrl[];
  warnings?: MoodleWarning[];
}

// ─── Devoirs (mod_assign_*) ──────────────────────────────────

export interface MoodleAssignConfig {
  plugin: string; // "onlinetext" | "file" | ...
  subtype: string;
  name: string;
  value: string;
}

export interface MoodleAssignment {
  id: number;
  cmid: number;
  course: number;
  name: string;
  intro?: string;
  activity?: string;
  allowsubmissionsfromdate?: number;
  duedate?: number;
  cutoffdate?: number;
  maxattempts?: number;
  grade?: number;
  timemodified?: number;
  configs?: MoodleAssignConfig[];
  introattachments?: MoodleFile[];
}

/** mod_assign_get_assignments */
export interface MoodleAssignmentsResponse {
  courses?: { id: number; fullname?: string; assignments?: MoodleAssignment[] }[];
  warnings?: MoodleWarning[];
}

export interface MoodleSubmissionPlugin {
  type: string; // "onlinetext" | "file" | "comments"
  name?: string;
  fileareas?: { area: string; files?: MoodleFile[] }[];
  editorfields?: { name: string; description?: string; text: string; format?: number }[];
}

export interface MoodleSubmission {
  id: number;
  userid: number;
  attemptnumber?: number;
  status: string; // "new" | "draft" | "submitted" | "reopened"
  timecreated?: number;
  timemodified?: number;
  /** Champ non documenté par Moodle, utilisé en repli dans pullAssignmentSubmissions */
  numcreated?: number;
  plugins?: MoodleSubmissionPlugin[];
}

/** mod_assign_get_submission_status (vue étudiant) */
export interface MoodleSubmissionStatusResponse {
  lastattempt?: {
    submission?: MoodleSubmission;
    canedit?: boolean;
    cansubmit?: boolean;
  };
  warnings?: MoodleWarning[];
}

/** mod_assign_get_submissions (vue enseignant) */
export interface MoodleSubmissionsResponse {
  assignments?: { assignmentid: number; submissions?: MoodleSubmission[] }[];
  warnings?: MoodleWarning[];
}

// ─── Notes (gradereport_user_get_grade_items) ────────────────

export interface MoodleGradeItem {
  id: number;
  itemname?: string | null;
  itemtype?: string;
  itemmodule?: string | null;
  iteminstance?: number;
  graderaw?: number | null;
  grademax?: number;
  percentageformatted?: string;
  gradedategraded?: number | null;
  feedback?: string;
}

export interface MoodleGradeItemsResponse {
  usergrades?: { courseid: number; userid: number; userfullname?: string; gradeitems?: MoodleGradeItem[] }[];
  warnings?: MoodleWarning[];
}

// ─── Écriture (push) ─────────────────────────────────────────

/** Réponse de /webservice/upload.php : tableau de fichiers déposés, ou erreur */
export type MoodleUploadResponse =
  | { itemid: number; filename: string; filepath?: string; component?: string; filearea?: string }[]
  | { error: string; errorcode: string };

/** core_course_create_courses → élément du tableau */
export interface MoodleCreatedCourse {
  id: number;
  shortname: string;
}

/** Option "name/value" (courseformatoptions, options du plugin offline_sync...) */
// "type" (et non "interface") pour être accepté dans MoodleParams (signature d'index)
export type MoodleNameValue = {
  name: string;
  value: string;
};

/** core_calendar_create_calendar_events */
export type MoodleCreateCalendarEventsResponse = MoodleCalendarEventsResponse;

/** local_offline_sync_create_module (plugin maison, cf. backend/docs/offline_sync) */
export interface MoodleCreateModuleResponse {
  cmid: number;
  instanceid: number;
}
