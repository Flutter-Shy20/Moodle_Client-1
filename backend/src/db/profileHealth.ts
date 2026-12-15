// src/db/profileHealth.ts
// Profils dont la base n'a pas pu être préparée au démarrage (migration en échec,
// clé de chiffrement absente, fichier corrompu). Avant, ces profils restaient servis
// avec un schéma périmé et plantaient plus loin. Maintenant, authenticate et login
// répondent 503 avec un message clair tant que le problème n'est pas réglé.

const blocked = new Map<string, string>();

const key = (email: string): string => email.trim().toLowerCase();

export const blockProfile = (email: string, reason: string): void => {
  blocked.set(key(email), reason);
};

export const unblockProfile = (email: string): void => {
  blocked.delete(key(email));
};

/** Raison du blocage, ou null si la base du profil est utilisable */
export const getProfileBlockReason = (email: string): string | null => blocked.get(key(email)) ?? null;

/** Message renvoyé au client (sans détail technique) */
export const PROFILE_UNAVAILABLE_MESSAGE =
  "La base locale de ce profil est indisponible (mise à jour ou déchiffrement impossible). " +
  "Contactez l'administrateur : le détail est dans les journaux du serveur.";
