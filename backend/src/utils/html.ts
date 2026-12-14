// src/utils/html.ts

/**
 * Retire les balises HTML d'un texte Moodle (résumés, descriptions, consignes).
 * Retourne null si le texte est vide.
 */
export const stripHtml = (str: string | null | undefined): string | null =>
  str ? str.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || null : null;
