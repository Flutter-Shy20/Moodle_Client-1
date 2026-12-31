# Fonctionnalités ajoutées

Ce document décrit ce que le groupe a ajouté ou corrigé par rapport à la version de départ (commit `14f2cc4` du 15/07/2026, laissée par le groupe précédent).
- La partie [Vue d'ensemble](#vue-densemble--le-travail-du-groupe-depuis-la-version-de-départ) résume tout le travail du groupe, par domaine et par membre.
- Les sections numérotées détaillent les fonctionnalités ajoutées depuis la refonte de l'interface (PR #38).

Chaque nouvelle fonctionnalité ajoute sa section et sa ligne dans le sommaire. Une section décrit :
- ce que voit l'utilisateur et où ;
- comment la fonctionnalité marche ;
- les fichiers concernés ;
- ce qui est échangé avec Moodle ;
- les tests ;
- les limites connues.

L'installation, la configuration de Moodle et le fonctionnement général de la synchronisation sont dans le [README](../README.md). Le scénario de démonstration sur plusieurs appareils est dans [SCENARIO_TEST.md](SCENARIO_TEST.md).

## Sommaire

| Fonctionnalité | Pour qui | Échangé avec Moodle | PR |
|---|---|---|---|
| [Vue d'ensemble du travail du groupe](#vue-densemble--le-travail-du-groupe-depuis-la-version-de-départ) | Tous | — | #1 à #60 |
| [Interface : thèmes, fenêtres, messages d'erreur, accueil](#1-interface) | Tous | Non | #38, #39 |
| [Photo de profil](#2-photo-de-profil) | Tous | Non | #40, #48 |
| [Nom du profil conservé](#3-nom-du-profil-conservé-après-la-synchro) | Tous | Oui (envoi du nom) | #48 |
| [Mot de passe local oublié](#4-mot-de-passe-local-oublié) | Tous | Vérification des identifiants | #40 |
| [Recherche globale Ctrl+K](#5-recherche-globale-ctrlk) | Tous | Non | #41 |
| [Rappels d'échéance](#6-rappels-déchéance) | Étudiants | Non | #42 |
| [Export du calendrier (.ics)](#7-export-des-échéances-vers-un-calendrier-ics) | Étudiants | Non | #51 |
| [Stockage hors ligne](#8-stockage-hors-ligne) | Tous | Non | #44 |
| [Page Synchronisation](#9-page-synchronisation) | Tous | Lecture de l'état | #45 |
| [Notes personnelles](#10-notes-personnelles) | Tous | **Jamais** | #46 |
| [Vidéos dans les devoirs et les cours](#11-vidéos-dans-les-devoirs-et-les-cours) | Tous | Oui (fichiers) | #48 |
| [Participants du cours](#12-participants-du-cours) | Tous | Récupérés | #49 |
| [Progression des cours](#13-progression-des-cours) | Étudiants | Oui (achèvement) | #50 |
| [Lanceur plus robuste](#14-lanceur-plus-robuste) | Installation | Non | correctif lanceur |
| [Reprendre là où on s'était arrêté](#15-reprendre-là-où-on-sétait-arrêté) | Tous | **Jamais** | reprendre-lecture |
| [Correction en série](#16-correction-en-série) | Enseignants | Oui (notes, à la synchro) | correction-serie |
| [Synchronisation automatique](#17-synchronisation-automatique) | Tous | Oui (envoi et réception) | #57 |
| [Journal d'activité](#18-journal-dactivité) | Tous | **Jamais** | #58 |
| [Forums hors ligne](#19-forums-hors-ligne) | Tous | Oui (lecture, réponses à la synchro) | forums-hors-ligne |
| [Thèmes clair et sombre affinés](#20-thèmes-clair-et-sombre-affinés) | Tous | Non | #59 |
| [Service Moodle configuré par le plugin](#21-service-moodle-configuré-par-le-plugin) | Installation du serveur | Oui (configuration du service) | service-moodle-auto |
| [Réflexes UX : raccourcis, annuler, enregistrement automatique](#22-réflexes-ux) | Tous | Non (les envois partent après le délai d'annulation) | reflexes-ux |

Après une mise à jour, **redémarre l'application** : les migrations de base de données s'appliquent au démarrage du backend. Avec le lanceur, `npm install` et `npm run db:generate` sont relancés tout seuls quand c'est nécessaire (voir [section 14](#14-lanceur-plus-robuste)).

---

## Vue d'ensemble : le travail du groupe depuis la version de départ

### Le point de départ

Le groupe précédent a laissé une version qui marchait dans les grandes lignes. Elle avait un point fort : un principe de synchronisation bien pensé, avec un état par donnée, un curseur et une règle de conflit. L'étude du code et les tests sur un vrai Moodle ont fait apparaître trois faiblesses :
- **Synchronisation peu fiable** : 6 actions sur 15 étaient cassées, et la plupart échouaient sans message (« succès » affiché quand même).
- **Données mal protégées** : token Moodle en clair, secret de session publié, pas de déconnexion, pas de limite d'essais, bases en clair.
- **Interface difficile** : textes illisibles, fausses données sur la page Profil, langue et thème bloqués à l'écran de connexion, lancement par deux terminaux.

### Ce que le groupe a fait, par domaine

| Domaine | Avant | Maintenant | Qui | PR |
|---|---|---|---|---|
| Backend | JavaScript non vérifié, migrations à lancer à la main | TypeScript strict (112 fichiers), 9 bugs trouvés et corrigés pendant la migration, migrations appliquées au démarrage | Daniel Kiki | #1 |
| Synchronisation : fiabilité | 6 actions sur 15 cassées, échecs silencieux | Les 15 actions vérifiées sur un vrai Moodle ; échecs affichés et renvoyés ; suppressions propagées sans effacer un travail non envoyé ; une note par élève ; barre qui ne recule plus | Daniel Kiki | #2, #3, #5 |
| Synchronisation : automatique | Bouton « Synchroniser » seulement | Envoi des modifications dans les 15 s, synchro complète à la connexion, au retour du réseau et toutes les 15 min, attente croissante en cas d'échec | Camille Georgina Assam | #57 |
| Synchronisation : nouveaux contenus | Cours, devoirs, notes, calendrier | En plus : achèvement des activités, participants, forums (lecture, réponses et discussions envoyées) | Daniel Kiki | #49, #50, #60 |
| Plugin Moodle `offline_sync` | 1 fonction, service à configurer à la main | 3 fonctions (créer un cours en y inscrivant son créateur, modifier son propre nom, créer une activité) ; le plugin crée et complète tout seul le service `moodle` (34 fonctions) | Daniel Kiki | #3, service-moodle-auto |
| Sécurité : comptes | bcrypt, token en clair, pas de déconnexion | argon2id + AES-256-GCM, token chiffré, trousseau de clés, CORS exact, rôles par route, vraie déconnexion, blocage après 5 essais | Kevin Ketchemen | #9 |
| Sécurité : base de données | Bases SQLite en clair | Bases et médias chiffrés (AES-256), un dossier par profil, schéma corrigé (cascades, index, contraintes), suppression du profil, sauvegarde chiffrée `npm run db:backup` | Kevin Ketchemen | #34 |
| Sécurité : API | Pas de contrôle des envois | HTML de Moodle nettoyé avant stockage, envois de fichiers limités et vérifiés, flux de progression réservé à son profil | Kendra Fokou | #36 |
| Sécurité : audit | — | Tests d'attaque (faux jetons, accès à un autre profil, injections, noms de fichiers piégés) et corrections ; HTML et SVG jamais exécutés dans l'application ; `.env` jamais versionné | Kevin Ketchemen | #43, #47, #52 |
| Réseau | Adresse de Moodle écrite dans le code | Script `launcher/adresse.mjs` : plusieurs PC sur un réseau local, adresse qui suit l'IP, test de connexion | Kevin Ketchemen | #28 |
| Lancement | Deux terminaux (`npm run dev`) | Icône sur le bureau, installation automatique au premier lancement, lanceur qui répare `npm install` et Prisma | Laurent Bilongo, Daniel Kiki | #4, #53 |
| Tests | Aucun | 452 tests backend et 191 tests frontend (vitest), lancés à chaque PR par GitHub Actions | Kevin Ketchemen, Kendra Fokou, Daniel Kiki | #35, #36, #37 |
| Interface : lisibilité | Textes blancs sur fond clair, mode sombre cassé | Contrastes corrigés, thèmes clair, sombre et système partout, nouvelle identité orange | Kevin Ketchemen, Daniel Kiki | #27, #38, #59 |
| Interface : pages | Pages d'origine | Nouveau design des pages Cours et Évaluations ; bouton « + Ajouter » visible ; page Profil réelle ; carnet de notes | Samira Feugain, Elvira Noumsi, Daniel Kiki | #4, #15, #20, #21 |
| Interface : ergonomie | Langue et thème à l'écran de connexion, faux succès | Français et anglais partout (81 → 994 lignes de traduction par langue), messages d'erreur clairs, fenêtres revues, interface responsive (téléphone) | Daniel Kiki | #23, #24, #25, #38, #39 |
| Nouvelles fonctionnalités | — | Recherche Ctrl+K, rappels d'échéance, export `.ics`, stockage hors ligne, page Synchronisation, notes personnelles, vidéos, lecteur PDF qui reprend à la bonne page, correction en série, journal d'activité, forums | Daniel Kiki | #40 à #60 |

### Les perspectives laissées par le groupe précédent

| Axe | État | Ce qui a été fait |
|---|---|---|
| Compléter les parcours principaux | Fait | 15 actions vérifiées sur un vrai Moodle, nouveaux contenus synchronisés (achèvement, participants, forums) |
| Exécutable Desktop avec Electron | Écarté | Remplacé par le lanceur en un clic et l'application servie sur le réseau local |
| Communication avec le serveur Moodle | Fait | Plugin passé de 1 à 3 fonctions, service configuré par le plugin, identifiants en POST |
| Logique backend | Fait | Échecs signalés, suppressions, notes par élève, migrations automatiques, synchro automatique |
| IHM et UI/UX | Fait | Lisibilité, thèmes, langues, responsive, messages d'erreur, nouvelles pages |
| Audit des actions | Fait | Journal d'activité par profil (#58) |
| Migration TypeScript | Partiel | Backend 100 % TypeScript ; le frontend reste en JavaScript |
| Idées du groupe | Fait | Chiffrement des bases, tests automatiques, CI, forums hors ligne, réseau local, toutes les fonctionnalités ci-dessous |

### Branches pas encore fusionnées

`feat/cours-interactif` (Samira, PR #22), `feature/backend-hardening` (Abdouramane Bichara), `ivana-frontend` (Ivana Kengne).

---

## 1. Interface

**Ce qui a changé**
- **Thèmes :** thèmes clair et sombre refaits sur une seule palette de jetons de couleur (`frontend/src/index.css`, variables `:root` et `.dark`). Les bandeaux orange arrondis en haut des pages sont communs à toutes les pages (`components/layout/PageHeader.jsx`, `variant="banner"`).
- **Fenêtres :** popups harmonisées, affichées en panneau depuis le bas sur mobile, avec un voile léger.
- **Messages d'erreur :** clairs et traduits (`utils/errors.js`, `notifyError`), avec un bloc d'erreur commun (`components/feedback/ErrorState.jsx`). Les `alert()` sont remplacés par des toasts (`sonner`).
- **Chargement :** squelettes de chargement (`components/ui/skeleton.jsx`) au lieu des écrans vides.
- **Accueil :** page d'accueil (`pages/public/Home.jsx`) illustrée, avec des apparitions au défilement (`hooks/useReveal.js`). Les animations sont coupées si le système demande de réduire les mouvements.
- **Mobile :** navbar responsive avec menu mobile, et pages Cours, Devoirs, Médiathèque et Tableau de bord utilisables sur téléphone.

---

## 2. Photo de profil

**Utilisateur**
- Page **Profil** : « Changer la photo » ou « Retirer la photo ».
- La photo s'affiche dans la barre du haut, sur l'écran « Qui se connecte ? » et dans la fenêtre de connexion.

**Fonctionnement**
- **Côté navigateur :** l'image est recadrée en carré de 256 px, puis compressée en WebP (ou JPEG), 60 Ko maximum (`utils/image.js`).
- **Côté backend :**
  - stockage dans la base chiffrée du profil (`LocalUser.avatar`) ;
  - copie dans `master.db` (`Profile.avatar`), pour que l'écran de choix du profil l'affiche avant la connexion ;
  - validation : JPEG, PNG ou WebP, 64 Ko maximum, et le contenu doit correspondre au type annoncé (`validators/auth.validator.ts`).
- **Moodle :** la photo n'est **pas** envoyée à Moodle.

**Routes :** `PUT /auth/me/avatar { image }` et `DELETE /auth/me/avatar`. `GET /auth/profiles` (route publique) renvoie `avatar`, mais ni l'email ni le rôle.

**Migration :** `prisma/master/migrations/20261229100000_profile_avatar`.

**Tests :** `backend/tests/auth/avatar.test.ts`, `backend/tests/auth/profilAffiche.test.ts`, `frontend/tests/ecrans/connexion.test.jsx`.

---

## 3. Nom du profil conservé après la synchro

**Problème corrigé :** un nom modifié dans l'application pouvait revenir à l'ancien nom Moodle après une synchro, et l'écran « Qui se connecte ? » gardait l'ancien nom.

**Fonctionnement**
- **Changer le nom :** le nom est envoyé à Moodle à la synchro, par le plugin `local_offline_sync_update_own_profile`.
- **Dernier nom vu sur Moodle :** il est enregistré dans `LocalUser.serverName`. La synchro ne remplace le nom local que si le nom a **changé sur Moodle** depuis (`sync/pull/pullProfile.ts`).
- **Recopie dans `master.db` :** le nom et la photo y sont recopiés à chaque modification et à chaque connexion (`mirrorToMaster` dans `services/auth.service.ts`). Les profils créés avant cette correction se réparent à leur prochaine connexion.
- **Même nom :** garder le même nom ne crée pas d'envoi.
- **Côté frontend :** la liste des profils est rechargée à la déconnexion.

**Migration :** `prisma/user/migrations/20261229100000_add_server_name`.

---

## 4. Mot de passe local oublié

**Utilisateur :** dans la fenêtre de connexion, « Mot de passe oublié ? », puis :
1. saisir les identifiants **Moodle** ;
2. choisir un nouveau mot de passe local ;
3. l'utilisateur est connecté directement.

**Fonctionnement**
- **Pourquoi passer par Moodle :** le mot de passe local ne peut pas être retrouvé, car seul son hash est gardé. Le backend vérifie donc l'identité auprès de Moodle (internet requis), puis remplace le hash.
- **Données du profil :** elles sont conservées. La base est chiffrée avec la clé du serveur, pas avec le mot de passe.
- **Sessions :** toutes les autres sessions ouvertes sont fermées (`tokenVersion`).

**Route :** `POST /auth/profiles/reset-password { username, serverPassword, newPassword }` (publique, avec limite d'essais).

---

## 5. Recherche globale Ctrl+K

**Utilisateur**
- **Ouvrir :** Ctrl+K (⌘K sur Mac), ou l'icône loupe de la barre du haut.
- **Contenu :** recherche dans les cours, les devoirs, les fichiers, les notes personnelles et les pages de l'application.
- **Clavier :** flèches et Entrée.

**Fonctionnement**
- **Données :** chargées à l'ouverture, depuis le backend local (donc hors ligne aussi).
- **Recherche :** elle ignore les accents et la casse. Chaque mot tapé doit être trouvé (`utils/search.js`).
- **Classement :** début du texte, puis début de mot, puis ailleurs.
- **Lien avec la médiathèque :** un fichier ouvre la Médiathèque avec la recherche pré-remplie (`?q=`).

**Fichiers :** `components/search/GlobalSearch.jsx`, `utils/search.js`, `components/content/Navbar.jsx`.

**Tests :** `frontend/tests/ecrans/recherche.test.jsx`.

---

## 6. Rappels d'échéance

**Utilisateur (étudiant)**
- **Quand :** un rappel apparaît la veille et 2 heures avant chaque devoir encore à rendre.
- **Où :** dans l'application, avec un bouton « Ouvrir ». Si l'onglet est en arrière-plan et que la permission est donnée, c'est une notification du système.
- **Réglages :** **Paramètres › Rappels**, pour activer chaque rappel, autoriser les notifications et envoyer un rappel de test.

**Fonctionnement**
- **Vérification :** toutes les minutes. Les devoirs sont rechargés toutes les 15 minutes et après chaque synchro (`hooks/useDeadlineReminders.js`).
- **Pas de rappel en double :** un rappel déjà affiché est mémorisé par profil (`localStorage`), avec la clé devoir + échéance + type de rappel. Si l'échéance est repoussée, un nouveau rappel sera affiché.
- **Grand nombre de rappels :** au-delà de 3 rappels en même temps, ils sont regroupés.

**Limite :** les rappels ne s'affichent que quand l'application est ouverte. Pour être prévenu partout, il faut l'[export du calendrier](#7-export-des-échéances-vers-un-calendrier-ics).

**Fichiers :** `utils/reminders.js`, `hooks/useDeadlineReminders.js`, `pages/app/Settings.jsx`.

**Tests :** `frontend/tests/ecrans/rappels.test.jsx`.

---

## 7. Export des échéances vers un calendrier (.ics)

**Utilisateur (étudiant)**
- **Où :** le bouton **« Ajouter à mon calendrier »** se trouve sur la page **Devoirs** et dans **Paramètres › Rappels**.
- **Options de la fenêtre :**
  - devoirs déjà rendus (désactivé par défaut) ;
  - événements du calendrier ;
  - rappels (la veille et 2 h avant).
- **Résultat :** le fichier `echeances-moodle.ics` s'ouvre avec Google Agenda (Paramètres › Importer et exporter), Outlook ou le calendrier du téléphone.

**Fonctionnement** (frontend seulement, `utils/ics.js`)
- **Format :** iCalendar (RFC 5545), avec dates en UTC, texte échappé et lignes repliées à 75 octets.
- **Rappels :** ils sont intégrés au fichier (`VALARM`). Le téléphone prévient donc même quand l'application est fermée.
- **Identifiant stable :** chaque échéance garde le même identifiant (`assign-<id Moodle>@moodle-client.local`). En réimportant le fichier après une synchro, la plupart des calendriers mettent l'échéance à jour au lieu de la doubler.
- **Pas de doublon :** les échéances de devoirs que Moodle met aussi dans son calendrier (`due`, `gradingdue`) sont exclues.
- **Échéances exportées :** seulement celles à venir.

**Tests :** `frontend/tests/utils/ics.test.js`, `frontend/tests/ecrans/exportCalendrier.test.jsx`.

---

## 8. Stockage hors ligne

**Utilisateur**
- **Où :** **Médiathèque › Gérer l'espace**, ou **Paramètres › Stockage**.
- **Ce qu'on voit :** la place prise par les fichiers téléchargés, au total et par cours.
- **Libérer un cours :** « Libérer » retire ses fichiers téléchargés. Ils restent visibles et peuvent être retéléchargés.
- **Retirer un fichier :** l'icône corbeille de la Médiathèque retire un seul fichier.

**Fichiers protégés** (jamais retirés, car ils ne pourraient pas être retéléchargés)
- les fichiers rendus dans un devoir ;
- les fichiers pas encore envoyés à Moodle ;
- les fichiers sans adresse Moodle.

**Routes**
- `GET /files/storage` : place par cours, et part retirable.
- `DELETE /files/:fileId/local` : retire un fichier (409 si le fichier est protégé).
- `POST /files/free-space { courseId }` : retire les fichiers retirables d'un cours.

**Correctif de sécurité :** les fichiers étaient aussi copiés dans IndexedDB sous leur seul numéro, sans chiffrement. Sur un ordinateur partagé, un profil pouvait ainsi recevoir le fichier d'un autre. Cette copie est supprimée : le backend local sert les fichiers, y compris hors ligne. L'ancienne base IndexedDB est effacée au démarrage.

**Fichiers :** `backend/src/services/file.service.ts`, `frontend/src/components/storage/StoragePanel.jsx`, `frontend/src/services/files.service.js`.

**Tests :** `backend/tests/fichiers/stockage.test.ts`, `frontend/tests/ecrans/stockage.test.jsx`.

---

## 9. Page Synchronisation

**Utilisateur**
- **Ouvrir :** clic sur le badge « En ligne · Synchro il y a … », par le menu du profil, ou par Ctrl+K.
- **Contenu :**
  - **En attente d'envoi :** tout ce qui sera envoyé à la prochaine synchro (nom du profil, événements, devoirs, corrections, cours, activités, cases « Terminé »), avec l'état « en attente » ou « conflit ».
  - **Historique :** résultat, date, nombre d'éléments envoyés et reçus, durée, erreur expliquée en clair, et message technique dans « Détails ».
  - **Après un échec :** un encadré avec la cause et un bouton « Réessayer ».
- **Bouton « Synchroniser maintenant » :** il passe par la synchro de la barre du haut (une seule barre de progression). Il est désactivé hors ligne.

**Fonctionnement**
- **Liste des éléments en attente :** elle reprend exactement les critères de l'envoi (`sync/pending.ts`).
- **Synchro interrompue :** une synchro restée « en cours » alors qu'aucune ne tourne (backend arrêté pendant la synchro) est affichée « interrompue ».

**Routes :** `GET /sync/pending`, `GET /sync/logs`.

**Fichiers :** `pages/app/SyncHistory.jsx`, `utils/syncHistory.js`.

**Tests :** `backend/tests/sync/historique.test.ts`, `frontend/tests/ecrans/synchronisation.test.jsx`.

---

## 10. Notes personnelles

**Utilisateur**
- **Écrire une note :** sur chaque ressource d'un cours, l'icône crayon ouvre une note.
- **Enregistrement :** automatique pendant la frappe. Un aperçu apparaît sous la ressource.
- **Page Notes personnelles** (menu du profil, `/app/notes`) : toutes les notes regroupées par cours, avec recherche.
- **Ressource supprimée sur Moodle :** la note reste lisible avec le nom de la ressource, et peut être supprimée.

**Fonctionnement**
- **Confidentialité :** les notes sont gardées dans la base chiffrée du profil et ne sont **jamais envoyées à Moodle**.
- **Une note par ressource :** `PersonalNote.moduleId` est unique.
- **Taille :** 20 000 caractères maximum.
- **Texte vide :** il supprime la note.

**Routes**
- `GET /notes?courseId=`
- `PUT /notes/modules/:moduleId { content }`
- `DELETE /notes/:id`

**Migration :** `20261229090000_add_personal_notes`.

**Tests :** `backend/tests/api/notesPerso.test.ts`, `frontend/tests/ecrans/notes.test.jsx`.

---

## 11. Vidéos dans les devoirs et les cours

**Utilisateur**
- **Devoirs :** un étudiant peut rendre une vidéo, par exemple une présentation filmée ou un enregistrement d'écran.
- **Cours :** un enseignant peut ajouter une vidéo comme ressource.
- **Formats acceptés :** MP4, WebM, MOV (téléphones), MKV, AVI, M4V, 3GP, OGV, MPEG.
- **Taille :** 500 Mo maximum par fichier.

**Fonctionnement** (`backend/src/middlewares/upload.ts`)
- **Type inconnu :** quand le navigateur ne donne pas de type (fréquent pour .mkv), la vidéo est reconnue à son extension et enregistrée avec son vrai type. Le lecteur peut ainsi la lire. Cette règle ne s'applique qu'aux vidéos.
- **Délai :** le délai d'attente des envois de fichiers passe à 15 minutes (`config/api.config.js`).

**Limite :** Moodle peut imposer sa propre taille maximale (réglage du site ou du devoir) au moment de l'envoi vers Moodle.

**Tests :** `backend/tests/middlewares/upload.test.ts`.

---

## 12. Participants du cours

**Utilisateur**
- **Où :** onglet **Participants** d'un cours.
- **Contenu :** les enseignants d'abord, puis les étudiants. Chacun a sa photo Moodle, ou ses initiales.
- **Repères :** la mention « (vous) » sur sa propre ligne, et une recherche au-delà de 10 personnes.
- **Étudiant :** noms et photos, **sans les emails**, comme sur Moodle par défaut.
- **Enseignant :** il voit aussi les emails (cliquables).

**Fonctionnement**
- **Synchro :** elle enregistre le rôle de chaque inscrit dans le cours (`CourseParticipant.role`).
- **Emails chez un étudiant :** ils ne sont pas enregistrés dans sa base. La migration efface ceux enregistrés avant.
- **Moodle refuse la liste :** l'onglet explique que la liste n'est pas visible.

**Route :** `GET /courses/:id/participants`. Le champ `email` n'est renvoyé qu'aux enseignants et aux administrateurs.

**Migration :** `20261229110000_participant_role`.

**Tests :** `backend/tests/api/participants.test.ts`, `frontend/tests/ecrans/participants.test.jsx`.

---

## 13. Progression des cours

**Utilisateur (étudiant)**
- **Case « Terminé » :** elle se trouve sur chaque activité. Elle se coche hors ligne et la barre avance aussitôt.
- **Dans le cours :** une carte **« Ma progression »** affiche le nombre d'activités terminées, le pourcentage et une barre. La carte indique aussi combien de changements partiront à la prochaine synchro.
- **Dans la liste des cours :** une barre sur chaque carte de cours.
- **Enseignants :** rien n'est affiché, car Moodle ne suit l'achèvement que pour les étudiants.

**Fonctionnement** (dépend du réglage de l'activité sur Moodle)

| Réglage sur Moodle | Dans l'application |
|---|---|
| Achèvement manuel | Case cochable, envoyée à Moodle à la synchro |
| Achèvement automatique | Lecture seule : Moodle décide (devoir rendu, note obtenue…) |
| Pas de suivi dans le cours | Cases sur toutes les activités, gardées sur l'ordinateur |

- **Case cochée hors ligne :** la synchro ne l'écrase pas avec l'état Moodle. Elle est envoyée juste après.
- **Calcul de la progression :** quand Moodle suit le cours, seules les activités suivies comptent.

**Côté Moodle**
- **Fonctions à ajouter au service `moodle` :**
  - `core_completion_get_activities_completion_status`
  - `core_completion_update_activity_completion_status_manually`
- **Achèvement à activer :** sur le site et dans chaque cours. Sans ces réglages, les cases restent locales.

**Routes**
- `GET /completion/progress?courseId=`
- `PUT /completion/modules/:moduleId { completed }` (409 si l'achèvement est automatique)

**Fichiers :** `sync/pull/pullCompletion.ts`, `sync/push/pushCompletion.ts`, `services/completion.service.ts`, `frontend/src/utils/progress.js`, `components/courses/CompletionToggle.jsx`, `components/courses/CourseProgressCard.jsx`.

**Migration :** `20261229120000_module_completion`.

**Tests :** `backend/tests/sync/progression.test.ts`, `frontend/tests/ecrans/progression.test.jsx`.

---

## 14. Lanceur plus robuste

**Problème corrigé :** après un `git pull` qui modifie le schéma de la base, la synchro échouait avec `Cannot read properties of undefined (reading 'findMany')`, et les cours ne s'ouvraient plus. Le backend gardait l'ancien client Prisma.

**Corrections**
- **Au lancement :** le lanceur relance `npm run db:generate` si un `schema.prisma` est plus récent que le client généré. Il relance `npm install` si un `package-lock.json` est plus récent que la dernière installation.
- **Rechargement du backend :** `nodemon` surveille le client Prisma généré, et le backend redémarre tout seul après une régénération (`backend/nodemon.json`).
- **Double clic :** un verrou empêche deux lancements en même temps. Avant, un double clic démarrait deux backends, et « Arrêter » visait le mauvais.

Voir aussi [launcher/LISEZMOI.md](../launcher/LISEZMOI.md).

---

## 15. Reprendre là où on s'était arrêté

**Utilisateur**
- **Lecteur intégré :** les PDF et les vidéos s'ouvrent dans l'application (page `/app/read/:fileId`) au lieu d'un nouvel onglet. Cela marche depuis un cours, un dossier ou la Médiathèque.
- **PDF :** le lecteur rouvre à la dernière page lue. Il propose le défilement continu, un champ « page N / total » et un zoom de 50 à 300 %.
- **Vidéos :** la lecture reprend à la dernière seconde regardée. Elle repart du début dans deux cas : moins de 5 s vues, ou moins de 10 s restantes (vidéo finie).
- **Bandeau « Reprise à la page 4 » :** il permet de **revenir au début** ou de se fermer.
- **Tableau de bord :** un bloc **« Reprendre »** affiche les 6 derniers fichiers ouverts, avec la page ou le temps atteint et une barre d'avancement. Un clic rouvre le fichier et la croix le retire de la liste. Le bloc reste caché tant que rien n'a été ouvert.
- **Autres fichiers** (Word, images, archives…) : ils s'ouvrent toujours dans le navigateur, mais apparaissent quand même dans « Reprendre ».
- **Fichier pas encore téléchargé :** le lecteur propose « Télécharger pour lire ».
- **Bouton « Ouvrir dans le navigateur » :** il est dans la barre du lecteur, en secours.

**Fonctionnement**
- **Stockage :** la position est gardée dans la base chiffrée du profil (table `ReadingProgress`, une ligne par fichier) et n'est **jamais envoyée à Moodle**. Chaque profil a ses propres positions.
- **Enregistrement :** au plus toutes les 2 s pendant la lecture, et une dernière fois en quittant la page ou en changeant d'onglet.
- **Suppression du fichier local :** sa position disparaît avec lui (suppression en cascade).
- **pdf.js** (`pdfjs-dist`) dessine les pages, et seulement celles proches de l'écran. Il est chargé uniquement à l'ouverture d'un PDF (fichier séparé d'environ 450 Ko), et l'application reste légère au démarrage.

**Routes**
- `GET /reading/recent?limit=` (1 à 20, 6 par défaut)
- `GET /reading/files/:fileId` : fichier, cours, téléchargé ou non, position enregistrée
- `PUT /reading/files/:fileId { position, total }` (`{}` : marque seulement le fichier comme ouvert)
- `DELETE /reading/files/:fileId` : retire le fichier de « Reprendre »

**Fichiers**
- **Backend :** `services/reading.service.ts`, `controllers/reading.controller.ts`, `routes/reading.routes.ts`.
- **Frontend :** `pages/app/Reader.jsx`, `components/reader/PdfReader.jsx`, `components/reader/VideoReader.jsx`, `components/reader/ResumeStrip.jsx`, `hooks/useOpenFile.js`, `utils/reading.js`, `services/reading.service.js`.
- **Supprimé :** l'ancien lecteur vidéo `pages/app/courses/VueVideos.jsx`, remplacé par `VideoReader`.

**Migration :** `20261229130000_reading_progress`.

**Tests :** `backend/tests/api/reprendre.test.ts`, `frontend/tests/ecrans/reprendre.test.jsx`.

**Limites**
- **PDF protégés par mot de passe :** ils ne s'ouvrent pas dans le lecteur, il faut utiliser « Ouvrir dans le navigateur ».
- **Pas de recherche de texte** dans le PDF.

---

## 16. Correction en série

**Utilisateur (enseignant)**
- **Démarrer :** sur la page d'un devoir, le bouton **« Corriger les copies (N à évaluer) »** ouvre la première copie à évaluer. On peut aussi cliquer sur « Corriger » ou « Modifier » dans la liste des copies.
- **« Enregistrer et passer à la suivante » :** ce bouton enregistre la note et ouvre la prochaine copie **à évaluer**. Il saute les copies déjà notées, et repart du début si besoin.
- **Fin de la série :** un message indique « Toutes les copies sont évaluées ».
- **Rester sur la copie :** « Enregistrer sans changer de copie » enregistre sans passer à la suivante.
- **Avancement :** une barre indique par exemple « 2 / 3 copies évaluées ».
- **Changer de copie :** les flèches ‹ › font passer d'une copie à l'autre. Le menu **« Copie N / total »** permet d'aller directement chez un élève. Une pastille y montre l'état de chaque copie : à évaluer, évaluée (✓), ou modifiée mais pas enregistrée.
- **Rien n'est perdu en changeant de copie :** une note ou un commentaire tapé sans être enregistré reste gardé tant qu'on est dans la correction.
- **Quitter :** « Retour au devoir » ne demande plus de confirmation : les notes et commentaires pas encore enregistrés restent en brouillon sur l'ordinateur et reviennent à la réouverture du devoir ([section 22](#22-réflexes-ux)).
- **Commentaires déjà utilisés :** ceux de ce devoir sont proposés sous « Réutiliser un commentaire », les plus fréquents d'abord. Un clic les ajoute au commentaire.
- **Raccourcis :**
  - **Ctrl+Entrée** (⌘+Entrée sur Mac) : enregistrer et passer à la suivante.
  - **Alt+←** / **Alt+→** : copie précédente ou suivante.
- **Notes à virgule :** la note accepte la virgule (`12,5`). Une note hors barème est refusée avec un message, et rien n'est envoyé.

**Fonctionnement**
- **Enregistrement :** chaque note passe par la même route qu'avant, `PUT /submissions/:id/grade`. Elle est enregistrée localement et part vers Moodle à la prochaine synchro.
- **Aucun rechargement entre deux copies :** la file des copies est mise à jour sur place après chaque enregistrement. La liste des devoirs n'est rechargée qu'en quittant, et seulement si une note a été enregistrée.

**Fichiers :** `frontend/src/pages/app/evaluations/components/TeacherGradePage.jsx`, `frontend/src/utils/gradingQueue.js`, `AssignmentDetailsTeacher.jsx` (bouton « Corriger les copies »), `Assignment.jsx`.

**Pas de migration, pas de nouvelle route.**

**Tests :** `frontend/tests/ecrans/correction.test.jsx`.

---

## 17. Synchronisation automatique

**Utilisateur**
- **Plus besoin de cliquer sur « Synchroniser » :** les modifications faites sur l'ordinateur partent toutes seules vers Moodle dans les 15 secondes, si Moodle est joignable.
- **Nouveautés de Moodle :** elles sont récupérées à la connexion, quand Moodle redevient joignable, et toutes les 15 minutes.
- **Badge de la barre du haut :** il indique « Synchronisation… », « 2 modifications en attente », « 1 modification non envoyée » (refusée par Moodle) ou « Session Moodle expirée : reconnectez-vous ».
- **Le bouton « Synchroniser » reste disponible :** si une synchro automatique tourne déjà, il affiche « Une synchronisation est déjà en cours » au lieu d'une erreur.

**Fonctionnement**
- **C'est le backend qui décide quand synchroniser** (`sync/autoSyncScheduler.ts`). Le frontend active la synchro automatique à la connexion, signale le retour du réseau ou le retour sur l'onglet, et affiche l'état.
- **Deux sortes de synchro :**
  - **envoi seul :** toutes les 15 s, s'il y a des modifications en attente. Il ne récupère rien et ne fait pas avancer le curseur ;
  - **synchro complète :** à la connexion, au retour de Moodle et toutes les 15 min.
- **Quand quelque chose ne va pas :**

| Situation | Réaction |
|---|---|
| Moodle injoignable | Pas de synchro, donc rien dans l'historique ; synchro complète dès son retour |
| Échec | Attente croissante avant de réessayer (15 s, 30 s, 60 s…, au plus 5 min) |
| Modifications refusées par Moodle | Renvoyées toutes les 5 min, pas toutes les 15 s |
| Token Moodle expiré | Pause jusqu'à la reconnexion ou au renouvellement du token |
| Synchro déjà en cours | Une seule synchro par profil, avec le même verrou que le bouton |
| Profil en cours de suppression | Pas de synchro, et la synchro automatique de ce profil s'arrête |

- **Application fermée :** le frontend donne des nouvelles toutes les 10 s. Sans nouvelles pendant 90 s, le backend arrête la synchro automatique de ce profil. La déconnexion l'arrête aussi.
- **Historique :** une synchro automatique qui n'a rien envoyé ni reçu n'y apparaît pas. Les échecs et les synchros qui ont changé quelque chose y restent. Le badge affiche quand même l'heure de la dernière synchro automatique réussie.

**Réglages** (facultatifs, dans `backend/.env`)
- `AUTO_SYNC=false` : désactive la synchro automatique.
- `AUTO_SYNC_TICK_MS=15000` : fréquence de l'envoi des modifications en attente.
- `AUTO_SYNC_FULL_EVERY_MS=900000` : fréquence de la synchro complète (15 min).

**Routes**
- `POST /sync/auto/start` : activer, après la connexion.
- `POST /sync/auto/stop` : arrêter.
- `POST /sync/auto/trigger { reason }` : `online`, `focus`, `local-change` ou `manual`.
- `GET /sync/auto/status` : état, appelé aussi régulièrement comme signe de vie du frontend.

**Fichiers**
- **Backend :** `sync/autoSyncScheduler.ts`, `sync/autoSync.ts`, `controllers/autoSync.controller.ts`, `controllers/sync.controller.ts` (`launchSync`), `sync/engine.ts` (mode envoi seul, historique allégé).
- **Frontend :** `hooks/useAutoSync.js`, `services/autoSync.service.js`, `components/simple/SyncStatusBadge.jsx`.

**Pas de migration. Aucun changement côté Moodle.**

**Tests :** `backend/tests/sync/autoSync.test.ts`, `backend/tests/sync/autoSyncMoteur.test.ts`, `frontend/tests/ecrans/syncAuto.test.jsx`.

## 18. Journal d'activité

**Utilisateur**
- **Page « Journal d'activité »** (`/app/activity`) : menu du profil, Ctrl+K, ou bouton « Ouvrir le journal » dans les Réglages.
- **Bloc « Connexions » :**
  - connexion en cours et connexion précédente, avec l'appareil (« Chrome / Linux ») et l'heure ;
  - nombre de mots de passe incorrects sur 30 jours, et le conseil de changer de mot de passe si ce n'était pas vous.
- **Liste des actions, regroupées par jour** (« Aujourd'hui », « Hier », puis la date).
  - Chaque ligne : l'action, l'élément visé (« Copie notée : TP 2 — Boris Kamga »), le cours, l'appareil et l'heure.
  - Badges « Échec » et « Automatique ».
- **Filtres :**
  - catégories : connexion et sécurité, cours, devoirs et notes, calendrier, fichiers, notes, synchronisation, profil ;
  - « Échecs seulement » ;
  - période : 7 jours, 30 jours (par défaut) ou tout.
- **« Afficher plus »** charge 50 lignes de plus.
- **« Exporter (CSV) »** télécharge le journal avec les filtres en cours, prêt pour Excel (séparateur « ; », accents conservés).

**Ce qui est enregistré**

| Catégorie | Actions |
|---|---|
| Connexion | connexion, mot de passe incorrect, déconnexion |
| Sécurité | mot de passe changé, réinitialisé avec Moodle (réussi ou refusé), connexion à Moodle renouvelée, action refusée faute de droits (403) |
| Profil | nom modifié, photo changée ou retirée |
| Cours | création de cours, de section, d'élément ; inscription, désinscription ; activité marquée terminée ou non |
| Devoirs et notes | brouillon enregistré, devoir remis, copie notée |
| Calendrier | événement ajouté, modifié, supprimé |
| Fichiers | téléchargement (un fichier ou plusieurs), fichier retiré de l'ordinateur, place libérée |
| Notes | note personnelle enregistrée ou supprimée |
| Synchronisation | chaque synchro lancée par le bouton ; une synchro automatique seulement si elle a envoyé, reçu ou échoué |

- **Chaque ligne contient :**
  - l'action et sa catégorie ;
  - réussite ou échec (avec le code HTTP en cas d'échec) ;
  - l'élément visé (type et identifiant), l'adresse IP et l'appareil.
- **Jamais enregistré :** le contenu saisi (mot de passe, texte d'un devoir, commentaire de correction, note personnelle), ni le User-Agent complet. L'appareil n'en garde que le navigateur et le système.
- **Pas enregistré non plus :**
  - les lectures (GET) ;
  - la position de lecture, sauvegardée toutes les 2 s ;
  - les signaux de la synchro automatique ;
  - la suppression du profil, car sa base disparaît avec lui.

**Fonctionnement**
- **Table `AuditLog`** dans la base chiffrée de chaque profil. Le journal reste sur l'ordinateur, rien n'est envoyé à Moodle.
- **Middleware `auditTrail`** posé par le registre des routes (`routes/index.ts`) sur tous les modules protégés, juste après `authenticate`. Une fois la réponse envoyée, il cherche la route dans le catalogue `AUDITED_ROUTES` (`services/audit.service.ts`). Ajouter une action au journal = ajouter une ligne au catalogue.
- **Enregistrements explicites :**
  - connexion et mot de passe incorrect dans `auth.service.ts` (`login`), car la route est publique ;
  - réinitialisation du mot de passe (`resetClientPassword`) ;
  - fin de chaque synchro dans `launchSync`, avec les chiffres envoyés / reçus.
- **Le journal ne bloque jamais une action :** si l'écriture échoue, l'erreur est seulement affichée dans la console du backend.
- **Noms affichés :** retrouvés au moment de la lecture (titre du cours, nom du devoir, élève d'une copie). Un élément supprimé depuis garde sa ligne, sans nom.
- **Conservation :** 180 jours. Les lignes plus anciennes sont supprimées à chaque connexion.

**Routes**
- `GET /audit?category=&status=&from=&to=&cursor=&limit=` : le plus récent d'abord. `category` accepte plusieurs valeurs séparées par des virgules. `cursor` est l'id de la dernière ligne reçue. `limit` va jusqu'à 500.
- `GET /audit/summary` : connexion en cours et précédente, mots de passe incorrects et échecs sur 30 jours.

**Fichiers**
- **Backend :**
  - `services/audit.service.ts` : catalogue, écriture, lecture, résumé, purge ;
  - `middlewares/auditTrail.ts`, `controllers/audit.controller.ts`, `routes/audit.routes.ts` ;
  - `services/auth.service.ts`, `controllers/sync.controller.ts`.
- **Frontend :**
  - `pages/app/Activity.jsx`, `services/audit.service.js` ;
  - `utils/audit.js` : libellés, regroupement par jour, CSV ;
  - liens dans `Navbar.jsx`, `GlobalSearch.jsx` et `Settings.jsx`.

**Migration :** `20261230120000_audit_log` (table `AuditLog`), appliquée au démarrage du backend. Aucun changement côté Moodle.

**Tests :** `backend/tests/audit/journal.test.ts`, `backend/tests/audit/synchro.test.ts`, `frontend/tests/ecrans/journal.test.jsx`, `frontend/tests/utils/audit.test.js`.

**Limites**
- **Pas de journal des actions faites directement sur Moodle :** seules les actions passées par ce client sont enregistrées.
- **Adresse IP :** sur l'ordinateur, c'est presque toujours `127.0.0.1`. Elle ne devient utile que si le backend est installé sur un serveur.

## 19. Forums hors ligne

**Utilisateur**
- **Onglet « Forums » d'un cours** : un lien par forum (annonces, forum général, questions-réponses…), avec le nombre de discussions, de discussions non lues et de messages en attente d'envoi.
- **Les forums apparaissent aussi dans le contenu du cours**, à leur place dans les sections, avec un bouton « Ouvrir ».
- **Écran d'un forum** (`/app/forums/:forumId`) :
  - discussions épinglées d'abord, puis la plus récemment active ;
  - pastille orange et « 2 nouveaux » sur les discussions avec des messages non lus ;
  - badge « En attente d'envoi », et la raison si Moodle a refusé l'envoi ;
  - bouton « Nouvelle discussion » si Moodle l'autorise dans ce forum (jamais dans les annonces pour un étudiant).
- **Écran d'une discussion** (`/app/forums/discussions/:discussionId`) :
  - fil des messages, les réponses en retrait sous le message auquel elles répondent (3 niveaux au plus, lisible sur mobile) ;
  - badge « Nouveau » sur les messages arrivés depuis la dernière ouverture ;
  - « Répondre » sous chaque message, et « Répondre à la discussion » en bas. Ctrl+Entrée envoie ;
  - un message pas encore parti affiche « En attente d'envoi » et « Annuler l'envoi », sans fenêtre de confirmation : « Rétablir » le remet pendant quelques secondes ([section 22](#22-réflexes-ux)) ;
  - « Synchroniser maintenant » dans le bandeau quand un message attend.
- **Tout fonctionne hors ligne :** lire les discussions déjà reçues, répondre, ouvrir une discussion. Les messages partent à la synchronisation suivante (manuelle ou automatique).

**Synchronisation**
- **Réception (`pullForums`)**, après la structure des cours :
  - forums des cours suivis (`mod_forum_get_forums_by_courses`) ;
  - les 30 discussions les plus récentes de chaque forum (`mod_forum_get_forum_discussions`, ou `…_paginated` sur un ancien Moodle) ;
  - les messages d'une discussion (`mod_forum_get_discussion_posts`, ou `mod_forum_get_forum_discussion_posts`), **seulement si elle a bougé** depuis la dernière synchro.
  - Une discussion ou un forum supprimé sur Moodle disparaît, sauf s'il contient un message en attente d'envoi.
  - Forums absents du service web : la synchro continue sans erreur.
- **Envoi (`pushForumPosts`)** :
  - nouvelles discussions (`mod_forum_add_discussion`), puis lecture de leur premier message pour connaître son id ;
  - réponses (`mod_forum_add_discussion_post`), dans l'ordre d'écriture. Une réponse à un message lui-même pas encore envoyé attend qu'il soit parti.
  - Un envoi refusé reste en attente, avec la raison (`lastError`) affichée sous le message. Il est retenté à chaque synchro.
- **Page Synchronisation :** les messages en attente apparaissent dans « En attente d'envoi » (« Forum · réponse »).
- **Le client gagne :** un message écrit hors ligne n'est jamais effacé par une réception.

**Lu / non lu**
- Gardé sur cet ordinateur : ouvrir une discussion la marque comme lue. Ses propres messages ne comptent jamais comme non lus.
- Rien n'est envoyé à Moodle (le suivi des lectures de Moodle n'est pas modifié).

**Sécurité**
- Le texte saisi est converti en HTML échappé (`textToHtml`) : paragraphes et retours à la ligne gardés, aucune balise interprétée.
- Le HTML reçu de Moodle passe par `utils/safeHtml.js` avant affichage : liste blanche de balises et d'attributs, sans script, événement, iframe ni lien `javascript:`. Les liens s'ouvrent dans un nouvel onglet. **Les consignes de devoirs passent aussi par ce filtre** (elles étaient affichées sans nettoyage).
- Journal d'activité : « Discussion ouverte », « Réponse écrite » et « Envoi annulé » (nouvelle catégorie « Forums »), jamais le texte du message.

**Routes**
- `GET /forums?courseId=` : forums d'un cours.
- `GET /forums/:forumId/discussions`, `POST /forums/:forumId/discussions` `{ subject, message }`.
- `GET /forums/discussions/:discussionId` : messages (marque la discussion comme lue).
- `POST /forums/posts/:postId/replies` `{ message }`.
- `DELETE /forums/posts/:postId` : annule un message pas encore envoyé, avec les réponses locales écrites dessous. Le premier message d'une discussion créée hors ligne annule toute la discussion. Un message déjà sur Moodle renvoie 409.
- Sujet : 255 caractères au plus ; message : 20 000.

**Fichiers**
- **Backend :**
  - `sync/pull/pullForums.ts`, `sync/push/pushForumPosts.ts` (inscrits dans `pull/index.ts`, `push/index.ts` et les étapes de `engine.ts`) ;
  - `services/forum.service.ts`, `controllers/forum.controller.ts`, `routes/forum.routes.ts` ;
  - `sync/pending.ts` (type `forum_post`), `services/audit.service.ts`, `services/course.service.ts` (forum joint aux modules).
- **Frontend :**
  - `pages/app/forums/Forum.jsx`, `pages/app/forums/ForumDiscussion.jsx` ;
  - `components/forums/CourseForums.jsx`, `components/forums/NewDiscussionDialog.jsx` ;
  - `services/forums.service.js`, `utils/forum.js` (fil, dates, non lus), `utils/safeHtml.js` ;
  - `CourseDetail.jsx` (onglet et éléments « forum »), `services/courses.service.js`, `SyncHistory.jsx`, `Activity.jsx`.

**Configuration Moodle :** le plugin `local_offline_sync` (version 2026123100 et suivantes) ajoute tout seul les fonctions `mod_forum_*` au service `moodle`, à l'installation ou à la mise à jour de Moodle (voir [section 21](#21-service-moodle-configuré-par-le-plugin)). Sans elles, l'onglet « Forums » reste vide, sans erreur. Le forum « Annonces » de chaque cours n'accepte que les enseignants ; pour que les étudiants écrivent, il faut un « Forum standard » ou un forum « Questions-réponses » dans le cours.

**Migration :** `20261231120000_forums` (tables `Forum`, `ForumDiscussion`, `ForumPost`), appliquée au démarrage du backend. Après avoir récupéré la branche : `cd backend && npm run db:generate` si le lanceur ne l'a pas fait.

**Tests :** `backend/tests/forums/forums.test.ts`, `frontend/tests/ecrans/forums.test.jsx`, `frontend/tests/utils/forum.test.js`.

**Limites**
- **Images et pièces jointes des messages :** les adresses Moodle demandent une connexion, elles ne s'affichent qu'en ligne. Pas encore de pièce jointe à l'écriture.
- **Pas de modification ni de suppression** d'un message déjà envoyé (à faire sur Moodle).
- **Groupes :** pas de choix du groupe à l'écriture. Moodle applique ses propres règles ; s'il refuse, la raison s'affiche sous le message.
- **30 discussions par forum** gardées hors ligne (les plus récentes).

## 20. Thèmes clair et sombre affinés

**Utilisateur**
- **Thème sombre :**
  - charbon presque neutre au lieu d'un gris brun ;
  - trois niveaux de surface bien distincts : fond, cartes, menus. Les cartes se détachent du fond sans bordure lourde ;
  - relief par un fin liseré clair en haut des cartes (une ombre ne se voit pas sur fond sombre) ;
  - bandeaux orange en « braise » : orange plus profond, titre en clair, moins éblouissant.
- **Thème clair :** gris neutres au lieu de gris bleutés, plus accordés à l'orange ; ombres courtes et nettes.
- **Changement de thème en fondu** (environ 0,25 s), sauf au chargement de la page et si le système demande de réduire les animations.
- **Commandes du navigateur** (listes déroulantes, barres de défilement, champs de date) dans le thème choisi. Sélection de texte teintée d'orange.
- **Calendrier du tableau de bord :** grille fine au lieu d'une boîte par jour, week-end teinté, jour courant surligné.

**Corrections**
- Chronologie du tableau de bord : les badges (« Utilisateur », « Cours ») n'étaient plus coupés à droite.
- Navbar à 1280 px : « Médiathèque » ne chevauche plus la loupe. Le détail « Synchro il y a… » n'apparaît qu'en très grand écran ; il reste dans l'infobulle du badge et dans le menu mobile.

**Fonctionnement**
- **Couleurs :** variables `:root` (clair) et `.dark` (sombre) dans `frontend/src/index.css`, avec `color-scheme` pour les commandes natives.
- **Ombres :** variables `--elev-xs`, `--elev-1`, `--elev-2`, `--elev-3` définies pour chaque thème. Les classes Tailwind `shadow-xs` à `shadow-xl` les utilisent (`@theme inline`) : toutes les ombres de l'application changent avec le thème.
- **Bandeau sombre :** `.dark .orange-banner` (dégradé « braise », texte clair). Les boutons du bandeau héritent de la couleur du texte.
- **Fondu :** `applyThemeToDOM` (`utils/theme.utils.js`) passe par `document.startViewTransition` quand le navigateur le permet ; sinon la bascule est directe.
- **Calendrier :** grille à lignes de 1 px (`gap-px` sur fond de bordure) ; fonds de cellule opaques (mélange avec la couleur de carte) pour que la couleur des lignes ne transparaisse pas.

**Fichiers :** `frontend/src/index.css`, `utils/theme.utils.js`, `components/content/Calender.jsx`, `components/content/Chronologie.jsx`, `components/simple/SyncStatusBadge.jsx`.

**Tests :** aucun test ajouté (changement visuel). Suite frontend complète au vert ; captures avant/après en clair, en sombre et sur mobile.

**Limites**
- Les ombres colorées (`shadow-primary/20`, par exemple) prennent la couleur neutre des variables `--elev-*`.
- Le fondu n'existe que dans les navigateurs qui gèrent les View Transitions (Chrome, Edge) ; ailleurs, le changement est immédiat.

## 21. Service Moodle configuré par le plugin

**Pourquoi**
- Pour les démonstrations en réseau, **un PC joue le serveur Moodle** ; les téléphones et les autres PC (enseignant, étudiants) n'ont que l'application et l'adresse du serveur ([RESEAU_LOCAL.md](RESEAU_LOCAL.md)).
- La configuration du service web (`moodle` et ses fonctions) vit **sur le serveur Moodle**. Faite à la main, elle était à refaire sur chaque nouveau serveur, et une fonction oubliée cassait une fonctionnalité en silence (c'est arrivé avec les forums).

**Ce que fait le plugin `local_offline_sync`**
- **À l'installation et à chaque mise à jour** (`db/install.php`, `db/upgrade.php`) : crée le service `moodle` s'il n'existe pas, sinon réutilise celui créé à la main. Il l'active, autorise l'envoi et le téléchargement de fichiers, et ajoute toutes les fonctions appelées par le backend.
- **Ne retire jamais rien** : une fonction ajoutée à la main reste.
- **Fonctions absentes de la version de Moodle** (fonctions de repli des anciens Moodle, par exemple) : ignorées.
- **Script de réparation** : `php local/offline_sync/cli/setup_service.php` (ou `public/local/...` sur Moodle 5.x), depuis le dossier de Moodle. Il affiche ce qu'il a ajouté et purge les caches.

**Mise en place sur un serveur Moodle**
1. Installer le plugin : *Administration du site > Plugins > Installer des plugins* avec `backend/docs/offline_sync.zip`, ou copie du dossier puis `php admin/cli/upgrade.php --non-interactive`.
2. C'est tout : le service est prêt. Il reste à créer les comptes et les cours, et à activer les services web et le protocole REST (README, étape 1).

**Ajouter une fonction Moodle au backend**
1. L'ajouter à `local_offline_sync_required_functions()` (`backend/docs/offline_sync/locallib.php`).
2. Augmenter `$plugin->version` (`version.php`) et ajouter une étape avec ce numéro dans `db/upgrade.php`.
3. Régénérer `backend/docs/offline_sync.zip` (dossier `offline_sync/` à la racine de l'archive).

**Fichiers :** `backend/docs/offline_sync/locallib.php`, `db/install.php`, `db/upgrade.php`, `cli/setup_service.php`, `version.php` (2026123100), `backend/docs/offline_sync.zip`, `README.md` (étape 3).

**Tests :** pas de test automatique (code exécuté par Moodle). Vérifié à la main sur Moodle 5.3.2 (PHP 8.4) :
- mise à jour du plugin (2026121401 → 2026123100) : 8 fonctions ajoutées au service existant (les 5 de forum, les 2 de progression et `core_course_get_user_administration_options`, qui manquaient aussi) ;
- script relancé : rien ajouté ; les 2 fonctions de repli absentes de Moodle 5.3 sont signalées et ignorées ;
- fonction retirée à la main : remise par le script ;
- `mod_forum_get_forums_by_courses` et `mod_forum_get_forum_discussions` répondent avec le token d'un étudiant (plus d'`Access control exception`).

**Limites**
- Les comptes, cours et forums restent à créer sur chaque serveur (contenu Moodle, pas configuration).
- Un service `moodle` dont on aurait retiré une fonction à la main est complété à la prochaine mise à jour du plugin ou avec le script, pas avant.

## 22. Réflexes UX

Six habitudes des applications modernes, appliquées partout dans l'interface.

**1. Ctrl+K et raccourcis clavier**
- **Ctrl+K** (⌘K sur Mac) ouvre la recherche depuis n'importe quelle page (déjà là, [section 5](#5-recherche-globale-ctrlk)).
- **Nouveaux raccourcis :**

  | Raccourci | Action |
  |---|---|
  | Alt+Maj+S | Synchroniser |
  | Alt+Maj+L | Basculer clair / sombre |
  | ? | Afficher tous les raccourcis |
  | G puis T / C / D / M | Tableau de bord, Cours, Devoirs, Médiathèque |
  | + / − | Zoom du lecteur PDF |
  | Ctrl+Entrée | Envoyer un message de forum ; en correction, enregistrer et passer à la copie suivante |
  | Alt+← / Alt+→ | Copie précédente / suivante (correction) |

- Les raccourcis à une touche (« ? », « G puis C », « + ») sont ignorés pendant la saisie et quand une fenêtre est ouverte.
- **Fenêtre d'aide** : touche « ? », ou « Raccourcis clavier » dans le menu du profil.

**2. Raccourci écrit dans l'infobulle**
- En survolant un bouton (ou en y arrivant au clavier), une infobulle donne son nom et ses touches : recherche, synchroniser, thème, envoyer, copie précédente / suivante, enregistrer la note, zoom.
- Les boutons portent aussi `aria-keyshortcuts`, lu par les lecteurs d'écran.

**3. Enregistrement automatique, sans bouton**
- **Devoir (étudiant)** : la réponse et la remarque s'enregistrent toutes seules 1,5 s après la dernière frappe, et en quittant la page. Le bouton « Enregistrer le brouillon » disparaît ; à sa place, « Enregistrement… », puis « Enregistré à 14:32 » (avec « Réessayer » en cas d'échec).
- **Forums** : une réponse ou une nouvelle discussion en cours est gardée en brouillon sur l'ordinateur. Elle revient en rouvrant la discussion (« Brouillon retrouvé »).
- **Correction** : les notes et commentaires pas encore enregistrés sont gardés par devoir et reviennent à la réouverture.
- Les notes personnelles s'enregistraient déjà toutes seules ([section 10](#10-notes-personnelles)).

**4. « Annuler » au lieu de « Êtes-vous sûr ? »**
- L'action se voit tout de suite, mais ne part qu'après **6 secondes**. Un message en bas à droite propose « Annuler ».

  | Action | Avant | Maintenant |
  |---|---|---|
  | Répondre sur un forum | envoi immédiat | message affiché tout de suite ; « Annuler » remet le texte dans le champ |
  | Annuler l'envoi d'un message | fenêtre de confirmation | message retiré ; « Rétablir » le remet |
  | Remettre un devoir | `confirm()` du navigateur | « Remise du devoir… » ; « Annuler » laisse le brouillon |
  | Libérer l'espace d'un cours | fenêtre de confirmation | fichiers grisés ; « Annuler » les garde |
  | Supprimer une note personnelle | suppression sans retour | « Annuler » remet la note |
  | Quitter la correction | « Quitter sans enregistrer ? » | rien à confirmer : les brouillons restent |

- La suppression d'un profil garde sa fenêtre de confirmation : elle efface la base locale et ne se rattrape pas.
- Si l'application est fermée pendant le délai, l'action part quand même (`pagehide`) : ce qui a été demandé n'est jamais perdu.

**5. Squelettes pendant le chargement**
- À la place d'un rond qui tourne : la forme de la page apparaît tout de suite (bandeau, onglets, lignes).
- Nouveaux squelettes : fiche d'un cours du catalogue, ouverture d'un fichier et d'un PDF (feuilles avec des lignes), brouillon d'un devoir. Les listes (cours, devoirs, médiathèque, tableau de bord, forums…) en avaient déjà.
- Le texte « Chargement… » reste annoncé aux lecteurs d'écran.

**6. Reprise au bon endroit**
- **« Précédent »** ramène à la position de défilement quittée (liste des cours, long devoir…) ; une page ouverte par un lien s'affiche en haut.
- **Onglet du cours dans l'adresse** (`?tab=forums`) : actualiser ou revenir en arrière rouvre le même onglet.
- **Après une reconnexion**, le tableau de bord propose « Reprendre là où vous étiez ? » avec le nom de la dernière page (une fois par session, page de moins de 7 jours).
- Brouillons retrouvés (point 3). PDF et vidéos reprenaient déjà à la bonne page ([section 15](#15-reprendre-là-où-on-sétait-arrêté)).

**Coins moins arrondis**
- Rayon de base de 10 à 8 px, avec une échelle plus resserrée : `rounded-lg` 8 px, `rounded-xl` 10 px, `rounded-2xl` 12 px, `rounded-3xl` 14 px (avant 10, 14, 18, 22).
- Bandeaux orange : coins du bas de 32-48 px à 16-24 px.
- **Fini les formes en pilule** :
  - boutons des bandeaux, boutons de la barre du haut (recherche, thème, menu du profil), badge de synchro et filtres du journal : coins de 8 px (`rounded-lg`) ;
  - badges et étiquettes (statut d'un devoir, « Nouveau », « En attente d'envoi », compteurs, événements du calendrier) : coins de 6 px (`rounded-md`), y compris le composant `Badge` ;
  - cartes des devoirs : 12 px (`rounded-2xl`), comme les autres cartes.
- Restent ronds : les avatars, les points de couleur, les barres de progression et les cases à cocher rondes.

**Fonctionnement**
- **Raccourcis** : une seule liste, `utils/shortcuts.js`, utilisée par les écouteurs, les infobulles et la fenêtre d'aide. `matchShortcut` lit `e.code` avec Alt (sur certains claviers, Alt+Maj+S donne un autre caractère dans `e.key`).
- **Écouteur global** : `hooks/useGlobalShortcuts.js`, monté dans la `Navbar`.
- **Infobulle** : `components/simple/Hint.jsx` (Radix Tooltip, `components/ui/tooltip.jsx`) et `components/ui/kbd.jsx`.
- **Annuler** : `utils/undo.js`. `undoable({ message, commit, onUndo, onError })` affiche un toast sonner avec « Annuler » et n'appelle `commit` qu'après le délai.
  - Le délai retarde la **requête elle-même**. Montrer le message comme envoyé puis l'annuler ensuite ne suffirait pas : la synchronisation automatique envoie les modifications toutes les 15 s, et le message pourrait partir vers Moodle avant l'annulation.
- **Brouillons** : `utils/drafts.js` (localStorage, clé par profil `draft:v1:<profil>:<nom>`, oubliés après 30 jours) et `hooks/useDraft.js`, un `useState` qui se garde tout seul.
- **Enregistrement automatique** : `hooks/useAutoSave.js` (délai, états, `flush()` pour enregistrer tout de suite) et `components/simple/AutoSaveStatus.jsx`.
- **Squelettes** : `components/feedback/Skeletons.jsx` (`DetailSkeleton`, `DocumentSkeleton`).
- **Reprise** : `hooks/useScrollMemory.js` (positions par entrée d'historique, en sessionStorage, restaurées seulement sur « Précédent / Suivant ») et `hooks/useLastPage.js` (dernière page par profil), montés dans `layouts/AppLayout.jsx`.

**Fichiers :**
- nouveaux : `utils/shortcuts.js`, `utils/undo.js`, `utils/drafts.js`, `hooks/useGlobalShortcuts.js`, `hooks/useDraft.js`, `hooks/useAutoSave.js`, `hooks/useScrollMemory.js`, `hooks/useLastPage.js`, `components/ui/tooltip.jsx`, `components/ui/kbd.jsx`, `components/simple/Hint.jsx`, `components/simple/AutoSaveStatus.jsx`, `components/shortcuts/ShortcutsDialog.jsx`, `components/feedback/Skeletons.jsx` ;
- modifiés : `Navbar.jsx`, `IconLabelPicker.jsx`, `ThemePicker.jsx`, `ForumDiscussion.jsx`, `NewDiscussionDialog.jsx`, `AssignmentDetailsStudent.jsx`, `TeacherGradePage.jsx`, `StoragePanel.jsx`, `NoteEditor.jsx`, `CourseDetail.jsx`, `Course.jsx`, `Reader.jsx`, `PdfReader.jsx`, `AppLayout.jsx`, `index.css`, `fr.json`, `en.json`.

**Tests :**
- nouveaux : `tests/utils/reflexes.test.js` (délai d'annulation, « Annuler », exécution à la fermeture, erreurs ; brouillons par profil, vides, expirés ; reconnaissance des raccourcis) et `tests/ecrans/raccourcis.test.jsx` (Ctrl+K, Alt+Maj+S/L, « G puis C » ignoré pendant la saisie, fenêtre « ? », infobulle avec les touches, enregistrement automatique) ;
- mis à jour : forums (message affiché avant l'envoi, « Annuler » remet le texte, brouillon retrouvé, « Rétablir »), stockage (libération après le délai, « Annuler »), notes (suppression puis « Annuler »), correction (quitter sans fenêtre, brouillon retrouvé).
- Suite frontend : 210 tests au vert.

**Limites**
- Une remise de devoir annulée laisse le brouillon tel quel ; elle n'est pas envoyée.
- Les brouillons restent sur l'ordinateur où ils ont été écrits.
- La position de défilement n'est retenue que pour l'onglet ouvert (sessionStorage) ; elle ne survit pas à la fermeture de l'application.
