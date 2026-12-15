// src/services/moodleRole.service.ts
// Détermination du rôle local (STUDENT | TEACHER | ADMIN) à partir de Moodle.
//
// Pourquoi : l'ancien code calculait le rôle UNE seule fois à la création du profil,
// ignorait siteInfo.userissiteadmin, ne voyait que les rôles de contexte "cours"
// et retombait silencieusement sur STUDENT. Ici :
//   1. Administrateur du site (userissiteadmin)            → ADMIN
//   2. Droits d'édition/notation sur au moins un cours
//      (core_course_get_user_administration_options)       → TEACHER
//   3. Repli : shortname des rôles dans les cours inscrits
//      (core_enrol_get_enrolled_users)                     → TEACHER
//   4. Sinon                                               → STUDENT
//
// Si Moodle n'a pas pu être interrogé du tout (réseau, fonctions non exposées),
// resolveMoodleRole renvoie role = null : l'appelant garde alors le rôle connu
// au lieu de rétrograder silencieusement l'utilisateur.

import { moodleFetch } from "../config/moodleApi.js";
import { errorMessage } from "../utils/errors.js";
import type { Role } from "../types/auth.js";
import type { MoodleEnrolledUser, MoodleSiteInfo, MoodleUserCourse } from "../types/moodle.js";

/** Shortnames Moodle standard (et usuels) donnant des droits enseignant */
const TEACHER_SHORTNAMES = new Set(["editingteacher", "teacher", "manager", "coursecreator"]);

/** Options d'administration de cours qui ne sont accordées qu'au personnel enseignant */
const TEACHER_ADMIN_OPTIONS = new Set(["update", "gradebook"]);

interface AdminOptionsResponse {
  courses?: { id: number; options?: { name: string; available: boolean }[] }[];
}

export interface RoleResolution {
  /** null = indéterminé (Moodle injoignable) → garder le rôle existant */
  role: Role | null;
  source: "siteadmin" | "admin-options" | "course-roles" | "default" | "unknown";
}

export const resolveMoodleRole = async (
  token: string,
  siteInfo: MoodleSiteInfo
): Promise<RoleResolution> => {
  // 1. Administrateur du site
  if (siteInfo.userissiteadmin) return { role: "ADMIN", source: "siteadmin" };

  // Cours de l'utilisateur (nécessaire pour les étapes 2 et 3)
  let courses: MoodleUserCourse[];
  try {
    ({ data: courses } = await moodleFetch<MoodleUserCourse[]>(
      "core_enrol_get_users_courses",
      { userid: siteInfo.userid },
      token
    ));
  } catch (err) {
    console.warn("[ROLE] Impossible de lister les cours :", errorMessage(err));
    return { role: null, source: "unknown" };
  }
  if (!Array.isArray(courses) || courses.length === 0) {
    return { role: "STUDENT", source: "default" };
  }

  let anyCheckSucceeded = false;

  // 2. Capacités réelles sur les cours (un seul appel pour tous les cours)
  try {
    const { data } = await moodleFetch<AdminOptionsResponse>(
      "core_course_get_user_administration_options",
      { courseids: courses.map((c) => c.id) },
      token
    );
    anyCheckSucceeded = true;
    const isStaff = (data.courses ?? []).some((c) =>
      (c.options ?? []).some((o) => o.available && TEACHER_ADMIN_OPTIONS.has(o.name))
    );
    if (isStaff) return { role: "TEACHER", source: "admin-options" };
  } catch (err) {
    console.warn(
      "[ROLE] core_course_get_user_administration_options indisponible (à ajouter au service web) :",
      errorMessage(err)
    );
  }

  // 3. Repli : rôles du cours via la liste des inscrits
  for (const course of courses) {
    try {
      const { data: enrolled } = await moodleFetch<MoodleEnrolledUser[]>(
        "core_enrol_get_enrolled_users",
        { courseid: course.id },
        token
      );
      anyCheckSucceeded = true;
      const me = enrolled?.find((u) => u.id === siteInfo.userid);
      if (me?.roles?.some((r) => TEACHER_SHORTNAMES.has(r.shortname))) {
        return { role: "TEACHER", source: "course-roles" };
      }
    } catch {
      // Accès refusé sur ce cours : typiquement un étudiant. On continue.
    }
  }

  return anyCheckSucceeded
    ? { role: "STUDENT", source: "default" }
    : { role: null, source: "unknown" };
};
