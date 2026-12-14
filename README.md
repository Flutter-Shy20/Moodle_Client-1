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
| `MOODLE_SERVICE` | Nom du service Web Services dans Moodle | `moodle` |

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
    services/           appels à l'API et synchro
docs/                   rapports de travail
```

## Documentation

- `backend/docs/SYNC_CORE_dev.md` : fonctionnement du moteur de synchronisation
- `backend/docs/GUIDE_TEST_COURSES.md` et `GUIDE_TEST_MULTIDB.md` : guides de test
- `backend/docs/Guide Plugin Moodle pour un client complet.txt` : configuration côté Moodle
- `docs/RAPPORT_DanielKiki.md` : migration TypeScript, correctifs, notes par élève, défauts connus

## Dépannage

| Problème | Solution |
|---|---|
| `Cannot find module '.../generated'` | Lance `npm run db:generate` dans `backend/`. |
| `Erreur 502` à la création d'un profil | Le mot de passe Moodle est probablement incorrect. |
| Erreur CORS dans le navigateur | Ajoute l'adresse du frontend dans `CORS_ORIGIN`. |
| `Missing required environment variable` | Vérifie que `backend/.env` existe et qu'il est complet. |
