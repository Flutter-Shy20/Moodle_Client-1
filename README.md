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
| Préparer un devoir en brouillon (texte et fichiers), puis le remettre | Ajouter des activités : devoir, ressource, dossier, lien |
| Voir ses notes et les commentaires de correction | Noter les copies et laisser un commentaire |
| Gérer ses événements personnels dans le calendrier | Voir le carnet de notes du cours (élèves × devoirs) |
| Modifier son nom de profil | Modifier son nom de profil |

Tout est enregistré sur l'ordinateur, puis échangé avec Moodle à la synchronisation (voir [Synchronisation](#synchronisation)).

---

## Prérequis

- **Node.js** 22 ou plus récent, et npm
- Un **serveur Moodle** (testé avec Moodle 5.3) configuré comme expliqué dans [Configuration du serveur Moodle](#configuration-du-serveur-moodle) :
  - Web Services et protocole REST activés ;
  - un service externe nommé `moodle`, avec les fonctions utilisées par l'application ;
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
cp .env.example .env        # puis adapter MOODLE_URL (voir plus bas)
npm run db:generate         # génère les clients Prisma (obligatoire, ils ne sont pas versionnés)
npm run dev                 # API sur http://localhost:5000/api/v1
```

Au démarrage, le serveur applique tout seul les migrations : d'abord `master.db`, puis la base de chaque profil. Tu n'as pas besoin de lancer `prisma migrate` à la main.

### 2. Frontend

Dans un deuxième terminal :

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_URL pointe vers le backend
npm run dev                 # application sur http://localhost:5173
```

### 3. Premier lancement

1. Ouvre http://localhost:5173.
2. Crée un profil avec tes identifiants Moodle (nom d'utilisateur, email et mot de passe Moodle) et choisis un **mot de passe local**.
3. Ensuite, connecte-toi avec l'**email** et le **mot de passe local**. Ce mot de passe local te permet de te connecter même hors ligne.
4. Clique sur **Synchroniser** pour récupérer tes cours, devoirs et notes.

### Lancement en un clic (Ubuntu / Linux)

Le dossier `launcher/` permet de lancer le backend et le frontend avec une icône sur le Bureau, sans terminal :

```bash
bash launcher/install-shortcut.sh
```

Au premier lancement, il crée les `.env`, installe les dépendances et génère Prisma. Le détail (arrêt, journaux, dépannage) est dans [launcher/LISEZMOI.md](launcher/LISEZMOI.md).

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

> Après chaque modification du plugin (nouvelle version dans `version.php`), il faut relancer la mise à jour de Moodle, puis ajouter les éventuelles nouvelles fonctions au service (étape 3).

### 3. Créer le service `moodle`

*Administration du site > Serveur > Services web > Services externes* : créer un service dont le **nom abrégé** est `moodle` (la valeur de `MOODLE_SERVICE`), activé, avec téléchargement et envoi de fichiers autorisés. Y ajouter ces fonctions :

```
core_calendar_create_calendar_events     mod_assign_get_assignments
core_calendar_delete_calendar_events     mod_assign_get_submissions
core_calendar_get_calendar_events        mod_assign_get_submission_status
core_course_get_contents                 mod_assign_save_grade
core_course_get_courses                  mod_assign_save_submission
core_enrol_get_enrolled_users            mod_assign_submit_for_grading
core_enrol_get_users_courses             mod_folder_get_folders_by_courses
core_update_inplace_editable             mod_resource_get_resources_by_courses
core_webservice_get_site_info            mod_url_get_urls_by_courses
enrol_self_enrol_user                    local_offline_sync_create_courses
gradereport_user_get_grade_items         local_offline_sync_create_module
                                         local_offline_sync_update_own_profile
```

Une fonction manquante n'empêche pas la synchronisation, mais l'action concernée échoue avec `Access control exception`, et l'application l'affiche.

## Configuration du backend (`backend/.env`)

| Variable | Rôle | Exemple |
|---|---|---|
| `NODE_ENV` | Environnement | `development` |
| `CLIENT_PORT` | Port de l'API | `5000` |
| `HOST` | `true` pour exposer l'API sur le réseau local | `false` |
| `DATABASE_DIR` | Dossier des bases SQLite | `./data` |
| `JWT_SECRET` | Secret de la connexion locale. **Il faut le changer.** | longue chaîne aléatoire |
| `JWT_EXPIRES_IN` | Durée de validité de la session locale | `1d` |
| `CORS_ORIGIN` | Origines autorisées à appeler l'API, séparées par des virgules | `http://localhost,http://127.0.0.1` |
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
| Nom du profil | Profil |
| Événements personnels (création, modification, suppression) | Cours suivis, participants |
| Cours créés, avec leurs sections | Sections et activités des cours |
| Activités créées : devoir (avec pièces jointes), ressource, dossier, lien | Ressources, dossiers, liens, devoirs |
| Brouillons et remises de devoir (texte et fichiers) | Remises et corrections |
| Notes et commentaires de correction | Carnet de notes (une ligne par élève et par élément noté) |
| | Événements du calendrier |

Les devoirs créés depuis l'application acceptent la remise texte et/ou fichier selon ce qui est demandé, ont le commentaire de correction activé, et demandent à l'étudiant de cliquer sur **Remettre** : un brouillon reste modifiable jusque-là.

### Conflits

Quand un même élément a été modifié dans l'application **et** sur le site Moodle, c'est son auteur qui gagne : la version de l'étudiant pour ses remises de devoir, la version de Moodle pour les contenus de cours.

### Suppressions

Un événement, une activité, une section ou une note supprimés sur Moodle sont aussi supprimés de l'application, fichiers téléchargés compris.

**Exception :** une activité qui contient un travail local pas encore envoyé n'est jamais supprimée. L'utilisateur voit le message : « Le devoir … a été supprimé sur Moodle : votre travail n'a pas pu être envoyé (il reste enregistré dans le client) ».

### Échecs d'envoi

Si un élément ne peut pas être envoyé, la synchronisation se termine quand même, mais l'application affiche **« X modification(s) non envoyée(s) à Moodle »** au lieu du message de succès. Le détail est enregistré dans l'historique des synchronisations (`GET /api/v1/sync/logs`), et l'élément est renvoyé à la synchronisation suivante.

## Commandes utiles

### Backend (`backend/`)

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement, rechargé à chaque modification |
| `npm run typecheck` | Vérifie les types TypeScript |
| `npm run build` | Compile vers `dist/` |
| `npm start` | Lance la version compilée |
| `npm run sync` | Lance une synchronisation en ligne de commande |
| `npm run db:generate` | Régénère les clients Prisma (master et user) |
| `npm run db:migrate:master` / `db:migrate:user` | Crée une nouvelle migration après une modification d'un `schema.prisma` |
| `npm run db:studio` | Ouvre Prisma Studio pour explorer les données |

### Frontend (`frontend/`)

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Vite |
| `npm run build` | Build de production |
| `npm run lint` | Lance ESLint |

## Structure du projet

```
backend/
  src/
    server.ts, app.ts   point d'entrée et application Express
    config/             variables d'env, CORS, client de l'API Moodle
    routes/             routes de l'API (/api/v1/...)
    controllers/        couche HTTP
    services/           logique métier
    sync/               moteur de synchronisation
      engine.ts           orchestration : vérification, envoi, récupération, progression
      push/               envoi vers Moodle (une étape par type de donnée)
      pull/               récupération depuis Moodle, suppressions comprises
    middlewares/        authentification, gestion des erreurs
    validators/         validation des requêtes
    types/              types partagés (Moodle, auth, Express)
    utils/              erreurs, HTML...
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
    services/           appels à l'API et synchro
docs/                   récapitulatif et rapport de travail
```

## Documentation

- `docs/RECAPITULATIF_Migration_Synchro.md` : ce qui a été fait sur la migration TypeScript et la synchronisation, expliqué simplement (problèmes, causes, méthode, solutions)
- `docs/RAPPORT_DanielKiki.md` : le même travail en détail technique (fichiers, commits, tests, défauts connus)
- `backend/docs/SYNC_CORE_dev.md` : fonctionnement du moteur de synchronisation
- `backend/docs/GUIDE_TEST_COURSES.md` et `GUIDE_TEST_MULTIDB.md` : guides de test
- `backend/docs/Guide Plugin Moodle pour un client complet.txt` : configuration côté Moodle

## Dépannage

| Problème | Solution |
|---|---|
| `Cannot find module '.../generated'` | Lance `npm run db:generate` dans `backend/`. |
| `Missing required environment variable` | Vérifie que `backend/.env` existe et qu'il est complet. |
| `Erreur 502` à la création d'un profil | Le mot de passe Moodle est probablement incorrect. |
| Erreur CORS dans le navigateur | Ajoute l'adresse du frontend dans `CORS_ORIGIN`. |
| « modification(s) non envoyée(s) à Moodle » | Lis la raison dans le message ou dans `GET /api/v1/sync/logs`. L'élément repartira à la prochaine synchronisation. |
| `Access control exception` | La fonction concernée n'est pas dans le service `moodle`, ou le plugin `offline_sync` n'est pas à jour. Voir [Configuration du serveur Moodle](#configuration-du-serveur-moodle). |
| Moodle affiche une erreur de « downgrade » du plugin `offline_sync` | Le plugin installé est plus récent que celui de ta branche (cas d'un plugin monté depuis le dépôt). Repasse sur une branche à jour. |
| Le carnet de notes est vide après une mise à jour | Normal une fois : la migration des notes par élève vide la table. Lance une synchronisation. |
| Un cours supprimé sur Moodle reste dans l'application | Limite connue : les cours ne sont pas encore supprimés automatiquement, pour ne pas effacer de travail local. |
