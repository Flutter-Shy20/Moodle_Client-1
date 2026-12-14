# Moodle Client

Client **hors ligne d'abord** pour Moodle. Les cours, les devoirs et les notes restent accessibles sans connexion. L'application se synchronise avec le serveur Moodle quand le réseau revient.

- **Frontend** : React 19, Vite, Tailwind 4
- **Backend** : Express 5, TypeScript (mode strict), Prisma 7 avec SQLite. Il y a une base `master.db` pour les profils, puis une base par utilisateur.
- **Objectif final** : une application de bureau avec Electron.

```
Navigateur (React)  ──►  Backend local (Express, :5000)  ──►  Serveur Moodle (Web Services)
                              │
                              └── SQLite : master.db + une base par profil
```

---

## Prérequis

- **Node.js** 22 ou plus récent, et npm
- Un **serveur Moodle** avec les Web Services activés :
  - un service externe nommé `moodle`, avec les fonctions utilisées par l'application, **dont `core_course_get_user_administration_options`** (sert à détecter le rôle enseignant, voir « Rôles ») ;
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
npm run db:generate         # génère les clients Prisma (obligatoire, ils ne sont pas versionnés)
npm run dev                 # API sur http://localhost:5000/api/v1
```

Le serveur **refuse de démarrer** si `JWT_SECRET` est vide, fait moins de 32 caractères ou reprend l'ancienne valeur d'exemple. Chaque installation doit avoir son propre secret.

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

## Configuration du backend (`backend/.env`)

| Variable | Rôle | Exemple |
|---|---|---|
| `NODE_ENV` | Environnement | `development` |
| `CLIENT_PORT` | Port de l'API | `5000` |
| `HOST` | `true` pour exposer l'API sur le réseau local | `false` |
| `DATABASE_DIR` | Dossier des bases SQLite | `./data` |
| `JWT_SECRET` | **Obligatoire.** Secret de la connexion locale, au moins 32 caractères aléatoires. Sinon le serveur ne démarre pas | sortie de la commande `node -e ...` ci-dessus |
| `TOKEN_ENCRYPTION_KEY` | Optionnelle. Clé de chiffrement AES-256-GCM des tokens Moodle stockés en local. Si elle est absente, elle est dérivée de `JWT_SECRET` (changer `JWT_SECRET` oblige alors à renouveler le token Moodle) | 64 caractères hex aléatoires |
| `JWT_EXPIRES_IN` | Durée de validité de la session locale | `1d` |
| `CORS_ORIGIN` | Origines autorisées à appeler l'API, séparées par des virgules | `http://localhost,http://127.0.0.1` |
| `MOODLE_URL` | Adresse du serveur Moodle, sans `/` à la fin | `http://localhost:8080` |
| `MOODLE_SERVICE` | Nom du service Web Services dans Moodle | `moodle` |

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

- Le token Moodle est chiffré en base (AES-256-GCM). Les anciens tokens en clair sont rechiffrés au prochain login.
- Chaque profil a son propre fichier SQLite (le nom contient un hash de l'email).
- Le mot de passe local est haché (bcrypt). Il se change depuis la page Profil (`PATCH /api/v1/auth/me/password`).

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
    routes/             routes de l'API ; index.ts = registre central (/api/v1/...)
    controllers/        couche HTTP
    services/           logique métier
    sync/               moteur de synchronisation (pull/ et push/)
    middlewares/        authentification, gestion des erreurs
    validators/         validation des requêtes
    types/              types partagés (Moodle, auth, Express)
    utils/              erreurs, HTML...
    scripts/            synchro CLI et migrations
  prisma/
    master/             schéma et migrations de master.db (profils)
    user/               schéma et migrations des bases par utilisateur
  docs/                 guides et plugin Moodle offline_sync
frontend/
  src/
    pages/              écrans (auth, app/cours, devoirs...)
    components/         composants UI
    config/endpoints.js carte centrale des chemins de l'API
    services/           appels à l'API et synchro
docs/                   rapports de travail
```

## Documentation

- `backend/docs/SYNC_CORE_dev.md` : fonctionnement du moteur de synchronisation
- `backend/docs/GUIDE_TEST_COURSES.md` et `GUIDE_TEST_MULTIDB.md` : guides de test
- `backend/docs/Guide Plugin Moodle pour un client complet.txt` : configuration côté Moodle
- `CHANGEMENTS_BACKEND_TS.md` : détail des changements (routes centralisées, rôles, sécurité)
- `docs/RAPPORT_DanielKiki.md` : migration TypeScript, correctifs, notes par élève, défauts connus

## Dépannage

| Problème | Solution |
|---|---|
| `Cannot find module '.../generated'` | Lance `npm run db:generate` dans `backend/`. |
| `Erreur 502` à la création d'un profil | Le mot de passe Moodle est probablement incorrect. |
| Erreur CORS dans le navigateur | Ajoute l'adresse du frontend dans `CORS_ORIGIN`. |
| `Missing required environment variable` | Vérifie que `backend/.env` existe et qu'il est complet. |
| `JWT_SECRET is missing, too short...` | Génère un secret avec la commande `node -e ...` de l'installation et colle-le dans `JWT_SECRET`. |
| Un enseignant ou un admin apparaît comme étudiant | Ajoute `core_course_get_user_administration_options` au service web Moodle, puis reconnecte-toi ou lance une synchro. |
| `Moodle token expired` ou token illisible | Renouvelle le token (`POST /api/v1/auth/server-token/refresh`). Arrive aussi si `JWT_SECRET` ou `TOKEN_ENCRYPTION_KEY` a changé. |
