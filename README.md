# Moodle Client — Lancer l'application en un clic (Ubuntu / Linux)

Ce guide permet à tout membre de l'équipe qui récupère la branche de lancer **Moodle Client**
avec une icône sur le Bureau, sans taper `npm run dev` : un double-clic démarre le backend et
le frontend en arrière-plan, puis ouvre l'application dans le navigateur.

> Ce lanceur fonctionne sous **Ubuntu / Linux**. Sous Windows, il faut une autre version : demander à l'auteur de la branche.

---

## 1. Prérequis (à faire une seule fois)

| Élément | Détail |
|---|---|
| Système | Ubuntu ou autre Linux avec environnement de bureau (GNOME) |
| Git | `sudo apt install git` |
| Node.js | version **22 LTS** (ou 20.19 minimum), npm inclus |
| Internet | nécessaire au premier lancement (`npm install` et moteurs Prisma) |
| Serveur Moodle | une instance Moodle accessible, avec les web services activés (voir `backend/docs/`) |

Vérifier Node.js :

```bash
node -v    # doit afficher v20.19 ou plus
npm -v
```

Si Node.js est absent ou trop ancien, l'installer avec nvm :

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
# fermer puis rouvrir le terminal, puis :
nvm install 22
```

---

## 2. Récupérer la branche

Première fois (clonage du dépôt) :

```bash
git clone <URL-du-depot> Moodlec
cd Moodlec
git checkout <nom-de-la-branche>
```

Si le dépôt est déjà cloné :

```bash
cd Moodlec
git fetch
git checkout <nom-de-la-branche>
git pull
```

Vérifier que le dossier `launcher/` et l'image `moodle.png` sont bien présents à la racine du projet :

```bash
ls launcher moodle.png
```

---

## 3. Créer le raccourci (une seule fois par machine)

Depuis la racine du projet :

```bash
bash launcher/install-shortcut.sh
```

Ce que fait la commande :
- prend `moodle.png` comme icône ;
- crée le raccourci **Moodle Client** sur le Bureau et dans le menu des applications, avec les chemins de **ta** machine.

Ensuite, sur le Bureau : si l'icône est grisée ou affiche un cadenas, faire
**clic droit → « Autoriser le lancement »**.

---

## 4. Premier lancement

Double-cliquer sur l'icône **Moodle Client** et patienter. **Le premier lancement peut durer plusieurs minutes** : il prépare tout automatiquement.

1. création de `backend/.env` et `frontend/.env` à partir des fichiers `.env.example` (avec un `JWT_SECRET` neuf) ;
2. `npm install` du backend puis du frontend ;
3. génération du client Prisma et création de la base `master.db` ;
4. démarrage du backend (port 5000) et du frontend (port 5173) ;
5. ouverture de `http://localhost:5173` dans le navigateur.

Des notifications s'affichent à chaque étape.

### Réglage obligatoire de ton serveur Moodle

Chaque membre a son propre Moodle. Ouvrir `backend/.env` et adapter :

```env
MOODLE_URL=http://localhost/moodle      # adresse de TON Moodle, sans slash final
MOODLE_SERVICE=moodle_mobile_app        # nom du service web de TON Moodle
```

Puis **arrêter et relancer** l'application (voir ci-dessous) pour que le backend relise le fichier.
Ces fichiers `.env` ne sont jamais poussés sur GitHub : c'est voulu.

---

## 5. Utilisation au quotidien

| Action | Comment |
|---|---|
| Lancer | double-clic sur l'icône **Moodle Client** |
| Relancer alors que tout tourne déjà | double-clic : ouvre simplement le navigateur |
| Arrêter | clic droit sur l'icône → **« Arrêter Moodle Client »** |
| Arrêter en terminal | `bash launcher/stop-moodle-client.sh` |
| Lancer en terminal (voir les étapes) | `bash launcher/start-moodle-client.sh` |

Après un `git pull` qui ajoute des dépendances : arrêter l'application, lancer `npm install`
dans `backend/` et/ou `frontend/`, puis relancer.

---

## 6. Dépannage

Les journaux sont dans `launcher/logs/` :

| Fichier | Contenu |
|---|---|
| `setup.log` | préparation (npm install, Prisma, base de données) |
| `backend.log` | sortie du backend |
| `frontend.log` | sortie du frontend |
| `browser.log` | tentatives d'ouverture du navigateur |

Voir les dernières lignes :

```bash
tail -n 30 launcher/logs/*.log
```

| Symptôme | Cause probable et solution |
|---|---|
| « Node.js / npm introuvable » | installer Node.js (section 1), rouvrir une session |
| « Échec de la préparation » | lire `setup.log` ; vérifier la connexion internet (Prisma télécharge des moteurs) |
| Le backend ne démarre pas | lire `backend.log` ; un `.env` incomplet ou un port 5000 déjà utilisé en sont les causes fréquentes |
| Le frontend ne démarre pas | lire `frontend.log` ; port 5173 déjà utilisé (`bash launcher/stop-moodle-client.sh` puis relancer) |
| Le navigateur ne s'ouvre pas | ouvrir `http://localhost:5173` à la main, puis lire `browser.log` |
| L'icône est grisée | clic droit → « Autoriser le lancement » |
| L'application s'ouvre mais la synchronisation échoue | vérifier `MOODLE_URL` et `MOODLE_SERVICE` dans `backend/.env`, et que le serveur Moodle est démarré |

Réinstaller le raccourci (par exemple si le dossier du projet a été déplacé ou renommé) :

```bash
bash launcher/install-shortcut.sh
```

---

## 7. Ce qui est versionné ou non

- **Dans Git** : `launcher/` (scripts, ce guide), `moodle.png`.
- **Jamais dans Git** (ignorés) : `launcher/logs/`, `launcher/.run/`, `launcher/icon.png`, les fichiers `.env`, les bases `.db`, `node_modules/`.
- Le raccourci du Bureau n'est pas dans Git : chacun le génère avec la commande de la section 3.
