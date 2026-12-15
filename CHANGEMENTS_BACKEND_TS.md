# Changements — backend TypeScript (branche Kevin-Ketchemen)

## 1. Routes API centralisées

- **`backend/src/routes/index.ts`** est désormais le registre unique (`ROUTE_MODULES`) :
  préfixe unique `API_PREFIX = "/api/v1"` (utilisé par `app.ts`), chaque module déclare
  `path`, `router`, `auth: "public" | "protected"` et une description.
- `authenticate` est appliqué **à un seul endroit** (le registre). Les fichiers `*.routes.ts`
  ne l'appellent plus. `auth.routes.ts` exporte deux routers : `publicAuthRoutes`
  (profils, login) et le router protégé (`/me`, `/me/password`, token, statut Moodle).
- `authorize("TEACHER", "ADMIN")` reste au niveau de la route concernée (notation).
- En développement : **`GET /api/v1/routes`** liste toutes les routes montées (méthode, chemin, public/protégé).
- Frontend : **`frontend/src/config/endpoints.js`** (`ENDPOINTS`) est la carte unique des
  chemins. Tous les services et pages l'utilisent (plus de chemin en dur ni d'URL
  `localhost:5000` dupliquée dans `sync.service.js`). `API_CONFIG.endpoints` est gardé comme alias.

## 2. Bug de rôle (priorité)

- Nouveau **`backend/src/services/moodleRole.service.ts` → `resolveMoodleRole()`** :
  1. `siteInfo.userissiteadmin` → `ADMIN`
  2. `core_course_get_user_administration_options` (options `update` / `gradebook`) → `TEACHER`
  3. repli sur les shortnames (`editingteacher`, `teacher`, `manager`, `coursecreator`) → `TEACHER`
  4. sinon `STUDENT` ; si Moodle n'a pas pu être interrogé → `null` = **on garde le rôle connu** (plus de rétrogradation silencieuse).
- Le rôle est **recalculé** : à la création du profil, à chaque login quand Moodle répond
  (délai max 4 s, sinon login hors ligne normal), au renouvellement du token Moodle et à
  **chaque synchro** (`pullProfile`). Il est mis à jour dans la base user **et** `master.db`.
- `authenticate` prend le rôle **en base** (pas celui figé dans le JWT) : un changement de
  rôle s'applique tout de suite.
- Frontend : `isStaffRole()` (`services/user.service.js`) ; `useUserRole().isTeacher` est vrai
  pour teacher **et** admin. Corrigé dans Navbar (libellé « Administrateur »), CourseDetail
  (y compris le `const role` calculé une seule fois au chargement du module), Course,
  Calendrier, AssignmentCard. Après une synchro, la Navbar recharge le profil (`refreshUser`).

⚠️ **À faire côté Moodle** : ajouter `core_course_get_user_administration_options` (et
vérifier `core_enrol_get_enrolled_users`) aux fonctions du service web externe
(`MOODLE_SERVICE`). Sans elle, le repli par shortname est utilisé.

## 3. Sécurité

- **JWT_SECRET obligatoire et vérifié** (`config/env.ts`) : le serveur refuse de démarrer si
  le secret manque, fait moins de 32 caractères ou est l'ancienne valeur d'exemple.
  `.env.example` ne contient plus de secret. Générer :
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
- **Token Moodle chiffré** en base (AES-256-GCM, `utils/secretBox.ts`). Clé :
  `TOKEN_ENCRYPTION_KEY` (optionnelle, sinon dérivée de `JWT_SECRET`). Les anciens tokens en
  clair restent lisibles et sont **rechiffrés au prochain login**. Si la clé change, l'utilisateur
  doit renouveler son token (`POST /api/v1/auth/server-token/refresh`).
- **Une base par profil** : `buildDbRelPath` ajoute un hash de l'email
  (`a.b@x.fr` et `a_b@x.fr` donnaient le même fichier). L'email est normalisé en minuscules,
  et la création est refusée si le fichier est déjà utilisé. Les bases user respectent aussi
  `DATABASE_DIR` (avant : `data/` en dur). Les profils existants gardent leur chemin.
- **Token WS retiré** de `backend/docs/Guide Plugin Moodle pour un client complet.txt`
  (remplacé par `VOTRE_TOKEN_WS`). ⚠️ Il reste dans l'historique git : **révoquer ce token
  dans Moodle** (Administration > Serveur > Services web > Gérer les jetons).

## 4. Page Profil

- Branchée sur l'utilisateur connecté (`useAuth`) : nom modifiable (`PATCH /auth/me`, envoyé
  à Moodle à la prochaine synchro), email/identifiant/rôle affichés en lecture seule.
- Nouveau **`PATCH /api/v1/auth/me/password`** (mot de passe local, fonctionne hors ligne).
- Photo : aperçu seulement ; suppression de compte : bouton désactivé (pas d'endpoint),
  au lieu de faux messages de succès.

## Vérifications

- `npm run typecheck` (backend) : OK. `vite build` (frontend) : OK. ESLint : aucune nouvelle erreur.
- Test de bout en bout avec un faux serveur Moodle : création → TEACHER, login avec
  admin → ADMIN, synchro après retrait des droits → STUDENT (base user + master.db),
  token stocké `enc:v1:…`, deux emails « collisionnants » → deux fichiers distincts.

## Remarques (non corrigées)

- `createSection()` (frontend) appelle `POST /courses/:id/sections`, qui n'existe pas côté
  backend (et passe `name` hors de `body`).
- `subscribeSyncProgress()` ouvre aussi un `EventSource` sans token (requête 401 inutile) ;
  `createEventSourceConnection()` passe le token en query string, non lu par `authenticate`.
