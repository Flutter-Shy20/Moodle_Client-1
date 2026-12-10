# Lanceur Moodle Client (Ubuntu / Linux)

Un double-clic sur l'icône lance le backend (port 5000) et le frontend (port 5173)
en arrière-plan, puis ouvre l'application dans le navigateur.

## Installation (une fois par machine, après `git clone`)

Prérequis : Node.js + npm, accès internet (Prisma télécharge ses moteurs).

```bash
bash launcher/install-shortcut.sh
```

Le raccourci « Moodle Client » apparaît sur le Bureau et dans le menu des applications.
Si l'icône est grisée : clic droit > « Autoriser le lancement ».
L'icône vient de `moodle.png` (racine du projet) ; on peut passer une autre image en argument :
`bash launcher/install-shortcut.sh /chemin/image.png`.

## Premier lancement

Il prépare tout seul : `backend/.env` et `frontend/.env` (à partir des `.env.example`,
avec un `JWT_SECRET` neuf), `npm install`, génération Prisma et base `master.db`.
Cela peut prendre quelques minutes.

**À régler ensuite dans `backend/.env`** (chacun selon son installation Moodle) :
`MOODLE_URL` (ex. `http://localhost/moodle`) et `MOODLE_SERVICE`.
Puis arrêter et relancer l'application.

## Arrêt

Clic droit sur l'icône > « Arrêter Moodle Client », ou `bash launcher/stop-moodle-client.sh`.

## Dépannage

Logs dans `launcher/logs/` : `setup.log`, `backend.log`, `frontend.log`, `browser.log`.
Lancer le script dans un terminal pour voir les étapes :
`bash launcher/start-moodle-client.sh`.
