# Lanceur Moodle Client (Ubuntu / Linux)

Un double-clic sur l'icône lance le backend (port 5000) et le frontend (port 5173)
en arrière-plan, puis ouvre l'application dans le navigateur.

## Installation (une fois par machine, après `git clone`)

Prérequis : Node.js 22.12 ou plus + npm, accès internet lors de la première installation (Prisma télécharge ses moteurs). Pour une installation entièrement hors ligne, préparer un paquet avec les dépendances et moteurs Prisma avant de l'apporter sur le réseau local.

```bash
bash launcher/install-shortcut.sh
```

Le raccourci « Moodle Client » apparaît sur le Bureau et dans le menu des applications.
Si l'icône est grisée : clic droit > « Autoriser le lancement ».
L'icône vient de `moodle.png` (racine du projet) ; on peut passer une autre image en argument :
`bash launcher/install-shortcut.sh /chemin/image.png`.

## Premier lancement

Il prépare tout seul : `backend/.env` et `frontend/.env` (à partir des `.env.example`,
avec un `JWT_SECRET` et une clé `ENCRYPTION_KEYS` générés pour cette machine), `npm install`
et génération Prisma. La base `master.db` est créée par le backend à son démarrage.

**Ne jamais modifier ni perdre `ENCRYPTION_KEYS`** : elle chiffre les mots de passe locaux et
les tokens Moodle. Sans elle, il faut recréer les profils.
Cela peut prendre quelques minutes.

**À régler ensuite** (chacun selon son installation Moodle) : l'adresse de Moodle, avec
`node launcher/adresse.mjs --moodle http://localhost/moodle --tester --relancer`,
et `MOODLE_SERVICE` dans `backend/.env` si le service n'a pas le nom prévu.

Pour plusieurs ordinateurs sur le même réseau : [docs/RESEAU_LOCAL.md](../docs/RESEAU_LOCAL.md).

## Après un `git pull`

Arrête l'application, puis relance-la. Au lancement, le script :
- relance `npm install` si un `package-lock.json` est plus récent que la dernière installation ;
- relance `npm run db:generate` si un `schema.prisma` est plus récent que le client Prisma généré.

Le backend applique ensuite les migrations à son démarrage. S'il tourne déjà (`npm run dev`, avec `nodemon`), il redémarre tout seul quand le client Prisma est régénéré.

Un double-clic sur l'icône ne lance qu'une seule fois l'application : un verrou (`launcher/.run/launch.lock`) fait attendre le second lancement, qui ouvre simplement l'application.

## Arrêt

Clic droit sur l'icône > « Arrêter Moodle Client », ou `bash launcher/stop-moodle-client.sh`.

## Dépannage

Logs dans `launcher/logs/` : `setup.log`, `backend.log`, `frontend.log`, `browser.log`.
Lancer le script dans un terminal pour voir les étapes :
`bash launcher/start-moodle-client.sh`.

Erreur `Cannot read properties of undefined (reading 'findMany')` après une mise à jour : un ancien backend tourne encore. Arrête l'application, vérifie que plus rien n'écoute sur le port 5000 (`ss -ltnp | grep 5000`), puis relance.
