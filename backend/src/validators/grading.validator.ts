// src/validators/grading.validator.ts

export interface GradeValidationResult {
  errors: string[];
  parsedGrade: number;
}

export const validateGrade = (
  grade: unknown,
  feedback: unknown,
  maxGrade?: number | null
): GradeValidationResult => {
  const errors: string[] = [];
  const parsedGrade = parseFloat(String(grade));
  const max = maxGrade || 100;

  if (grade === undefined || Number.isNaN(parsedGrade)) {
    errors.push("La note doit être un nombre valide.");
  } else if (parsedGrade < 0 || parsedGrade > max) {
    errors.push(`La note (${parsedGrade}) doit être comprise entre 0 et la note maximale (${max}).`);
  }

  if (feedback && typeof feedback !== "string") {
    errors.push("Le commentaire (feedback) doit être du texte.");
  }

  return { errors, parsedGrade };
};
