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
