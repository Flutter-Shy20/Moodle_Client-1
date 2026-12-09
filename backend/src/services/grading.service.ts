// src/services/grading.service.ts
import { HttpError } from "../utils/errors.js";
import type { UserDb } from "../config/db.js";

export const gradeSubmissionLocal = async (
  prisma: UserDb,
  submissionId: string | number,
  grade: number | string,
  feedback?: string | null
) => {
  // 1. Récupérer la soumission et les contraintes du devoir (barème)
  const submission = await prisma.assignmentSubmission.findUnique({
    where: { id: parseInt(String(submissionId)) },
    include: { assignment: true }
  });

  if (!submission) {
    throw new HttpError(404, "Soumission introuvable.");
  }

  const maxGrade = submission.assignment.maxGrade || 100;

  // 2. Mettre à jour la copie (statut GRADED et PENDING_PUSH)
  return prisma.assignmentSubmission.update({
    where: { id: submission.id },
    data: {
      grade: parseFloat(String(grade)),
      feedback: feedback ? feedback.trim() : null,
      gradedAt: Math.floor(Date.now() / 1000),
      state: "GRADED",
      sync_status: "PENDING_PUSH" // Déclenchera le push vers Moodle
    }
  });
};