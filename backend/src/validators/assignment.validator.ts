// src/validators/assignment.validator.ts

export interface IdValidationResult {
  errors: string[];
  parsedId: number;
}

const isValidId = (id: unknown, parsedId: number): boolean =>
  Boolean(id) && Number.isInteger(parsedId) && parsedId > 0;

export const validateSaveDraft = ({
  id,
  text,
}: {
  id?: unknown;
  text?: unknown;
}): IdValidationResult => {
  const errors: string[] = [];

  // Validation de l'ID (doit être un entier positif)
  const parsedId = Number(id);
  if (!isValidId(id, parsedId)) {
    errors.push("L'ID du devoir est invalide ou manquant.");
  }

  // Validation du texte (s'il est présent, ça doit être une string)
  if (text !== undefined && text !== null && typeof text !== "string") {
    errors.push("Le texte de soumission doit être une chaîne de caractères.");
  }

  return { errors, parsedId };
};

export const validateSubmitAssignment = ({ id }: { id?: unknown }): IdValidationResult => {
  const errors: string[] = [];

  // Validation de l'ID
  const parsedId = Number(id);
  if (!isValidId(id, parsedId)) {
    errors.push("L'ID du devoir est invalide ou manquant.");
  }

  return { errors, parsedId };
};
