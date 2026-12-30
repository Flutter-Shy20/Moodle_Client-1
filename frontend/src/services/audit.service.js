import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/**
 * Journal d'activité, le plus récent d'abord.
 * @param {{ categories?: string[], failuresOnly?: boolean, from?: Date, cursor?: number, limit?: number }} filters
 * @returns {Promise<{ entries: object[], nextCursor: number|null }>}
 */
export async function getAudit({ categories, failuresOnly, from, cursor, limit = 50 } = {}) {
  const data = await apiClient.get(ENDPOINTS.audit.list, {
    params: {
      category: categories?.length ? categories.join(",") : undefined,
      status: failuresOnly ? "FAILURE" : undefined,
      from: from ? from.toISOString() : undefined,
      cursor: cursor ?? undefined,
      limit,
    },
  });
  return { entries: data?.entries ?? [], nextCursor: data?.nextCursor ?? null };
}

/** Connexion en cours et précédente, mots de passe incorrects sur 30 jours */
export async function getAuditSummary() {
  return apiClient.get(ENDPOINTS.audit.summary);
}
