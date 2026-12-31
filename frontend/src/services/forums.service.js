import apiClient from "@/client/apiClient";
import { ENDPOINTS } from "@/config/endpoints";

/** Limites appliquées par le backend (forum.service.ts) */
export const FORUM_SUBJECT_MAX = 255;
export const FORUM_MESSAGE_MAX = 20000;

/** Forums d'un cours, avec discussions, non lues et envois en attente */
export async function listForums(courseId) {
  const response = await apiClient.get(ENDPOINTS.forums.root, { params: { courseId } });
  return response.forums || [];
}

/** Forum et ses discussions (épinglées d'abord, puis la plus récemment active) */
export async function getForumDiscussions(forumId) {
  return apiClient.get(ENDPOINTS.forums.discussions(forumId));
}

/** Discussion et ses messages ; l'ouvrir la marque comme lue */
export async function getDiscussion(discussionId) {
  return apiClient.get(ENDPOINTS.forums.discussion(discussionId));
}

/** Nouvelle discussion : gardée sur cet ordinateur, envoyée à la prochaine synchro */
export async function createDiscussion(forumId, { subject, message }) {
  const response = await apiClient.post(ENDPOINTS.forums.discussions(forumId), { body: { subject, message } });
  return response.discussion;
}

/** Réponse à un message : gardée sur cet ordinateur, envoyée à la prochaine synchro */
export async function replyToPost(postId, message) {
  const response = await apiClient.post(ENDPOINTS.forums.replies(postId), { body: { message } });
  return response.post;
}

/** Annule un message pas encore envoyé (et les réponses écrites dessous) */
export async function cancelPendingPost(postId) {
  return apiClient.delete(ENDPOINTS.forums.post(postId));
}
