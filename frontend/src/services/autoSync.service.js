import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/**
 * Synchronisation automatique : le backend décide quand synchroniser (modifications en
 * attente, retour de connexion, intervalle régulier). Le frontend l'active, signale des
 * événements et affiche l'état.
 */

export const startAutoSync = () => apiClient.post(ENDPOINTS.sync.auto.start, {});
export const stopAutoSync = () => apiClient.post(ENDPOINTS.sync.auto.stop, {});

/** @param {"online"|"focus"|"local-change"|"manual"} reason */
export const triggerAutoSync = (reason) => apiClient.post(ENDPOINTS.sync.auto.trigger, { reason });

/** Sert aussi de « battement » : sans appel pendant ~90 s, le backend arrête la synchro auto. */
export const getAutoSyncStatus = () => apiClient.get(ENDPOINTS.sync.auto.status);
