# Présentation des avancées — Moodle Client

Préparation du passage : **5 minutes de présentation, puis 10 minutes de questions.**
La consigne : ne présenter **que ce que nous avons ajouté** à la version laissée par le groupe précédent, de façon précise et concise. Chaque membre doit pouvoir défendre sa partie.

---

## 1. Le point de départ (à dire en une phrase)

Nous avons repris la **« Version stable et complète »** laissée en juillet 2026 par le groupe précédent : un client Moodle hors ligne (React + Express en JavaScript + SQLite) qui permettait déjà de consulter ses cours, préparer des devoirs et synchroniser avec Moodle.

**Ce qui n'allait pas en arrivant** (c'est ce qui justifie notre travail) :

| Domaine | Constat de départ |
|---|---|
| Fiabilité | Backend en JavaScript, sans aucune vérification avant l'exécution. Sur 15 actions de synchronisation testées, **6 ne marchaient pas**, la plupart **sans message d'erreur**, et l'application affichait quand même « succès ». |
| Sécurité | Token Moodle stocké **en clair**, secret de session **publié dans l'exemple de configuration**, contrôle d'origine (CORS) contournable, rôle calculé une seule fois et retombant en « étudiant » au moindre échec, un token réel laissé dans la documentation. |
| Interface | Textes flous et peu lisibles, éléments pas cliquables, interface **uniquement en français**, pas de thème sombre, lancement réservé à quelqu'un qui sait utiliser un terminal. |

---

## 2. Ce que nous avons apporté

| Membre | Apport | Ce qu'on peut montrer |
|---|---|---|
| **Daniel Kiki** | Backend entier migré en **TypeScript strict** (~70 fichiers, 9 bugs trouvés et corrigés au passage). **Synchronisation fiabilisée** : 15 actions testées sur un vrai Moodle, les 6 cassées corrigées. | Créer un devoir dans l'application → synchroniser → il apparaît sur Moodle, et l'enseignant y est inscrit |
| **Kevin Ketchemen** | **Sécurisation du backend** : mots de passe argon2id + chiffrement AES-256, token Moodle chiffré, vraie déconnexion, limite d'essais au login, rôle recalculé depuis Moodle à chaque connexion et synchro, routes centralisées. | Écran de connexion (liste des profils sans email), blocage après 5 erreurs |
| **Kendra Fokou** | **Tests automatiques** de l'API (vitest + supertest), nettoyage du HTML reçu de Moodle avant stockage, limites et contrôle des fichiers envoyés, nettoyage du dépôt. | `npm test` dans `backend/` (voir le point 6 : pas encore dans `main`) |
| **Elvira Noumsi** | **Refonte de l'interface** : nouvelle couleur principale, **thème clair/sombre**, **français/anglais**, textes rendus lisibles, page d'accueil revue. | Basculer langue et thème en direct |
| **Laurent Bilongo** | Application **rendue cliquable** et **lanceur en un clic** sous Linux (icône sur le bureau, installation automatique au premier lancement). | Lancer l'application depuis l'icône |
| **Feugain** | Refonte visuelle des pages **Cours** et **Devoirs** (PR #15, en revue). | Pages Cours et Devoirs, si la PR est intégrée |
| **Abdouramane Bichara** | Correction de la méthode d'appel (GET) vers l'API Moodle. | — |

> À compléter par le groupe : vérifier les noms, et ajouter les membres qui ne figurent pas dans l'historique Git.

### Avant / après (la diapositive clé)

| | Version précédente | Notre version |
|---|---|---|
| Langage du backend | JavaScript | TypeScript strict |
| Envoi d'une modification qui échoue | « Synchronisation terminée avec succès » | « X modification(s) non envoyée(s) à Moodle », renvoyée automatiquement à la synchro suivante |
| Changement de nom, cours créé par un enseignant, devoir créé hors ligne | Bloqués côté Moodle | Fonctionnent (vérifié sur un vrai Moodle) |
| Suppression sur Moodle | Restait dans l'application | Supprimée aussi, sauf un travail pas encore envoyé, qui est conservé |
| Notes d'un devoir | Une seule note, écrasée d'un élève à l'autre | Carnet de notes complet (élèves × devoirs) |
| Mot de passe local | bcrypt | argon2id + chiffrement AES-256 |
| Token Moodle en base | En clair | Chiffré |
| Déconnexion | Le jeton restait valable | Toutes les sessions fermées |
| Langues / thèmes | Français / clair | Français, anglais / clair, sombre, système |
| Lancement | Deux terminaux, `npm run dev` | Une icône sur le bureau |

---

## 3. Déroulé des 5 minutes

L'application est **déjà lancée** avant notre tour, avec un onglet Moodle ouvert à côté.

| Temps | Qui | Quoi |
|---|---|---|
| 0:00 – 0:30 | Chef d'équipe | « Nous avons repris le client Moodle hors ligne du groupe précédent. En arrivant, trois problèmes : synchro peu fiable, données mal protégées, interface difficile à utiliser. Voici ce que nous avons apporté, dans cet ordre. » |
| 0:30 – 1:15 | Laurent + Elvira | Lancement par l'icône. Passage en anglais puis retour en français, passage en thème sombre. Une phrase sur la lisibilité. |
| 1:15 – 2:00 | Kevin (+ Kendra) | Écran de connexion : la liste ne montre ni email ni rôle (ordinateur partagé), connexion avec le mot de passe local, qui fonctionne hors ligne. Une phrase sur le chiffrement, la limite d'essais et les tests automatiques. |
| 2:00 – 4:00 | Daniel | En enseignant : créer un devoir avec remise texte + fichier → **Synchroniser** → la barre monte jusqu'à 100 % → actualiser Moodle : le devoir est là. Montrer l'onglet **Notes** (carnet élèves × devoirs). Une phrase sur la migration TypeScript et la méthode : tester chaque action sur un vrai Moodle, corriger la cause, re-tester. |
| 4:00 – 5:00 | Chef d'équipe | Diapositive avant/après, puis ce qui reste à faire (point 5). « Nous sommes prêts pour vos questions. » |

Règles : **pas de code à l'écran** pendant les 5 minutes, une phrase par idée, on montre au lieu d'expliquer.

---

## 4. Questions probables du jury

| Question | Qui répond | Réponse courte |
|---|---|---|
| Pourquoi passer le backend en TypeScript ? | Daniel | Une erreur de donnée se voit à la compilation, pas devant l'utilisateur. La migration a d'ailleurs révélé 9 bugs, dont une note vide qui faisait échouer l'enregistrement de toutes les notes du cours. |
| Comment savez-vous que la synchro marche ? | Daniel | Chaque action a été testée sur un vrai Moodle (Docker), dans les deux sens : faire l'action, synchroniser, vérifier sur Moodle, puis l'inverse. 15 actions : 9 OK au départ, 6 cassées, toutes corrigées et re-testées. |
| Que se passe-t-il si on modifie la même chose des deux côtés ? | Daniel | C'est l'auteur qui gagne : l'étudiant pour sa remise de devoir, Moodle pour le contenu de cours. |
| Et si la connexion coupe pendant la synchro ? | Daniel | Un élément ne passe à « synchronisé » qu'après confirmation de Moodle. Le reste repart à la synchronisation suivante. |
| Pourquoi avoir modifié le plugin Moodle ? | Daniel | Moodle réserve certaines fonctions aux administrateurs (modifier n'importe quel utilisateur, inscrire quelqu'un). Le plugin fait la même chose que le site, avec les mêmes droits : il n'en accorde aucun de plus. |
| Pourquoi un mot de passe local en plus de celui de Moodle ? | Kevin | Pour se connecter hors ligne, sans jamais stocker le mot de passe Moodle. |
| Pourquoi argon2id et AES ? | Kevin | argon2id est l'algorithme recommandé par l'OWASP pour les mots de passe. Le chiffrement AES en plus protège les données même si quelqu'un copie le fichier de la base. |
| Comment est déterminé le rôle ? | Kevin | Depuis Moodle : administrateur du site, sinon droits d'édition sur un cours, sinon étudiant. Il est recalculé à chaque connexion et synchro. Si Moodle ne répond pas, on garde l'ancien rôle au lieu de rétrograder l'utilisateur. |
| Comment savez-vous que la sécurité tient ? | Kendra | Des tests automatiques vérifient les routes protégées, les rôles et le secret de session. |
| Pourquoi un thème sombre et l'anglais ? | Elvira | Confort de lecture (travail le soir, sensibilité à la lumière) et étudiants non francophones. « Système » suit le réglage de l'ordinateur : rien à configurer. |
| Pourquoi un lanceur en un clic ? | Laurent | Les utilisateurs sont des étudiants et des enseignants, pas des développeurs : ouvrir deux terminaux n'est pas acceptable pour eux. |
| Pourquoi la barre de progression et le message « non envoyé » ? | Daniel | Un étudiant qui voit « succès » croit avoir rendu son devoir. Un échec doit être visible. La barre ne recule jamais : l'utilisateur sait que ça avance. |
| Pourquoi la liste des profils sans email ? | Kevin | Sur un ordinateur partagé, n'importe qui voit cet écran : on n'y affiche que le nom. |
| Qu'est-ce qui ne marche pas encore ? | Chef d'équipe | Voir le point 5 : le dire franchement vaut mieux que se le faire découvrir. |

---

## 5. Limites connues (à assumer si on nous le demande)

- Un cours supprimé sur Moodle, ou un utilisateur désinscrit, reste dans l'application : ce n'est pas encore géré, pour ne pas effacer de travail local.
- Un mauvais mot de passe Moodle à la création du profil renvoie une erreur 502 au lieu d'un message clair.
- Les filtres du catalogue de cours ne sont pas branchés.
- Le lanceur en un clic n'existe que pour Linux.
- La photo de profil n'est pas encore enregistrée (aperçu seulement), et la suppression de compte est désactivée.

---

## 6. À faire avant le passage

**Décisions pour le chef d'équipe, ce soir :**
- [ ] Le travail de Kendra (tests, nettoyage HTML, limites d'upload) est sur la branche `Kevin-Ketchemen`, **pas dans `main`**. Il fusionne sans conflit. Soit on l'intègre ce soir **et on re-teste toute la démo**, soit on le présente comme « prêt, en cours d'intégration » sans le montrer dans l'application.
- [ ] La PR #15 (pages Cours et Devoirs) vise la branche `Noumsi`, déjà fusionnée : il faut la rediriger vers `main` et la tester, ou la laisser pour après.

**Préparation de la démo :**
- [ ] Supprimer les données de test (cours et devoirs « TEST-SYNC ») sur Moodle et dans les profils de la machine de démo.
- [ ] Préparer un cours propre, avec un nom réaliste, des élèves inscrits et quelques notes déjà présentes pour l'onglet Notes.
- [ ] `backend/.env` complet sur la machine de démo (voir le README, section « Mettre à jour une installation existante »).
- [ ] Répéter la démo **deux fois en entier** sur la machine de démo, chronomètre en main.
- [ ] Le jour J : Moodle (Docker) démarré, application lancée, connecté en enseignant, onglet Moodle ouvert, notifications de l'ordinateur coupées, chargeur branché.
- [ ] Plan B : captures d'écran ou courte vidéo de la démo, au cas où le réseau ou Moodle ne répondent pas.
