import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/**
 * Vérifie si le serveur Moodle est joignable
 * @returns {Promise<boolean>} true si Moodle est joignable, false sinon
 */
export async function checkMoodleStatus() {
  try {
    const response = await apiClient.get(ENDPOINTS.auth.moodleStatus);
    return response.reachable === true;
  } catch (error) {
    console.error("Erreur lors de la vérification du statut Moodle:", error);
    return false;
  }
}
