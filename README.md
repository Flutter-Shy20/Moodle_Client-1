# Moodle Client

An **offline-first** client for Moodle. Courses, assignments and grades stay available without a connection. Work done offline is sent to the Moodle server at the next synchronisation, and what changed on Moodle is fetched at the same time.

- **Frontend**: React 19, Vite, Tailwind 4
- **Backend**: Express 5, TypeScript (strict mode), Prisma 7 with SQLite (libSQL, encrypted). One `master.db` database holds the profiles, then each user has their own database.
- **Moodle side**: the REST Web Services, plus a small local plugin shipped in this repository (`offline_sync`).
- **Desktop use**: one-click launcher with a desktop icon on Ubuntu / Linux. Packaging with Electron was considered and set aside.

```
Browser (React)  ──►  Local backend (Express, :5000)  ──►  Moodle server (Web Services + offline_sync plugin)
                            │
                            └── SQLite: master.db + one database per profile
```

## Features

| For students | For teachers |
|---|---|
| Browse courses, resources, folders and links offline | Create a course and its sections offline (the creator becomes its teacher on Moodle) |
| Prepare an assignment as a draft (text and files, videos included), then submit it | Add activities: assignment, resource, folder, link, videos included |
| See grades and grading comments | Grade submissions one after another (next to grade, reusable comments, keyboard shortcuts) |
| Tick finished activities and follow progress in each course | See the course gradebook (students × assignments) |
| Get reminders the day before and 2 h before a deadline | See course participants, emails included |
| Add deadlines to a personal calendar (.ics file) | |
| See course participants (names and photos) | |
| Manage personal events in the calendar | Manage personal events in the calendar |

For everyone:
- **offline forums**: read course discussions without a network, reply or start a discussion. Messages leave at the next synchronisation and can be cancelled until they are sent;
- **automatic synchronisation**: local changes are sent to Moodle on their own; server changes are detected through the `offline_sync` plugin and pulled automatically, with a periodic full-sync fallback;
- **pick up where you left off**: PDFs and videos open inside the app at the last page or second, and the dashboard lists the last opened files;
- **modern app habits**:
  - keyboard shortcuts, listed with the "?" key and shown in tooltips;
  - automatic saving with no Save button;
  - "Undo" for a few seconds instead of "Are you sure?";
  - skeleton screens while loading;
  - back to the right scroll position, and an offer to reopen the last page after logging in;
- **personal notes** on each resource, kept on the computer and never sent to Moodle;
- **global search** (Ctrl+K) across courses, assignments, files, notes and pages;
- **activity log**: logins (and wrong passwords), submissions, grading, synchronisations and other actions of the profile, with the device. It can be filtered and exported to CSV, stays on the computer and is kept for 180 days;
- **Synchronisation page**: what is waiting to be sent, history, retry after a failure;
- **offline storage**: space used per course, and removal of downloaded files;
- **profile**: name, photo, local password, and forgotten local password (reset with the Moodle credentials);
- interface in **French or English**, or the system language;
- **light or dark** theme, or the system theme;
- language and theme can be chosen in the top bar and on the **Settings** page;
- **one-click launch** on Ubuntu / Linux (see [One-click launch](#one-click-launch-ubuntu--linux));
- role (student, teacher or administrator) worked out from Moodle and recomputed at every synchronisation (see [Roles](#roles)).

Everything is saved on the computer, then exchanged with Moodle when synchronising (see [Synchronisation](#synchronisation)). The full list, with how each feature works, is in [docs/FONCTIONNALITES.md](docs/FONCTIONNALITES.md) (in French).

---

## Requirements

- **Node.js** 22.12 or newer, and npm
- A **Moodle server** (tested with Moodle 5.3), set up as explained in [Moodle server setup](#moodle-server-setup):
  - Web Services and the REST protocol enabled;
  - the local **`offline_sync`** plugin, shipped in `backend/docs/offline_sync`. It creates the `moodle` web service with every function the app needs.

## Installation

```bash
git clone https://github.com/Flutter-Shy20/Moodle_Client-1.git
cd Moodle_Client-1
```

### 1. Backend

```bash
cd backend
npm install
cp .env.example .env        # then fill in JWT_SECRET and adjust MOODLE_URL (see below)
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # paste into JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"  # AES key: ENCRYPTION_KEYS=v1:<output>, ACTIVE_KEY_ID=v1
npm run db:generate         # generates the Prisma clients (required, they are not committed)
npm run dev                 # API on http://localhost:5000/api/v1
```

The server **refuses to start** in these cases:
- `JWT_SECRET` is empty, shorter than 32 characters, or still the old example value;
- `ENCRYPTION_KEYS` or `ACTIVE_KEY_ID` is missing or invalid.

Every installation must have its own secret and keys.

On startup, the server prepares the databases by itself: first `master.db`, then each profile's database. It **encrypts** them (AES-256, keys taken from `ENCRYPTION_KEYS`) if they are still in plain text, then applies the migrations. You do not need to run `prisma migrate` by hand. Details: `backend/docs/BASE_DE_DONNEES.md`.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env        # app and API addresses
npm run dev                 # app on http://localhost:5173
```

### 3. First run

1. Open http://localhost:5173.
2. Create a profile with your Moodle credentials (Moodle username, email and password), and choose a **local password**.
3. Then pick your profile from the list and enter your **local password**. It lets you log in even offline. After 5 wrong passwords, the profile is locked for 15 minutes.
4. Click **Sync** to fetch your courses, assignments and grades. After that, synchronisation runs on its own.

### One-click launch (Ubuntu / Linux)

The `launcher/` folder starts the backend and the frontend from a desktop icon, without a terminal:

```bash
bash launcher/install-shortcut.sh
```

On the first run, the launcher does the setup by itself:
- creates the `.env` files, with a fresh `JWT_SECRET` and `ENCRYPTION_KEYS` key;
- installs the dependencies;
- generates Prisma.

Then:
1. set the Moodle address with `node launcher/adresse.mjs`;
2. adjust `MOODLE_SERVICE` in `backend/.env` if needed;
3. start the launcher again.

Details (stopping, logs, troubleshooting) are in [launcher/LISEZMOI.md](launcher/LISEZMOI.md) (in French).

### Several computers, or a new address

`node launcher/adresse.mjs` changes the Moodle address and the app address without touching the code.

For a demo on a local network (one PC as the Moodle server, a teacher on a phone, student PCs), see:
- [docs/RESEAU_LOCAL.md](docs/RESEAU_LOCAL.md) for the setup;
- [docs/SCENARIO_TEST.md](docs/SCENARIO_TEST.md) for the test scenario.

Both are in French.

### Updating an existing installation

**With the launcher**, after a `git pull`: stop the app, then start it again.
- The launcher runs `npm install` and `npm run db:generate` again when needed.
- The backend applies the migrations on startup.

**Without the launcher**: run those two commands in `backend/` (and `npm install` in `frontend/`) before restarting.

If, after a `git pull`, the backend refuses to start or the browser shows a CORS error, your `backend/.env` predates the backend hardening. In `backend/`:

```bash
npm install                 # new dependencies (argon2, express-rate-limit)
```

Then check these four lines in `backend/.env`. Each must appear **only once**:

| Line | Expected value |
|---|---|
| `JWT_SECRET=` | a fresh value (the `node -e ...` command from the installation) if it is still the old example value `change_this...` |
| `ENCRYPTION_KEYS=` | `v1:<key>`, with a key generated by the installation command |
| `ACTIVE_KEY_ID=` | `v1` |
| `CORS_ORIGIN=` | `http://localhost:5173,http://127.0.0.1:5173` |

On the next start, the backend prints `Password hashes sealed: N`: existing profiles are encrypted with the new key, and local passwords do not change.

Changing `JWT_SECRET` only closes the open sessions: logging in again is enough.

> **Never change `ENCRYPTION_KEYS` again, and do not lose it.** It also encrypts the SQLite databases and the downloaded files: without it, all local data is lost. **Back up `backend/.env`** somewhere else (vault, password manager).

On the first start with encryption, each plain-text database is encrypted in place. A plain-text copy is kept next to it first (`master.db.avant-chiffrement`, `<profile>.db.avant-chiffrement`). Delete it once the app has been checked: it is not encrypted.

## Moodle server setup

Do this once per Moodle server, with an administrator account.

### 1. Enable Web Services

In *Site administration*:
1. *Advanced features*: enable **Web services**.
2. *Server > Web services > Manage protocols*: enable **REST**.
3. *Users > Permissions > Define roles*: give the **Authenticated user** role the `moodle/webservice:createtoken` and `webservice/rest:use` capabilities.

### 2. Install the `offline_sync` plugin

The plugin adds three functions that Moodle does not offer to regular users. It grants no extra rights: each function checks the same capabilities as the Moodle website.

| Function | Purpose | Capability checked |
|---|---|---|
| `local_offline_sync_create_module` | Create an activity (assignment, resource, folder, link) in a course | `moodle/course:manageactivities` |
| `local_offline_sync_create_courses` | Create a course **and enrol its creator as teacher**, as the website does | `moodle/course:create` |
| `local_offline_sync_update_own_profile` | Change **one's own** first and last name | `moodle/user:editownprofile` |

Two ways to install it:
- **From the interface**: *Site administration > Plugins > Install plugins*, then upload `backend/docs/offline_sync.zip`.
- **By copying**: copy the `backend/docs/offline_sync` folder to `<moodle>/local/offline_sync`. If your Moodle has a `public/` folder (Moodle 5.x), copy it to `<moodle>/public/local/offline_sync` instead. Then run the upgrade: `php admin/cli/upgrade.php --non-interactive`.

> After each plugin change (new version in `version.php`), run the Moodle upgrade again: the `moodle` service is completed automatically (step 3).

### 3. The `moodle` service (created by the plugin)

**The plugin creates and completes the service itself**, on install and on every upgrade:
- service named `moodle` (the value of `MOODLE_SERVICE`), enabled;
- file upload and download allowed;
- every function the backend calls, forums included.

A `moodle` service created by hand earlier is reused and completed, never emptied. **Any PC acting as the Moodle server is ready as soon as the plugin is installed.**

To repair the service at any time (function removed by mistake, plugin installed without an upgrade…), from the Moodle folder:

```bash
php local/offline_sync/cli/setup_service.php          # classic Moodle
php public/local/offline_sync/cli/setup_service.php   # Moodle with a public/ folder (5.x)
```

The script lists the functions it added and purges the caches.

The function list lives in `backend/docs/offline_sync/locallib.php` (`local_offline_sync_required_functions`). **When the backend starts calling a new Moodle function**:
1. add it to that list;
2. bump `version.php`;
3. add a step in `db/upgrade.php`;
4. rebuild `offline_sync.zip`.

<details>
<summary>Manual setup (without the plugin script)</summary>

*Site administration > Server > Web services > External services*: create a service whose **short name** is `moodle`, enabled, with file download and upload allowed. Add these functions:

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

**Forums:** the "Announcements" forum created with each course only accepts posts from teachers. For students to write, add a "Standard forum" or "Q and A forum" to the course.

**Course progress** ("Done" checkboxes): completion tracking must be enabled on the site (*Advanced features > Enable completion tracking*) and in each course. Otherwise, the boxes stay on the student's computer.

A missing function does not stop the synchronisation, but the related action fails with `Access control exception`, and the app shows it.

## Backend configuration (`backend/.env`)

| Variable | Purpose | Example |
|---|---|---|
| `NODE_ENV` | Environment | `development` |
| `CLIENT_PORT` | API port | `5000` |
| `HOST` | `true` to expose the API on the local network | `false` |
| `DATABASE_DIR` | Folder of the SQLite databases | `./data` |
| `JWT_SECRET` | **Required.** Local login secret, at least 32 random characters. Otherwise the server does not start | output of the `node -e ...` command above |
| `ENCRYPTION_KEYS` | **Required.** AES-256 key ring (Moodle token, local passwords, SQLite databases, downloaded files), as `<id>:<32-byte base64 key>`, comma-separated | `v1:<base64>` |
| `ACTIVE_KEY_ID` | **Required.** Id of the key used to encrypt; the other keys are only used to decrypt (rotation) | `v1` |
| `TOKEN_ENCRYPTION_KEY` | Deprecated. Only used to read old `enc:v1:` tokens; do not set it on a new installation | (empty) |
| `JWT_EXPIRES_IN` | Lifetime of the local session | `1d` |
| `CORS_ORIGIN` | **Exact** frontend addresses allowed to call the API (scheme, host **and port**), comma-separated. `*` is refused in production | `http://localhost:5173,http://127.0.0.1:5173` |
| `LOGIN_MAX_ATTEMPTS` / `LOGIN_LOCK_MINUTES` | Login attempt limit: number of wrong passwords before locking, and lock duration | `5` / `15` |
| `MOODLE_URL` | Moodle server address, without a trailing `/` | `http://localhost:8080` |
| `MOODLE_SERVICE` | Short name of the Web Services service in Moodle | `moodle` |
| `LAN_DISCOVERY_ADVERTISE` | `true` lets this backend advertise its non-local Moodle URL to clients on the LAN using UDP 43291 | `false` |
| `AUTO_SYNC` | `false` turns off automatic synchronisation (the Sync button still works) | `true` |
| `AUTO_SYNC_TICK_MS` / `AUTO_SYNC_REMOTE_CHECK_MS` / `AUTO_SYNC_FULL_EVERY_MS` | Local-send check, Moodle revision check, and full-sync fallback intervals | `15000` / `15000` / `900000` |

## Synchronisation

### How it works

Every item saved locally has a state:
- **synced**: identical on Moodle;
- **to send**: created or changed offline.

A synchronisation always follows the same order:

1. **Check**: is Moodle reachable, and is the user's token valid?
2. **Send**: everything "to send" goes to Moodle. An item only goes back to "synced" once Moodle has confirmed it.
3. **Fetch**: what changed on Moodle since the last synchronisation is fetched.

Progress is shown live: check up to 20 %, send up to 30 %, fetch up to 100 %. If the connection drops, what was not sent stays "to send" and leaves at the next synchronisation.

**Automatic synchronisation:**
- local changes are sent every 15 seconds when Moodle is reachable;
- the `offline_sync` Moodle plugin publishes an opaque revision when supported course, activity, enrollment, grade, calendar, forum or submission events occur; clients check it every 15 seconds and start a full synchronisation when it changes;
- a full synchronisation also runs at login and every 15 minutes as a safety net;
- it also runs when the network comes back and when the app becomes visible again.
- server-change detection requires plugin version `2027010200` or newer and the frontend to remain active. Internet access is not required when Moodle is reachable on the local network.

A badge in the top bar shows the state: last synchronisation, changes waiting, token expired or an automatic-sync error.

### What is exchanged

| Sent to Moodle | Fetched from Moodle |
|---|---|
| Profile name | Profile (the local name is only replaced if it changed on Moodle) |
| Personal events (create, edit, delete) | Enrolled courses, participants and their role (emails only kept for teachers) |
| Created courses, with their sections | Course sections and activities |
| Created activities: assignment (with attachments), resource, folder, link | Resources, folders, links, assignments |
| Assignment drafts and submissions (text and files) | Submissions and grading |
| Grades and grading comments | Gradebook (one row per student and per graded item) |
| "Done" checkboxes (manual completion) | Activity completion (students) |
| Forum replies and new discussions | Forums, discussions and posts |
| | Calendar events |

Never sent to Moodle:
- personal notes;
- the profile photo;
- the activity log;
- "Done" checkboxes in a course where Moodle does not track completion.

Assignments created from the app follow these rules:
- they accept text and/or file submissions, as requested;
- they have grading comments enabled;
- the student must click **Submit**: a draft stays editable until then.

### Conflicts

When the same item was changed in the app **and** on the Moodle website, its author wins:
- the student's version for their assignment submissions;
- Moodle's version for course content.

### Deletions

An event, activity, section, grade or forum discussion deleted on Moodle is also deleted from the app, downloaded files included.

**Exception:** an activity holding local work that has not been sent yet is never deleted. The user sees a message saying the assignment was deleted on Moodle, that the work could not be sent, and that it stays saved in the client.

### Send failures

If an item cannot be sent, the synchronisation still finishes. Instead of the success message, the app shows **"X change(s) not sent to Moodle"**. The item is sent again at the next synchronisation.

The **Synchronisation** page (click the sync badge, or go to `/app/sync`) shows:
- what is waiting to be sent;
- the synchronisation history, with the cause of each failure explained in plain words;
- a "Retry" button.

API side: `GET /api/v1/sync/pending` and `GET /api/v1/sync/logs`.

## API and routes

All routes are declared in one place: `backend/src/routes/index.ts` (the `ROUTE_MODULES` array), under the `/api/v1` prefix.
- Each module is marked `public` or `protected` there.
- Authentication (local JWT) is applied by this registry: the `*.routes.ts` files do not call it themselves.

To add a route:

1. write it in `backend/src/routes/xxx.routes.ts`, without `authenticate`;
2. declare the module in `ROUTE_MODULES` if it is new;
3. add its path to `frontend/src/config/endpoints.js` (`ENDPOINTS`), the single map of paths on the frontend side.

In development, **`GET /api/v1/routes`** lists every mounted route, with its method and whether it is public or protected.

## Roles

The local role (`STUDENT`, `TEACHER` or `ADMIN`) is worked out from Moodle by `resolveMoodleRole` (`backend/src/services/moodleRole.service.ts`):

1. Moodle site administrator → `ADMIN`;
2. editing or grading rights on at least one course (`core_course_get_user_administration_options`) → `TEACHER`;
3. otherwise, fallback on course roles (`editingteacher`, `teacher`, `manager`...) → `TEACHER`;
4. otherwise → `STUDENT`.

The role is recomputed:
- when the profile is created;
- at each login when Moodle answers;
- when the Moodle token is renewed;
- at every synchronisation.

If Moodle is unreachable, the known role is kept. In the interface, an admin has the same rights as a teacher.

If `core_course_get_user_administration_options` is not in the web service, only the fallback on role names is used, which is less reliable.

## Local data security

- **Key ring** (`backend/src/config/keys.ts`):
  - The AES-256 keys come from `ENCRYPTION_KEYS`, and `ACTIVE_KEY_ID` names the one used to encrypt.
  - A sub-key is derived (HKDF) for each use: Moodle token, passwords, each SQLite database, each profile's files.
  - **Rotation**: add a new key, change `ACTIVE_KEY_ID`, restart. Databases and files are re-encrypted on startup; tokens and passwords at the next login. Keep the old key while data or backups encrypted with it still exist.
  - **Losing the keys means losing all local data** (databases, submissions, downloaded files). Details: `backend/docs/BASE_DE_DONNEES.md`.
- **Moodle token**:
  - encrypted in the database with AES-256-GCM (`enc:v2:<key id>:...`, `backend/src/utils/secretBox.ts`);
  - old formats (plain text or `enc:v1:`) can still be read and are re-encrypted at the next login.
- **Local password**:
  - hashed with **argon2id** (random salt included); that hash is then encrypted with AES-256-GCM, bound to the profile email (`backend/src/utils/password.ts`);
  - the password itself is never encrypted or stored;
  - old bcrypt hashes are sealed on startup, then replaced by argon2id at the next login;
  - the password is changed from the Profile page (`PATCH /api/v1/auth/me/password`).
- **Local session (JWT)**:
  - `JWT_SECRET` is required;
  - each JWT carries the profile version (`tokenVersion`): `POST /api/v1/auth/logout` and a password change invalidate every open session.
- **Login attempt limit**:
  - the profile is locked after `LOGIN_MAX_ATTEMPTS` errors, for `LOGIN_LOCK_MINUTES` minutes (also per IP address);
  - the public profile list shows neither email nor role.
- **Encrypted databases and files**:
  - `master.db` and each profile's database are encrypted by libSQL. Each profile has its own file, whose name contains a hash of the email;
  - downloaded submissions, assignment files and images are encrypted with AES-256-GCM (`backend/src/utils/mediaCrypto.ts`);
  - Prisma Studio and `sqlite3` can no longer open the databases directly.
- **Files from Moodle**: HTML and SVG files are served as downloads and never run inside the app. Moodle HTML (descriptions, forum posts) is cleaned before display.

## Useful commands

### Backend (`backend/`)

| Command | Purpose |
|---|---|
| `npm run dev` | Development server, reloaded on every change |
| `npm run typecheck` | Checks TypeScript types |
| `npm test` | Runs the tests (see `docs/TESTS.md`) |
| `npm run build` | Compiles to `dist/` |
| `npm start` | Runs the compiled version |
| `npm run sync` | Runs a synchronisation from the command line |
| `npm run db:generate` | Regenerates the Prisma clients (master and user) |
| `npm run db:migrate:master` / `db:migrate:user` | Creates a new migration after changing a `schema.prisma` |
| `npm run db:studio` | Prisma Studio: **cannot** open the real databases, which are encrypted |
| `npm run db:backup` | Encrypted backup of databases and media in `./backups/<date>/` (server running or not) |

### Frontend (`frontend/`)

| Command | Purpose |
|---|---|
| `npm run dev` | Vite development server, on this computer only |
| `npm run reseau` | Built version, open to the network if `CLIENT_ADDRESS` asks for it (see [docs/RESEAU_LOCAL.md](docs/RESEAU_LOCAL.md)) |
| `npm run build` | Production build |
| `npm run lint` | Runs ESLint (source and tests) |
| `npm test` | Runs the tests (see `docs/TESTS.md`) |

GitHub Actions runs the backend type check and tests (Node 22 and 26), and the frontend lint, tests and build, on every pull request and every push to `main`.

## Project structure

```
backend/
  src/
    server.ts, app.ts   entry point and Express app
    config/             env variables, CORS, key ring (keys.ts), Moodle API client
    routes/             API routes; index.ts = central registry (/api/v1/...)
    controllers/        HTTP layer
    services/           business logic
    sync/               synchronisation engine
      engine.ts           orchestration: check, send, fetch, progress
      push/               sending to Moodle (one step per data type)
      pull/               fetching from Moodle, deletions included
    middlewares/        authentication, roles, attempt limit, error handling, activity log
    validators/         request validation
    types/              shared types (Moodle, auth, Express)
    utils/              encryption (password.ts, secretBox.ts), JWT, errors, HTML...
    scripts/            sync CLI and migrations
  prisma/
    master/             schema and migrations of master.db (profiles)
    user/               schema and migrations of the per-user databases
  docs/
    offline_sync/       Moodle plugin (sources)
    offline_sync.zip    Moodle plugin ready to install
frontend/
  src/
    pages/              screens (auth, app/courses, assignments, forums...)
    components/         UI components
    hooks/              shared hooks (auto sync, auto save, drafts, shortcuts...)
    config/endpoints.js central map of API paths
    services/           API calls and sync
    context/            session, theme and language
    utils/              helpers (shortcuts, undo, drafts, errors, .ics...)
    i18n/locales/       translations (fr.json, en.json)
launcher/               one-click launch on Linux (scripts and LISEZMOI.md)
docs/                   feature list, test scenario, reports
```

## Documentation

The documents below are written in French.

- `docs/FONCTIONNALITES.md`: everything the group did since the starting version (by area, by member, perspectives), then each feature added since the interface redesign. For each feature: routes, files, migrations and tests. It covers, among others:
  - search, reminders, .ics export, storage, Synchronisation page;
  - personal notes, course progress, resume reading;
  - automatic synchronisation, activity log, offline forums;
  - batch grading, refined themes, UX habits, Moodle service created by the plugin.
- `docs/SCENARIO_TEST.md`: demo scenario on several devices (one PC as Moodle server, the teacher on a phone, two student PCs), with the results grid
- `docs/RESEAU_LOCAL.md`: running the app on several computers of the same network
- `docs/TESTS.md`: what the backend and frontend tests check, and how to add one
- `docs/RECAPITULATIF_Migration_Synchro.md`: the TypeScript migration and synchronisation work, explained simply (problems, causes, method, solutions)
- `docs/RAPPORT_DanielKiki.md`: the same work in technical detail (files, commits, tests, known defects)
- `backend/docs/SYNC_CORE_dev.md`: how the synchronisation engine works
- `backend/docs/GUIDE_TEST_COURSES.md` and `GUIDE_TEST_MULTIDB.md`: test guides
- `backend/docs/Guide Plugin Moodle pour un client complet.txt`: Moodle-side setup
- `CHANGEMENTS_BACKEND_TS.md`: backend security changes in detail (central routes, roles, encryption)
- `backend/docs/BASE_DE_DONNEES.md`: encrypted databases and media, migrations, profile deletion, backup, date conventions
- `launcher/LISEZMOI.md`: one-click launcher on Linux

## Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot find module '.../generated'` | Run `npm run db:generate` in `backend/`. |
| `Missing required environment variable` | Check that `backend/.env` exists and is complete. |
| `503` "local database of this profile unavailable" | The profile database could not be prepared on startup. Read the `[MIGRATION]` error in the server logs (key removed from `ENCRYPTION_KEYS`, failed migration). |
| `file is not a database` / `cannot be decrypted with any key` | The key that encrypted the database is no longer in `ENCRYPTION_KEYS`. Put the old key back, restart (re-encryption), and only then remove it. |
| `database is in use by another process` on startup | Another server is still running on the same `data/` folder: stop it, then start again. |
| `502 error` when creating a profile | The Moodle password is probably wrong. |
| CORS error in the browser | Put the exact frontend address, port included, in `CORS_ORIGIN`: `http://localhost:5173,http://127.0.0.1:5173`. `http://localhost` alone is no longer enough. |
| `JWT_SECRET is missing, too short...` | Generate a secret with the `node -e ...` command from the installation and paste it into `JWT_SECRET`. |
| `ENCRYPTION_KEYS is empty` or `ACTIVE_KEY_ID ... does not match` | Generate a key (command in `.env.example`), set `ENCRYPTION_KEYS=v1:<key>` and `ACTIVE_KEY_ID=v1`, once each. See [Updating an existing installation](#updating-an-existing-installation). |
| `Session expired. Please log in again.` | Normal after logging out, changing the local password or changing `JWT_SECRET`: log in again. |
| The local password is refused although it is right | The `ENCRYPTION_KEYS` key changed since the profile was encrypted. Put the old key back, or delete and recreate the profile. |
| The launcher does not start | Read `launcher/logs/*.log`; see [launcher/LISEZMOI.md](launcher/LISEZMOI.md). |
| "Too many attempts" at login | Attempt limit reached: wait `LOGIN_LOCK_MINUTES` minutes (15 by default). |
| A teacher or an admin shows up as a student | Add `core_course_get_user_administration_options` to the Moodle web service (or update the plugin), then log in again or run a synchronisation. |
| `Moodle token expired` or unreadable token | Renew the token (`POST /api/v1/auth/server-token/refresh`). Also happens if the key that encrypted it was removed from `ENCRYPTION_KEYS`. |
| "change(s) not sent to Moodle" | Read the reason in the message, on the Synchronisation page or in `GET /api/v1/sync/logs`. The item will be sent again at the next synchronisation. |
| `Access control exception` | The function is not in the `moodle` service, or the `offline_sync` plugin is out of date. Run the Moodle upgrade or `setup_service.php`, see [Moodle server setup](#moodle-server-setup). |
| Moodle reports a "downgrade" of the `offline_sync` plugin | The installed plugin is newer than the one on your branch (plugin mounted from the repository). Switch to an up-to-date branch. |
| The gradebook is empty after an update | Normal once: the per-student grades migration empties the table. Run a synchronisation. |
| `Cannot read properties of undefined (reading 'findMany')` or `Unknown field ... for select statement` | The backend runs with a Prisma client older than the schema (after a `git pull`). Stop the app (`launcher/stop-moodle-client.sh`) and start it again. Without the launcher: run `npm run db:generate` in `backend/`, then restart the backend. |
| Synchronisation ignores changes after a `git pull`, or two backends are running | An old backend is still running. Stop the app, check with `ss -ltnp \| grep 5000` that nothing listens any more, then start again. |
| "File type not allowed" when sending a file | The type is not in the accepted list (documents, images, audio, MP4, WebM, MOV, MKV, AVI videos…), see `backend/src/middlewares/upload.ts`. Limit: 500 MB per file. |
| "Done" checkboxes do not reach Moodle | Enable completion on the site and in the course, and check that the completion functions are in the `moodle` service (plugin up to date). Otherwise, the boxes stay on the computer. |
| The "Forums" tab stays empty after syncing | The `moodle` service lacks the forum functions: install the latest plugin version (Moodle upgrade) or run `php local/offline_sync/cli/setup_service.php` on the Moodle server, then sync again. |
| Students cannot post in a forum | The "Announcements" forum only accepts teachers' posts. Add a "Standard forum" or "Q and A forum" to the course. |
| The Participants tab is empty for a student | The list has not been synced yet, or Moodle does not show it to students for this course (`moodle/course:viewparticipants` capability). |
| The "Who is signing in?" screen shows an old name or no photo | Log in once with that profile: the name and photo are copied there at every login. |
| A course deleted on Moodle stays in the app | Known limit: courses are not deleted automatically yet, so that no local work is erased. |
