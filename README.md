# Moodle Client

Client **hors ligne d'abord** pour Moodle. Les cours, les devoirs et les notes restent accessibles sans connexion. Le travail fait hors ligne est envoyé au serveur Moodle à la synchronisation suivante, et les nouveautés de Moodle sont récupérées en même temps.

- **Frontend** : React 19, Vite, Tailwind 4
- **Backend** : Express 5, TypeScript (mode strict), Prisma 7 avec SQLite. Il y a une base `master.db` pour les profils, puis une base par utilisateur.
- **Côté Moodle** : les Web Services REST, et un petit plugin local fourni dans ce dépôt (`offline_sync`).
- **Objectif final** : une application de bureau avec Electron.

```
Navigateur (React)  ──►  Backend local (Express, :5000)  ──►  Serveur Moodle (Web Services + plugin offline_sync)
                              │
                              └── SQLite : master.db + une base par profil
```

## Fonctionnalités

| Pour l'étudiant | Pour l'enseignant |
|---|---|
| Consulter ses cours, ressources, dossiers et liens hors ligne | Créer un cours et ses sections hors ligne (il en devient enseignant sur Moodle) |
| Préparer un devoir en brouillon (texte et fichiers, vidéos comprises), puis le remettre | Ajouter des activités : devoir, ressource, dossier, lien, vidéos comprises |
| Voir ses notes et les commentaires de correction | Corriger les copies en série (suivante à évaluer, commentaires réutilisables, raccourcis clavier) |
| Cocher les activités terminées et suivre sa progression dans chaque cours | Voir le carnet de notes du cours (élèves × devoirs) |
| Recevoir des rappels la veille et 2 h avant une échéance | Voir les participants du cours, emails compris |
| Ajouter ses échéances à son calendrier (fichier .ics) | |
| Voir les participants du cours (noms et photos) | |
| Gérer ses événements personnels dans le calendrier | Gérer ses événements personnels dans le calendrier |

Pour tout le monde :
- **reprendre là où on s'était arrêté** : PDF et vidéos s'ouvrent dans l'application à la dernière page ou seconde, et le tableau de bord liste les derniers fichiers ouverts ;
- **notes personnelles** sur chaque ressource, gardées sur l'ordinateur et jamais envoyées à Moodle ;
- **recherche globale** (Ctrl+K) dans les cours, devoirs, fichiers, notes et pages ;
- **synchronisation automatique** : les modifications partent toutes seules vers Moodle, les nouveautés arrivent à la connexion et toutes les 15 min (désactivable avec `AUTO_SYNC=false`) ;
- **journal d'activité** : connexions (et mots de passe incorrects), remises, corrections, synchros et autres actions du profil, avec l'appareil, filtrables et exportables en CSV. Le journal reste sur l'ordinateur et est gardé 180 jours ;
- **réflexes d'application moderne** : raccourcis clavier (touche « ? » pour la liste, écrits dans les infobulles), enregistrement automatique sans bouton, « Annuler » pendant quelques secondes au lieu de « Êtes-vous sûr ? », squelettes pendant le chargement, retour à la bonne position et proposition de reprendre la dernière page ;
- **forums hors ligne** : lire les discussions des cours sans réseau, répondre ou ouvrir une discussion ; les messages partent à la synchronisation suivante et peuvent être annulés tant qu'ils ne sont pas envoyés ;
- **page Synchronisation** : ce qui attend d'être envoyé, historique, réessayer après un échec ;
- **stockage hors ligne** : place prise par cours, et libération des fichiers téléchargés ;
- **profil** : nom, photo, mot de passe local, et mot de passe local oublié (réinitialisé avec les identifiants Moodle) ;
- interface en **français ou en anglais**, ou dans la langue du système ;
- thème **clair, sombre** ou celui du système ;
- choix de la langue et du thème dans la barre du haut et dans la page **Paramètres** ;
- **lancement en un clic** sous Ubuntu / Linux (voir [Lancement en un clic](#lancement-en-un-clic-ubuntu--linux)) ;
- rôle (étudiant, enseignant ou administrateur) déduit de Moodle et recalculé à chaque synchronisation (voir [Rôles](#rôles)).

Tout est enregistré sur l'ordinateur, puis échangé avec Moodle à la synchronisation (voir [Synchronisation](#synchronisation)).

---

## Prérequis

- **Node.js** 22.12 ou plus récent, et npm
- Un **serveur Moodle** (testé avec Moodle 5.3) configuré comme expliqué dans [Configuration du serveur Moodle](#configuration-du-serveur-moodle) :
  - Web Services et protocole REST activés ;
  - un service externe nommé `moodle`, avec les fonctions utilisées par l'application, **dont `core_course_get_user_administration_options`** (sert à détecter le rôle enseignant, voir [Rôles](#rôles)) ;
  - le plugin local **`offline_sync`**, fourni dans `backend/docs/offline_sync`.

## Installation

```bash
git clone https://github.com/Flutter-Shy20/Moodle_Client-1.git
cd Moodle_Client-1
```

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # puis remplir JWT_SECRET et adapter MOODLE_URL (voir plus bas)
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # à coller dans JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # clé AES : ENCRYPTION_KEYS=v1:<résultat>, ACTIVE_KEY_ID=v1
npm run db:generate         # génère les clients Prisma (obligatoire, ils ne sont pas versionnés)
npm run dev                 # API sur http://localhost:5000/api/v1
```

Le serveur **refuse de démarrer** si `JWT_SECRET` est vide, fait moins de 32 caractères ou reprend l'ancienne valeur d'exemple, ou si `ENCRYPTION_KEYS` / `ACTIVE_KEY_ID` sont absents ou invalides. Chaque installation doit avoir son propre secret et ses propres clés.

Au démarrage, le serveur prépare tout seul les bases : d'abord `master.db`, puis la base de chaque profil. Il les **chiffre** (AES-256, clés tirées de `ENCRYPTION_KEYS`) si elles sont encore en clair, puis applique les migrations. Tu n'as pas besoin de lancer `prisma migrate` à la main. Détails : `backend/docs/BASE_DE_DONNEES.md`.

### 2. Frontend

Dans un deuxième terminal :

```bash
cd frontend
npm install
cp .env.example .env        # adresses de l'application et de l'API
npm run dev                 # application sur http://localhost:5173
```

### 3. Premier lancement

1. Ouvre http://localhost:5173.
2. Crée un profil avec tes identifiants Moodle (nom d'utilisateur, email et mot de passe Moodle) et choisis un **mot de passe local**.
3. Ensuite, choisis ton profil dans la liste et entre ton **mot de passe local**. Il te permet de te connecter même hors ligne. Après 5 mots de passe faux, le profil est bloqué 15 minutes.
4. Clique sur **Synchroniser** pour récupérer tes cours, devoirs et notes.

### Lancement en un clic (Ubuntu / Linux)

Le dossier `launcher/` permet de lancer le backend et le frontend avec une icône sur le Bureau, sans terminal :

```bash
bash launcher/install-shortcut.sh
```

Au premier lancement, il crée les `.env` (avec un `JWT_SECRET` et une clé `ENCRYPTION_KEYS` neufs), installe les dépendances et génère Prisma. Il faut ensuite indiquer l'adresse de Moodle avec `node launcher/adresse.mjs`, adapter `MOODLE_SERVICE` dans `backend/.env` si besoin, puis relancer. Le détail (arrêt, journaux, dépannage) est dans [launcher/LISEZMOI.md](launcher/LISEZMOI.md).

### Plusieurs ordinateurs, ou changer d'adresse

`node launcher/adresse.mjs` change l'adresse de Moodle et celle de l'application sans toucher au code. Pour un ordinateur enseignant et des ordinateurs étudiants sur le même réseau, suis [docs/RESEAU_LOCAL.md](docs/RESEAU_LOCAL.md).

### Mettre à jour une installation existante

Avec le lanceur, après un `git pull` : arrête l'application puis relance-la. Le lanceur relance `npm install` et `npm run db:generate` si c'est nécessaire, et le backend applique les migrations à son démarrage. Sans le lanceur, lance ces deux commandes dans `backend/` (et `npm install` dans `frontend/`) avant de redémarrer.

Après un `git pull`, si le backend refuse de démarrer ou si le navigateur affiche une erreur CORS, c'est que ton `backend/.env` date d'avant la sécurisation du backend. Dans `backend/` :

```bash
npm install                 # nouvelles dépendances (argon2, express-rate-limit)
```

Puis vérifie ces quatre lignes dans `backend/.env`. Chacune ne doit apparaître **qu'une seule fois** :

| Ligne | Ce qu'il faut |
|---|---|
| `JWT_SECRET=` | une valeur neuve (commande `node -e ...` de l'installation) si c'est encore l'ancienne valeur d'exemple `change_this...` |
| `ENCRYPTION_KEYS=` | `v1:<clé>`, avec une clé générée par la commande de l'installation |
| `ACTIVE_KEY_ID=` | `v1` |
| `CORS_ORIGIN=` | `http://localhost:5173,http://127.0.0.1:5173` |

Au démarrage suivant, le backend affiche `Password hashes sealed: N` : les profils existants sont chiffrés avec la nouvelle clé, et les mots de passe locaux ne changent pas. Changer `JWT_SECRET` ferme seulement les sessions ouvertes : il suffit de se reconnecter. En revanche, **ne change plus jamais `ENCRYPTION_KEYS`** et ne la perds pas : elle chiffre aussi les bases SQLite et les fichiers téléchargés. **Sauvegarde `backend/.env`** à part (coffre, gestionnaire de mots de passe) : sans cette clé, toutes les données locales sont perdues.

Au premier démarrage avec le chiffrement, chaque base encore en clair est chiffrée sur place. Une copie de la version en clair est d'abord gardée à côté (`master.db.avant-chiffrement`, `<profil>.db.avant-chiffrement`) : supprime-la une fois l'application vérifiée, car elle n'est pas chiffrée.

## Configuration du serveur Moodle

À faire une fois par serveur Moodle, avec un compte administrateur.

### 1. Activer les Web Services

Dans *Administration du site* :
1. *Fonctions avancées* : activer **Services web**.
2. *Serveur > Services web > Gérer les protocoles* : activer **REST**.
3. *Utilisateurs > Permissions > Définir les rôles* : donner au rôle **Utilisateur authentifié** les droits `moodle/webservice:createtoken` et `webservice/rest:use`.

### 2. Installer le plugin `offline_sync`

Le plugin ajoute trois fonctions que Moodle ne fournit pas aux utilisateurs ordinaires. Il n'accorde aucun droit supplémentaire : chaque fonction vérifie les mêmes droits que le site Moodle.

| Fonction | Rôle | Droit vérifié |
|---|---|---|
| `local_offline_sync_create_module` | Créer une activité (devoir, ressource, dossier, lien) dans un cours | `moodle/course:manageactivities` |
| `local_offline_sync_create_courses` | Créer un cours **et y inscrire son créateur comme enseignant**, comme le fait le site | `moodle/course:create` |
| `local_offline_sync_update_own_profile` | Modifier **son propre** prénom et nom | `moodle/user:editownprofile` |

Deux façons de l'installer :
- **Par l'interface** : *Administration du site > Plugins > Installer des plugins*, puis envoyer `backend/docs/offline_sync.zip`.
- **Par copie** : copier le dossier `backend/docs/offline_sync` dans `<moodle>/local/offline_sync` (ou `<moodle>/public/local/offline_sync` si ton Moodle a un dossier `public/`, comme Moodle 5.3), puis lancer la mise à jour : `php admin/cli/upgrade.php --non-interactive`.

> Après chaque modification du plugin (nouvelle version dans `version.php`), relancer la mise à jour de Moodle : le service `moodle` est complété tout seul (étape 3).

### 3. Le service `moodle` (créé par le plugin)

**Le plugin crée et complète lui-même le service**, à son installation et à chaque mise à jour : service `moodle` (la valeur de `MOODLE_SERVICE`), activé, envoi et téléchargement de fichiers autorisés, avec toutes les fonctions appelées par le backend (forums compris). Un service `moodle` créé à la main avant est réutilisé et complété, jamais vidé. Rien à faire à la main : **n'importe quel PC qui joue le serveur Moodle est prêt dès que le plugin est installé.**

Pour réparer le service à tout moment (fonction retirée par erreur, plugin installé sans mise à jour…), depuis le dossier de Moodle :

```bash
php local/offline_sync/cli/setup_service.php          # Moodle classique
php public/local/offline_sync/cli/setup_service.php   # Moodle avec dossier public/ (5.x)
```

Le script affiche les fonctions ajoutées et purge les caches. La liste des fonctions est dans `backend/docs/offline_sync/locallib.php` (`local_offline_sync_required_functions`). **Quand le backend appelle une nouvelle fonction Moodle**, l'ajouter à cette liste, augmenter `version.php`, ajouter une étape dans `db/upgrade.php`, puis régénérer `offline_sync.zip`.

<details>
<summary>Configuration à la main (sans le script)</summary>

*Administration du site > Serveur > Services web > Services externes* : créer un service dont le **nom abrégé** est `moodle`, activé, avec téléchargement et envoi de fichiers autorisés. Y ajouter ces fonctions :

```
core_calendar_create_calendar_events          local_offline_sync_create_courses
core_calendar_delete_calendar_events          local_offline_sync_create_module
core_calendar_get_calendar_events             local_offline_sync_update_own_profile
core_completion_get_activities_completion_status
core_completion_update_activity_completion_status_manually
core_course_get_contents                      mod_assign_get_assignments
core_course_get_courses                       mod_assign_get_submission_status
core_course_get_user_administration_options   mod_assign_get_submissions
core_enrol_get_enrolled_users                 mod_assign_save_grade
core_enrol_get_users_courses                  mod_assign_save_submission
core_update_inplace_editable                  mod_assign_submit_for_grading
core_webservice_get_site_info                 mod_folder_get_folders_by_courses
enrol_self_enrol_user                         mod_resource_get_resources_by_courses
gradereport_user_get_grade_items              mod_url_get_urls_by_courses
mod_forum_get_forums_by_courses               mod_forum_get_forum_discussions
mod_forum_get_discussion_posts                mod_forum_add_discussion
mod_forum_add_discussion_post
```

</details>

Pour les forums : le forum « Annonces » créé avec chaque cours n'accepte que les messages des enseignants. Pour que les étudiants écrivent, ajoute au cours un forum de type « Forum standard » ou « Questions-réponses ».

Pour la progression des cours (cases « Terminé »), l'achèvement doit être activé sur le site (*Fonctions avancées > Activer le suivi d'achèvement*) et dans chaque cours. Sinon, les cases restent sur l'ordinateur de l'étudiant.

Une fonction manquante n'empêche pas la synchronisation, mais l'action concernée échoue avec `Access control exception`, et l'application l'affiche.

## Configuration du backend (`backend/.env`)

| Variable | Rôle | Exemple |
|---|---|---|
| `NODE_ENV` | Environnement | `development` |
| `CLIENT_PORT` | Port de l'API | `5000` |
| `HOST` | `true` pour exposer l'API sur le réseau local | `false` |
| `DATABASE_DIR` | Dossier des bases SQLite | `./data` |
| `JWT_SECRET` | **Obligatoire.** Secret de la connexion locale, au moins 32 caractères aléatoires. Sinon le serveur ne démarre pas | sortie de la commande `node -e ...` ci-dessus |
| `ENCRYPTION_KEYS` | **Obligatoire.** Trousseau de clés AES-256 (token Moodle, mots de passe locaux, bases SQLite, fichiers téléchargés), au format `<id>:<clé base64 de 32 octets>`, séparées par des virgules | `v1:<base64>` |
| `ACTIVE_KEY_ID` | **Obligatoire.** Identifiant de la clé utilisée pour chiffrer ; les autres clés ne servent qu'à déchiffrer (rotation) | `v1` |
| `TOKEN_ENCRYPTION_KEY` | Obsolète. Ne sert qu'à relire les anciens tokens `enc:v1:` ; ne plus la définir sur une nouvelle installation | (vide) |
| `JWT_EXPIRES_IN` | Durée de validité de la session locale | `1d` |
| `CORS_ORIGIN` | Adresses **exactes** du frontend autorisées à appeler l'API (schéma, hôte **et port**), séparées par des virgules. `*` est refusé en production | `http://localhost:5173,http://127.0.0.1:5173` |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | Limite d'essais au login : nombre de mots de passe faux avant blocage, et durée du blocage | `5` / `15` |
| `MOODLE_URL` | Adresse du serveur Moodle, sans `/` à la fin | `http://localhost:8080` |
| `MOODLE_SERVICE` | Nom abrégé du service Web Services dans Moodle | `moodle` |

## Synchronisation

### Comment ça marche

Chaque élément enregistré localement porte un état : **synchronisé** (identique sur Moodle) ou **à envoyer** (créé ou modifié hors ligne). Une synchronisation suit toujours le même ordre :

1. **Vérification** : Moodle répond-il, et le jeton de l'utilisateur est-il valide ?
2. **Envoi** : tout ce qui est « à envoyer » part vers Moodle. Un élément ne repasse à « synchronisé » qu'une fois confirmé par Moodle.
3. **Récupération** : ce qui a changé sur Moodle depuis la dernière synchronisation est récupéré.

La progression s'affiche en continu (vérification jusqu'à 20 %, envoi jusqu'à 30 %, récupération jusqu'à 100 %). Si la connexion coupe, ce qui n'est pas parti reste « à envoyer » et repart à la synchronisation suivante.

### Ce qui est échangé

| Envoyé vers Moodle | Récupéré depuis Moodle |
|---|---|
| Nom du profil | Profil (le nom local n'est remplacé que s'il a changé sur Moodle) |
| Événements personnels (création, modification, suppression) | Cours suivis, participants et leur rôle (emails gardés seulement chez un enseignant) |
| Cours créés, avec leurs sections | Sections et activités des cours |
| Activités créées : devoir (avec pièces jointes), ressource, dossier, lien | Ressources, dossiers, liens, devoirs |
| Brouillons et remises de devoir (texte et fichiers) | Remises et corrections |
| Notes et commentaires de correction | Carnet de notes (une ligne par élève et par élément noté) |
| Cases « Terminé » (achèvement manuel) | Achèvement des activités (étudiants) |
| | Événements du calendrier |

Ne sont **jamais** envoyés à Moodle : les notes personnelles, la photo de profil et les cases « Terminé » d'un cours où Moodle ne suit pas l'achèvement.

Les devoirs créés depuis l'application acceptent la remise texte et/ou fichier selon ce qui est demandé, ont le commentaire de correction activé, et demandent à l'étudiant de cliquer sur **Remettre** : un brouillon reste modifiable jusque-là.

### Conflits

Quand un même élément a été modifié dans l'application **et** sur le site Moodle, c'est son auteur qui gagne : la version de l'étudiant pour ses remises de devoir, la version de Moodle pour les contenus de cours.

### Suppressions

Un événement, une activité, une section ou une note supprimés sur Moodle sont aussi supprimés de l'application, fichiers téléchargés compris.

**Exception :** une activité qui contient un travail local pas encore envoyé n'est jamais supprimée. L'utilisateur voit le message : « Le devoir … a été supprimé sur Moodle : votre travail n'a pas pu être envoyé (il reste enregistré dans le client) ».

### Échecs d'envoi

Si un élément ne peut pas être envoyé, la synchronisation se termine quand même, mais l'application affiche **« X modification(s) non envoyée(s) à Moodle »** au lieu du message de succès. L'élément est renvoyé à la synchronisation suivante.

La page **Synchronisation** (clic sur le badge de synchro, ou `/app/sync`) montre ce qui attend d'être envoyé, l'historique des synchros avec la cause des échecs expliquée en clair, et un bouton « Réessayer ». Côté API : `GET /api/v1/sync/pending` et `GET /api/v1/sync/logs`.

## API et routes

Toutes les routes sont déclarées à un seul endroit : `backend/src/routes/index.ts` (tableau `ROUTE_MODULES`), sous le préfixe `/api/v1`. Chaque module y est marqué `public` ou `protected`. L'authentification (JWT local) est appliquée par ce registre : les fichiers `*.routes.ts` ne l'appellent pas eux-mêmes.

Pour ajouter une route :

1. l'écrire dans `backend/src/routes/xxx.routes.ts`, sans `authenticate` ;
2. déclarer le module dans `ROUTE_MODULES` s'il est nouveau ;
3. ajouter son chemin dans `frontend/src/config/endpoints.js` (`ENDPOINTS`), seule carte des chemins côté frontend.

En développement, **`GET /api/v1/routes`** liste toutes les routes montées, avec leur méthode et si elles sont publiques ou protégées.

## Rôles

Le rôle local (`STUDENT`, `TEACHER` ou `ADMIN`) est déduit de Moodle par `resolveMoodleRole` (`backend/src/services/moodleRole.service.ts`) :

1. administrateur du site Moodle → `ADMIN` ;
2. droits d'édition ou de notation sur au moins un cours (`core_course_get_user_administration_options`) → `TEACHER` ;
3. sinon, repli sur les rôles du cours (`editingteacher`, `teacher`, `manager`...) → `TEACHER` ;
4. sinon → `STUDENT`.

Le rôle est recalculé à la création du profil, à chaque connexion quand Moodle répond, au renouvellement du token Moodle et à chaque synchronisation. Si Moodle est injoignable, le rôle connu est conservé. Côté interface, un admin a les mêmes droits qu'un enseignant.

Si `core_course_get_user_administration_options` n'est pas dans le service web, seul le repli par nom de rôle est utilisé, ce qui est moins fiable.

## Sécurité des données locales

- **Trousseau de clés** (`backend/src/config/keys.ts`) : les clés AES-256 viennent de `ENCRYPTION_KEYS`, et `ACTIVE_KEY_ID` désigne celle qui chiffre. Une sous-clé est dérivée (HKDF) pour chaque usage (token Moodle, mots de passe, chaque base SQLite, les fichiers de chaque profil). Pour une **rotation** : ajouter une nouvelle clé, changer `ACTIVE_KEY_ID`, redémarrer ; les bases et les fichiers sont rechiffrés au démarrage, les tokens et mots de passe à la prochaine connexion. Garder l'ancienne clé tant que des données ou des sauvegardes chiffrées avec elle existent. **Perdre les clés, c'est perdre toutes les données locales** (bases, copies, fichiers téléchargés). Détails : `backend/docs/BASE_DE_DONNEES.md`.
- **Token Moodle** chiffré en base en AES-256-GCM (`enc:v2:<id clé>:...`, `backend/src/utils/secretBox.ts`). Les anciens formats (en clair ou `enc:v1:`) restent lisibles et sont rechiffrés au prochain login.
- **Mot de passe local** : haché avec **argon2id** (sel aléatoire inclus), puis ce hash est chiffré en AES-256-GCM, lié à l'email du profil (`backend/src/utils/password.ts`). Le mot de passe lui-même n'est jamais chiffré ni stocké. Les anciens hash bcrypt sont scellés au démarrage puis remplacés par argon2id à la connexion suivante. Le mot de passe se change depuis la page Profil (`PATCH /api/v1/auth/me/password`).
- **Session locale (JWT)** : `JWT_SECRET` obligatoire. Chaque JWT porte la version du profil (`tokenVersion`) : `POST /api/v1/auth/logout` et le changement de mot de passe invalident toutes les sessions ouvertes.
- **Limite d'essais au login** : blocage du profil après `LOGIN_MAX_ATTEMPTS` erreurs pendant `LOGIN_LOCK_MINUTES` minutes (aussi par adresse IP). La liste publique des profils ne montre ni email ni rôle.
- **Bases et fichiers chiffrés** : `master.db` et la base de chaque profil (son propre fichier, dont le nom contient un hash de l'email) sont chiffrées par libSQL ; les copies, sujets et images téléchargés sont chiffrés en AES-256-GCM (`backend/src/utils/mediaCrypto.ts`). Prisma Studio et `sqlite3` ne peuvent plus ouvrir les bases directement.

## Commandes utiles

### Backend (`backend/`)

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement, rechargé à chaque modification |
| `npm run typecheck` | Vérifie les types TypeScript |
| `npm test` | Lance les tests (voir `docs/TESTS.md`) |
| `npm run build` | Compile vers `dist/` |
| `npm start` | Lance la version compilée |
| `npm run sync` | Lance une synchronisation en ligne de commande |
| `npm run db:generate` | Régénère les clients Prisma (master et user) |
| `npm run db:migrate:master` / `db:migrate:user` | Crée une nouvelle migration après une modification d'un `schema.prisma` |
| `npm run db:studio` | Prisma Studio : ne peut **pas** ouvrir les bases réelles, qui sont chiffrées |
| `npm run db:backup` | Sauvegarde chiffrée des bases et médias dans `./backups/<date>/` (serveur lancé ou non) |

### Frontend (`frontend/`)

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Vite, sur cet ordinateur seulement |
| `npm run reseau` | Version compilée, ouverte au réseau si `CLIENT_ADDRESS` le demande (voir [docs/RESEAU_LOCAL.md](docs/RESEAU_LOCAL.md)) |
| `npm run build` | Build de production |
| `npm run lint` | Lance ESLint |
| `npm test` | Lance les tests (voir `docs/TESTS.md`) |

## Structure du projet

```
backend/
  src/
    server.ts, app.ts   point d'entrée et application Express
    config/             variables d'env, CORS, trousseau de clés (keys.ts), client de l'API Moodle
    routes/             routes de l'API ; index.ts = registre central (/api/v1/...)
    controllers/        couche HTTP
    services/           logique métier
    sync/               moteur de synchronisation
      engine.ts           orchestration : vérification, envoi, récupération, progression
      push/               envoi vers Moodle (une étape par type de donnée)
      pull/               récupération depuis Moodle, suppressions comprises
    middlewares/        authentification, rôles, limite d'essais, gestion des erreurs
    validators/         validation des requêtes
    types/              types partagés (Moodle, auth, Express)
    utils/              chiffrement (password.ts, secretBox.ts), JWT, erreurs, HTML...
    scripts/            synchro CLI et migrations
  prisma/
    master/             schéma et migrations de master.db (profils)
    user/               schéma et migrations des bases par utilisateur
  docs/
    offline_sync/       plugin Moodle (sources)
    offline_sync.zip    plugin Moodle prêt à installer
frontend/
  src/
    pages/              écrans (auth, app/cours, devoirs...)
    components/         composants UI
    config/endpoints.js carte centrale des chemins de l'API
    services/           appels à l'API et synchro
    context/            session, thème et langue
    i18n/locales/       traductions (fr.json, en.json)
launcher/               lancement en un clic sous Linux (scripts et LISEZMOI.md)
docs/                   récapitulatif et rapport de travail
```

## Documentation

- `docs/FONCTIONNALITES.md` : vue d'ensemble de tout ce que le groupe a fait depuis la version de départ (par domaine, par membre, perspectives), puis les fonctionnalités ajoutées depuis la refonte de l'interface (photo de profil, recherche Ctrl+K, rappels, export .ics, stockage, page Synchronisation, notes personnelles, vidéos, participants, progression des cours, lanceur, reprise de lecture, correction en série, synchronisation automatique, journal d'activité, forums hors ligne, thèmes affinés), avec routes, fichiers, migrations et tests
- `docs/SCENARIO_TEST.md` : scénario de démonstration sur plusieurs appareils (un PC serveur Moodle, l'enseignant sur téléphone, deux PC étudiants), avec la grille de résultats
- `docs/RECAPITULATIF_Migration_Synchro.md` : ce qui a été fait sur la migration TypeScript et la synchronisation, expliqué simplement (problèmes, causes, méthode, solutions)
- `docs/RAPPORT_DanielKiki.md` : le même travail en détail technique (fichiers, commits, tests, défauts connus)
- `backend/docs/SYNC_CORE_dev.md` : fonctionnement du moteur de synchronisation
- `backend/docs/GUIDE_TEST_COURSES.md` et `GUIDE_TEST_MULTIDB.md` : guides de test
- `backend/docs/Guide Plugin Moodle pour un client complet.txt` : configuration côté Moodle
- `CHANGEMENTS_BACKEND_TS.md` : détail des changements de sécurité du backend (routes centralisées, rôles, chiffrement)
- `backend/docs/BASE_DE_DONNEES.md` : bases et médias chiffrés, migrations, suppression de profil, sauvegarde, conventions de dates
- `launcher/LISEZMOI.md` : lanceur en un clic sous Linux

## Dépannage

| Problème | Solution |
|---|---|
| `Cannot find module '.../generated'` | Lance `npm run db:generate` dans `backend/`. |
| `Missing required environment variable` | Vérifie que `backend/.env` existe et qu'il est complet. |
| `503` « base locale de ce profil indisponible » | La base du profil n'a pas pu être préparée au démarrage : lire l'erreur `[MIGRATION]` dans les journaux du serveur (clé retirée de `ENCRYPTION_KEYS`, migration en échec). |
| `file is not a database` / `cannot be decrypted with any key` | La clé qui a chiffré la base n'est plus dans `ENCRYPTION_KEYS`. Remettre l'ancienne clé, redémarrer (rechiffrement), puis seulement la retirer. |
| `database is in use by another process` au démarrage | Un autre serveur tourne encore sur le même dossier `data/` : l'arrêter, puis relancer. |
| `Erreur 502` à la création d'un profil | Le mot de passe Moodle est probablement incorrect. |
| Erreur CORS dans le navigateur | Mets l'adresse exacte du frontend, port compris, dans `CORS_ORIGIN` : `http://localhost:5173,http://127.0.0.1:5173`. `http://localhost` seul ne suffit plus. |
| `JWT_SECRET is missing, too short...` | Génère un secret avec la commande `node -e ...` de l'installation et colle-le dans `JWT_SECRET`. |
| `ENCRYPTION_KEYS is empty` ou `ACTIVE_KEY_ID ... does not match` | Génère une clé (commande dans `.env.example`), mets `ENCRYPTION_KEYS=v1:<clé>` et `ACTIVE_KEY_ID=v1`, une seule fois chacune. Voir [Mettre à jour une installation existante](#mettre-à-jour-une-installation-existante). |
| `Session expired. Please log in again.` | Normal après une déconnexion, un changement de mot de passe local ou de `JWT_SECRET` : reconnecte-toi. |
| Le mot de passe local est refusé alors qu'il est bon | La clé `ENCRYPTION_KEYS` a changé depuis le chiffrement du profil. Remets l'ancienne clé, ou supprime et recrée le profil. |
| Le lanceur ne démarre pas | Lis `launcher/logs/*.log` ; voir [launcher/LISEZMOI.md](launcher/LISEZMOI.md). |
| « Trop de tentatives » au login | Limite d'essais atteinte : attends `LOGIN_LOCK_MINUTES` minutes (15 par défaut). |
| Un enseignant ou un admin apparaît comme étudiant | Ajoute `core_course_get_user_administration_options` au service web Moodle, puis reconnecte-toi ou lance une synchro. |
| `Moodle token expired` ou token illisible | Renouvelle le token (`POST /api/v1/auth/server-token/refresh`). Arrive aussi si la clé qui l'a chiffré a été retirée de `ENCRYPTION_KEYS`. |
| « modification(s) non envoyée(s) à Moodle » | Lis la raison dans le message ou dans `GET /api/v1/sync/logs`. L'élément repartira à la prochaine synchronisation. |
| `Access control exception` | La fonction concernée n'est pas dans le service `moodle`, ou le plugin `offline_sync` n'est pas à jour. Voir [Configuration du serveur Moodle](#configuration-du-serveur-moodle). |
| Moodle affiche une erreur de « downgrade » du plugin `offline_sync` | Le plugin installé est plus récent que celui de ta branche (cas d'un plugin monté depuis le dépôt). Repasse sur une branche à jour. |
| Le carnet de notes est vide après une mise à jour | Normal une fois : la migration des notes par élève vide la table. Lance une synchronisation. |
| `Cannot read properties of undefined (reading 'findMany')` ou `Unknown field ... for select statement` | Le backend tourne avec un client Prisma plus ancien que le schéma (après un `git pull`). Arrête l'application (`launcher/stop-moodle-client.sh`) et relance-la. Sans le lanceur : `npm run db:generate` dans `backend/`, puis redémarre le backend. |
| La synchro ne prend pas les changements après un `git pull`, ou deux backends tournent | Un ancien backend tourne encore. Arrête l'application, vérifie avec `ss -ltnp \| grep 5000` que plus rien n'écoute, puis relance. |
| « Type de fichier non autorisé » à l'envoi d'un fichier | Le type n'est pas dans la liste acceptée (documents, images, audio, vidéos MP4, WebM, MOV, MKV, AVI…), voir `backend/src/middlewares/upload.ts`. Limite : 500 Mo par fichier. |
| Les cases « Terminé » ne remontent pas dans Moodle | Ajoute `core_completion_get_activities_completion_status` et `core_completion_update_activity_completion_status_manually` au service `moodle`, et active l'achèvement sur le site et dans le cours. Sinon, les cases restent sur l'ordinateur. |
| L'onglet « Forums » reste vide après la synchro | Le service `moodle` n'a pas les fonctions de forum : installe la dernière version du plugin (mise à jour de Moodle) ou lance `php local/offline_sync/cli/setup_service.php` sur le serveur Moodle, puis resynchronise. |
| L'onglet Participants est vide pour un étudiant | La liste n'a pas encore été synchronisée, ou Moodle ne la montre pas aux étudiants pour ce cours (droit `moodle/course:viewparticipants`). |
| L'écran « Qui se connecte ? » affiche un ancien nom ou pas de photo | Connecte-toi une fois avec ce profil : le nom et la photo y sont recopiés à chaque connexion. |
| Un cours supprimé sur Moodle reste dans l'application | Limite connue : les cours ne sont pas encore supprimés automatiquement, pour ne pas effacer de travail local. |
