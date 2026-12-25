// src/sync/pull/pullGrades.ts
import { moodleFetch } from "../../config/moodleApi.js";
import type { PullStep } from "../types.js";
import { errorMessage } from "../../utils/errors.js";
import type { MoodleGradeItemsResponse } from "../../types/moodle.js";

export const pullGrades: PullStep = async ({ prisma, token, moodleUserId, servertime, emitter }) => {
  emitter.emit("progress", { step: "PULL", entity: "grades", status: "start" });

  if (!moodleUserId) return { pulled: 0, conflicts: 0 };

  const localUser = await prisma.localUser.findFirst();
  if (!localUser) return { pulled: 0, conflicts: 0 };

  const enrollments = await prisma.courseEnrollment.findMany({ where: { syncEnabled: true } });
  if (enrollments.length === 0) return { pulled: 0, conflicts: 0 };

  let pulled = 0;

  for (const enrollment of enrollments) {
    const localCourse = await prisma.course.findFirst({ where: { server_id: enrollment.courseServerId } });
    if (!localCourse) continue;

    try {
      // ─── L'ASTUCE ADAPTATIVE EST ICI ─────────────────────────────────
      const params: { courseid: number; userid?: number } = { courseid: enrollment.courseServerId };
      
      // Si c'est un étudiant, on ne demande que SES notes.
      // Si c'est un prof, on omet 'userid' et Moodle renvoie toute la classe !
      if (localUser.role === "STUDENT") {
        params.userid = moodleUserId; 
      }
      // ─────────────────────────────────────────────────────────────────

      const { data: result } = await moodleFetch<MoodleGradeItemsResponse>("gradereport_user_get_grade_items", params, token);

      const userGrades = result.usergrades || []; 

      // On boucle sur tous les utilisateurs retournés (1 pour l'étudiant, N pour le prof)
      for (const userRecord of userGrades) {
        if (!userRecord.gradeitems) continue;

        for (const item of userRecord.gradeitems) {
          if (!item.id) continue;

          const itemType = item.itemmodule || item.itemtype || "unknown";
          // Moodle renvoie graderaw: null et percentageformatted: "-" tant que l'item n'est pas noté
          const gradeValue = toFiniteNumber(item.graderaw);
          const maxGradeValue = toFiniteNumber(item.grademax);
          const percentageValue = toFiniteNumber(item.percentageformatted);

          const serverTimemodified = item.gradedategraded || servertime;

          // Une ligne par item ET par élève (@@unique([server_id, moodleUserId])) :
          // l'enseignant reçoit les notes de tous les élèves, l'étudiant uniquement les siennes.
          const studentMoodleUserId = userRecord.userid;
          // Moodle renvoie itemname: null pour le total du cours
          const itemName = item.itemname || "Total";

          const existingGrade = await prisma.grade.findUnique({
            where: { server_id_moodleUserId: { server_id: item.id, moodleUserId: studentMoodleUserId } },
          });

          const gradeChanged = !existingGrade ||
            existingGrade.grade !== gradeValue ||
            existingGrade.maxGrade !== maxGradeValue ||
            existingGrade.percentage !== percentageValue ||
            existingGrade.itemName !== itemName ||
            existingGrade.itemType !== itemType ||
            existingGrade.itemInstance !== (item.iteminstance ?? null) ||
            existingGrade.courseId !== localCourse.id;

          if (gradeChanged) {
            await prisma.grade.upsert({
              where: { server_id_moodleUserId: { server_id: item.id, moodleUserId: studentMoodleUserId } },
              update: {
                itemName,
                itemType:            itemType,
                itemInstance:        item.iteminstance ?? null,
                grade:               gradeValue,
                maxGrade:            maxGradeValue,
                percentage:          percentageValue,
                server_timemodified: serverTimemodified,
                sync_status:         "SYNCED",
                last_synced_at:      servertime,
              },
              create: {
                courseId:            localCourse.id,
                server_id:           item.id,
                moodleUserId:        studentMoodleUserId,
                itemName,
                itemType:            itemType,
                itemInstance:        item.iteminstance ?? null,
                grade:               gradeValue,
                maxGrade:            maxGradeValue,
                percentage:          percentageValue,
                server_timemodified: serverTimemodified,
                sync_status:         "SYNCED",
                last_synced_at:      servertime,
              }
            });

            // Mettre à jour la table AssignmentSubmission en parallèle si c'est un devoir
            if (itemType === "assign" && item.iteminstance) {
              const localAssign = await prisma.assignment.findFirst({
                where: { server_id: item.iteminstance }
              });

              if (localAssign) {
                // Trouver la soumission de cet utilisateur
                const recordUserId = userRecord.userid;
                if (recordUserId) {
                  const existingSub = await prisma.assignmentSubmission.findFirst({
                    where: { assignmentId: localAssign.id, moodleUserId: recordUserId }
                  });

                  if (existingSub) {
                    // Update only if it's SYNCED or if the server grade is newer
                    if (existingSub.sync_status === "SYNCED" || (existingSub.server_timemodified ?? 0) < serverTimemodified) {
                      await prisma.assignmentSubmission.update({
                        where: { id: existingSub.id },
                        data: {
                          grade: gradeValue,
                          feedback: item.feedback || null,
                          gradedAt: item.gradedategraded || servertime,
                          state: gradeValue !== null ? "GRADED" : existingSub.state
                        }
                      });
                    }
                  }
                }
              }
            }

            pulled++;
          }
        }
      }

 // Suppressions ciblées des notes obsolètes.
// On traite chaque étudiant séparément pour ne jamais supprimer
// les notes des autres étudiants.

for (const userRecord of userGrades) {
  const studentId = userRecord.userid;
  const gradeItems = userRecord.gradeitems;

  // Protection contre les réponses incomplètes de Moodle.
  if (
    !Number.isInteger(studentId) ||
    !Array.isArray(gradeItems) ||
    gradeItems.length === 0
  ) {
    continue;
  }

  const seenItemIds = [
    ...new Set(
      gradeItems
        .map((item) => item.id)
        .filter(
          (id): id is number =>
            Number.isInteger(id) && id > 0
        )
    ),
  ];

  // Ne jamais supprimer si aucun identifiant valide n'a été reçu.
  if (seenItemIds.length === 0) continue;

  const { count: removed } = await prisma.grade.deleteMany({
    where: {
      courseId: localCourse.id,
      moodleUserId: studentId,
      server_id: {
        notIn: seenItemIds,
      },
    },
  });

  pulled += removed;
}
    } catch (err) {
      emitter.emit("progress", { step: "PULL_ERROR", entity: "grades", courseServerId: enrollment.courseServerId, error: errorMessage(err) });
    }
  }

  emitter.emit("progress", { step: "PULL", entity: "grades", status: "done", pulled });
  return { pulled, conflicts: 0 };
};

/**
 * Convertit une valeur de note Moodle en nombre fini, sinon null.
 * Gère : 16, "16.5", "80.00 %", "80,00 %" (Moodle en français), "-", null, undefined.
 * Prisma refuse NaN : sans ce garde-fou, toute la récupération des notes du cours échouait.
 */
const toFiniteNumber = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  const parsed = parseFloat(String(value).replace("%", "").replace(",", ".").trim());
  return Number.isFinite(parsed) ? parsed : null;
};
