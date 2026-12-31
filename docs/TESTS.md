# Tests automatiques

Les tests vérifient le backend et le frontend **sans Moodle, sans internet et sans toucher à vos données**.

```bash
cd backend  && npm install && npm run db:generate && npm test
cd frontend && npm install && npm test
```

`npm run test:watch` relance les tests à chaque modification. Pour un seul fichier :
`npx vitest run tests/api/devoirs.test.ts`.

## Backend (`backend/tests/`)

| Dossier | Ce qui est vérifié |
|---|---|
| `api/` | L'API comme le frontend l'appelle : connexion, blocage après trop d'essais, rôles, CORS, cours, devoirs, notes, calendrier, notes personnelles, participants (emails réservés aux enseignants), reprise de lecture (position, récents, validation, séparée par profil) |
| `sync/` | Règles de conflit, envoi des notes et du calendrier, réception des notes, éléments en attente d'envoi et synchros interrompues, progression des cours (lecture, case gardée à la synchro, envoi), synchro automatique (envoi seul, synchro complète toutes les 15 min, hors ligne, attente après un échec, token expiré, historique sans synchro vide, arrêt à la suppression du profil) |
| `middlewares/` | Limites d'envoi de fichiers : types acceptés, vidéos (MOV, MKV sans type), tailles |
| `services/`, `config/`, `utils/` | Calcul du rôle Moodle, appels à Moodle, mots de passe et token chiffrés |
| `contrat/` | Chaque adresse de `frontend/src/config/endpoints.js` existe dans le backend |
| `db/`, `fichiers/`, `auth/` | Base chiffrée, migrations, médias, suppression de profil, sauvegarde, stockage hors ligne (place par cours, fichiers protégés), photo de profil, nom conservé après la synchro, fichiers HTML et SVG envoyés en téléchargement (jamais exécutés) |
| `audit/` | Journal d'activité : connexion et mot de passe incorrect avec l'appareil, actions qui modifient (sans le contenu saisi), lectures non enregistrées, refus de droits (403), échecs avec le code HTTP, réinitialisation du mot de passe, synchros (bouton toujours, automatique seulement si elle change quelque chose ou échoue), lecture avec noms des éléments, filtres, pages, paramètres invalides, un journal par profil, résumé des connexions, purge après 180 jours |
| `forums/` | Forums : réception (discussions épinglées d'abord, messages relus seulement si la discussion a bougé, fonctions de repli des anciens Moodle, forums absents du service web), lu / non lu, réponse et discussion écrites hors ligne puis envoyées dans l'ordre, envoi refusé gardé avec la raison, annulation (avec les réponses dessous, 409 si déjà envoyé), droits de Moodle respectés, journal sans le texte, HTML échappé |
| `securite/` | Attaques : faux jetons, accès aux données d'un autre profil, injections, noms de fichiers piégés, limites d'essais, configuration dangereuse |

Les bases sont de vraies bases chiffrées, créées dans un dossier temporaire. Moodle est simulé avec `mockMoodle()`.

## Frontend (`frontend/tests/`)

| Dossier | Ce qui est vérifié |
|---|---|
| `ecrans/` | Choix du profil (photo, liste rechargée), connexion, mot de passe oublié, création de profil, session expirée, hors ligne, recherche Ctrl+K, rappels, stockage, page Synchronisation, notes personnelles, participants, progression d'un cours, export du calendrier, lecteur PDF et vidéo (reprise, « Revenir au début », téléchargement) et bloc « Reprendre », correction en série (copie suivante, brouillons gardés et retrouvés après avoir quitté, note hors barème), badge de synchro automatique (dernière synchro, modifications en attente, token expiré), journal d'activité (connexions, mots de passe incorrects, filtres, page suivante, erreur de chargement), forums (onglet du cours, liste des discussions, nouvelle discussion, fil avec messages nouveaux, réponse affichée avant l'envoi, « Annuler » qui remet le texte, brouillon retrouvé, annulation d'un envoi avec « Rétablir »), raccourcis clavier (Ctrl+K, Alt+Maj+S/L, « G puis C », fenêtre « ? », infobulle avec les touches), enregistrement automatique, libération du stockage et suppression d'une note annulables |
| `router/` | Pages protégées et droits par rôle |
| `services/` | Devoirs, notes, cours, calendrier, progression de la synchro, fichiers HTML et SVG jamais ouverts dans l'application |
| `securite/` | Déconnexion, token jamais dans une adresse, liens `javascript:` refusés |
| `utils/` | Client d'API, fichiers, langue, thème, traductions FR/EN complètes, fichier .ics (format, repli des lignes, échéances choisies), journal d'activité (libellés, regroupement par jour, export CSV protégé contre les formules), forums (fil des réponses, non lus, dates), nettoyage du HTML de Moodle, réflexes UX (délai d'annulation, brouillons par profil et expirés, reconnaissance des raccourcis) |

Le navigateur est simulé par jsdom et le backend par `mockApi()`.

## Ajouter un test

- Nouvelle route : un fichier dans `backend/tests/api/`, avec `createTestProfile()` et `apiAs(profil, "get", "/chemin")`.
- Nouvel écran : un fichier dans `frontend/tests/ecrans/`, avec `mockApi({ "GET /chemin": reponse })` et `renderApp(<Ecran />)`.

Pas encore couvert : les écrans Évaluations, Médiathèque et Tableau de bord en entier (seuls certains blocs le sont), et
l'envoi des cours, des modules et des fichiers à Moodle. Les tests ne remplacent pas un essai avec un vrai Moodle.

Pour un essai complet avec un vrai Moodle sur plusieurs appareils, suivre [SCENARIO_TEST.md](SCENARIO_TEST.md).
