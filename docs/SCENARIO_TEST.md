# Scénario de test sur plusieurs appareils

Ce scénario sert à tester Moodle Client en conditions réelles et à **montrer ses nouveautés**, surtout la synchronisation : travail hors ligne, envoi automatique, retour des notes, forums, conflits et suppressions.

Durée : environ 1 h 15, plus 30 min de préparation la veille.

## Les appareils

| Appareil | Rôle | Ce qui tourne dessus | Adresse ouverte dans le navigateur |
|---|---|---|---|
| **PC serveur** | Héberge Moodle | Moodle et le plugin `offline_sync`, plus un Moodle Client qui sert l'application au téléphone | `http://<IP>` pour Moodle (administrateur) |
| **Téléphone** | Enseignant | Rien à installer, seulement un navigateur | `http://<IP>:5173` (Moodle Client), et `http://<IP>` pour vérifier sur Moodle |
| **PC étudiant 1** | Alice | Son propre Moodle Client, avec ses données | `http://localhost:5173` |
| **PC étudiant 2** | Bruno | Son propre Moodle Client, avec ses données | `http://localhost:5173` |

`<IP>` est l'adresse du PC serveur sur le réseau, par exemple `192.168.1.10`. Pour la connaître : `hostname -I` sous Linux, `ipconfig` sous Windows.

```
                     Wi-Fi ou routeur (pas besoin d'Internet)
   ┌───────────────────────────┬───────────────────────────┬───────────────────────────┐
   │                           │                           │                           │
PC serveur (192.168.1.10)  Téléphone enseignant      PC étudiant 1              PC étudiant 2
  Moodle  :80  ◄─────────── navigateur :5173 ──┐     Moodle Client local        Moodle Client local
  Moodle Client :5173 ◄────────────────────────┘     (synchro vers :80)         (synchro vers :80)
```

**Pourquoi le téléphone passe par le PC serveur :** un téléphone ne peut pas faire tourner le backend de Moodle Client. Il ouvre donc l'application servie par le PC serveur (variante « l'étudiant n'installe rien » de [RESEAU_LOCAL.md](RESEAU_LOCAL.md)). Les données de l'enseignant sont sur le PC serveur. **Le travail hors ligne se montre donc sur les PC étudiants**, qui ont chacun leurs données chez eux.

## 1. Préparation (la veille)

### PC serveur

1. **Installer Moodle** et faire la configuration du [README](../README.md#configuration-du-serveur-moodle) : activer les services web et REST, et donner les droits au rôle « Utilisateur authentifié ».
2. **Installer le plugin `offline_sync`** : *Administration du site › Plugins › Installer des plugins*, puis envoyer `backend/docs/offline_sync.zip`. Le plugin crée tout seul le service `moodle` avec ses fonctions, y compris la détection des changements serveur, il n'y a rien à cocher.
3. **Vérifier le service** depuis le dossier de Moodle : `php public/local/offline_sync/cli/setup_service.php` (ou `local/...` sans dossier `public/`). Le script doit afficher `0 fonction(s) ajoutée(s)`.
4. **Créer les comptes** :

   | Identifiant | Nom | Rôle dans le cours |
   |---|---|---|
   | `teacher1` | Paul Enseignant | Enseignant |
   | `student1` | Alice Étudiante | Étudiant |
   | `student2` | Bruno Étudiant | Étudiant |

5. **Créer le cours** « Cours de test DEV101 », activer le **suivi d'achèvement** (*Paramètres du cours › Suivi d'achèvement › Oui*), puis inscrire les trois comptes. Ajouter dans le cours :
   - un **PDF** de plusieurs pages (ressource Fichier), avec achèvement manuel ;
   - un **devoir** « TP 1 » avec remise en ligne (texte) et fichier, échéance **demain** ;
   - un **forum standard** « Forum de la classe », avec une discussion « Bienvenue : vos questions sur le TP 1 » ouverte par `teacher1`.
6. **Donner son adresse à Moodle et ouvrir l'application au téléphone** :
   ```bash
   sudo node launcher/adresse.mjs --moodle http://<IP> --moodle-config /chemin/vers/config.php
   node launcher/adresse.mjs --moodle http://<IP> --client auto --tester --relancer
   sudo ufw allow 80/tcp && sudo ufw allow 5173/tcp     # pare-feu, sous Linux
   ```
   `--client auto` fait suivre l'IP du PC à chaque démarrage. Pour que l'IP ne change pas pendant la démo, réserver l'adresse dans le routeur (« bail DHCP statique »).

### PC étudiants (chacun)

1. Installer Moodle Client ([README](../README.md#installation)), puis `bash launcher/install-shortcut.sh` sous Linux.
2. Pointer vers le Moodle du PC serveur :
   ```bash
   node launcher/adresse.mjs --moodle http://<IP> --client local --tester
   ```
   Attendre `✓ Moodle répond`. Ne pas copier le `backend/.env` d'un autre PC : le script crée des clés propres à chaque machine.
3. Lancer l'application avec l'icône « Moodle Client » du bureau.

### Téléphone

Se connecter au **même Wi-Fi**, puis ouvrir `http://<IP>:5173`. Certains Wi-Fi publics isolent les appareils entre eux : préférer un routeur ou le partage de connexion d'un PC.

### Vérification rapide

| Test | Où | Résultat attendu |
|---|---|---|
| `node launcher/adresse.mjs --voir` | Chaque PC | La même adresse Moodle partout |
| Ouvrir `http://<IP>` | Téléphone | La page de connexion de Moodle |
| Ouvrir `http://<IP>:5173` | Téléphone | L'accueil de Moodle Client |

## 2. Le déroulé de la démo

Chaque étape indique **qui agit**, **quoi faire** et **ce qu'on doit voir**. Cocher la colonne « OK » au fur et à mesure dans la [grille de résultats](#3-grille-de-résultats).

### Étape 1 : premier lancement et première synchro (10 min)

| Qui | Action | Ce qu'on doit voir |
|---|---|---|
| Alice, Bruno, enseignant | Sur l'écran « Qui se connecte ? », cliquer sur **Nouveau profil**, choisir un mot de passe local, puis saisir les identifiants Moodle | Le profil est créé et la première synchro démarre seule |
| Tous | Regarder la barre de progression | Elle monte jusqu'à 100 % sans jamais reculer |
| Enseignant | Ouvrir **Cours › DEV101** | Sections, PDF, TP 1 et onglet **Forums** |
| Alice | Ouvrir la **Médiathèque** et télécharger le PDF du cours | Le fichier est marqué comme téléchargé. **Paramètres › Stockage** affiche la place prise par le cours |

**À dire :** chaque profil a sa propre base chiffrée sur son PC. Le mot de passe local n'est pas celui de Moodle.

### Étape 2 : Alice travaille hors ligne (15 min)

**Alice coupe le Wi-Fi de son PC.** Le badge de la barre du haut passe à « Hors ligne ».

| Action d'Alice | Ce qu'on doit voir |
|---|---|
| Ouvrir le PDF, aller page 4, fermer, puis le rouvrir | Il rouvre à la page 4, avec le bandeau « Reprise à la page 4 ». Le tableau de bord affiche le bloc **Reprendre** |
| Ajouter une **note personnelle** sur le PDF | La note est enregistrée, et elle ne sera **jamais** envoyée à Moodle |
| Cocher **Terminé** sur le PDF | La progression du cours augmente |
| Ouvrir **TP 1**, écrire une réponse texte, joindre un fichier et **Enregistrer le brouillon** | Le brouillon reste modifiable |
| Cliquer sur **Remettre** | Le devoir est remis localement, en attente d'envoi |
| Dans **Forum de la classe**, répondre à « Bienvenue… » | La réponse s'affiche avec l'étiquette « En attente d'envoi » |
| Créer une nouvelle discussion « Question sur l'exercice 2 » | Même étiquette |
| Ouvrir **Synchronisation** (clic sur le badge) | La liste **En attente d'envoi** contient la case Terminé, la remise, la réponse et la discussion |

**À dire :** sans réseau, rien n'est perdu et rien n'est faussement « réussi ». Le badge indique « 4 modifications en attente ».

### Étape 3 : retour du réseau, envoi automatique (5 min)

**Alice rallume le Wi-Fi, sans cliquer sur rien.**

| Qui | Ce qu'on doit voir |
|---|---|
| Alice | En moins de 15 s, le badge passe par « Synchronisation… », puis indique « Synchronisé ». La liste « En attente d'envoi » se vide. L'**Historique** montre une synchro avec 4 éléments envoyés |
| Enseignant (téléphone, `http://<IP>`, Moodle web) | Sur Moodle, la remise d'Alice est dans TP 1, ses deux messages sont dans le forum, et l'achèvement du PDF est coché |
| Alice | **Journal d'activité** : brouillon enregistré, devoir remis, message du forum, activité terminée, chacune avec son heure. Ce journal reste sur le PC et n'est jamais envoyé |

**À dire :** c'est la synchronisation automatique (PR #57). L'application envoie dès que Moodle répond, avec une attente croissante si Moodle refuse.

### Étape 4 : l'enseignant corrige depuis son téléphone (10 min)

Avant cette étape, **Bruno remet aussi TP 1** (en ligne, pour comparer).

| Action de l'enseignant (Moodle Client sur le téléphone) | Ce qu'on doit voir |
|---|---|
| Toucher **Synchroniser** | Les remises d'Alice et de Bruno arrivent |
| Ouvrir **TP 1**, puis **Corriger les copies (2 à évaluer)** | La copie d'Alice s'ouvre, avec son texte et son fichier |
| Saisir `14,5` et un commentaire, puis **Enregistrer et passer à la suivante** | La copie de Bruno s'ouvre, et la barre indique « 1 / 2 copies évaluées » |
| Saisir `25` | Message : note hors barème, rien n'est enregistré |
| Saisir `12`, puis réutiliser le commentaire proposé sous « Réutiliser un commentaire » | « Toutes les copies sont évaluées » |
| Ouvrir **Forum de la classe** et répondre à la question d'Alice | La réponse part à la synchro suivante, en moins de 15 s |
| Ouvrir **Participants** du cours | L'enseignant voit les emails, contrairement à un étudiant |

**À vérifier sur l'interface :** sur téléphone, le menu passe en tiroir, les tableaux défilent et rien ne déborde. Changer de thème (clair ou sombre) depuis la barre du haut.

### Étape 5 : les étudiants reçoivent les notes et les réponses (5 min)

| Qui | Action | Ce qu'on doit voir |
|---|---|---|
| Alice et Bruno | Cliquer sur **Synchroniser**, ou attendre la synchro complète automatique (au plus 15 min) | Note et commentaire dans TP 1 ; onglet **Notes** du cours mis à jour |
| Alice | Ouvrir sa discussion dans le forum | La réponse de l'enseignant y est, avec un badge « nouveau » |
| Bruno | Ouvrir **Participants** | Seulement les noms et les rôles, sans les emails |

### Étape 6 : un conflit (10 min)

On montre la règle **« l'auteur gagne »** sur une remise de devoir.

1. L'enseignant crée sur Moodle web un devoir « TP 2 », puis les étudiants synchronisent.
2. **Bruno coupe le Wi-Fi** et écrit dans TP 2 un brouillon « version PC ».
3. Pendant ce temps, Bruno se connecte à **Moodle web** depuis un autre appareil et enregistre dans TP 2 un brouillon « version site ».
4. Bruno rallume le Wi-Fi.

**Ce qu'on doit voir :** la remise est à la fois modifiée dans l'application et sur le site, et c'est la « version PC » qui l'emporte. La version de l'étudiant gagne, parce que la remise lui appartient. Pour un contenu de cours ou une note, c'est Moodle qui gagne.

### Étape 7 : une suppression côté Moodle (5 min)

1. Alice coupe le Wi-Fi et commence un brouillon dans **TP 2**.
2. L'enseignant **supprime TP 2** sur Moodle web.
3. Alice rallume le Wi-Fi.

**Ce qu'on doit voir :** TP 2 disparaît chez Bruno. Chez Alice, le devoir est **conservé** avec le message « Le devoir … a été supprimé sur Moodle : votre travail n'a pas pu être envoyé ». Un travail non envoyé n'est jamais effacé.

### Étape 8 : changement d'adresse du serveur (5 min)

Exemple : le PC serveur change de réseau et passe en `192.168.1.25`.

```bash
# PC serveur
sudo node launcher/adresse.mjs --moodle http://192.168.1.25 --moodle-config /chemin/vers/config.php
# chaque PC étudiant
node launcher/adresse.mjs --moodle http://192.168.1.25 --client local --tester --relancer
```

**Ce qu'on doit voir :** sans recréer les profils, la synchro repart, et les fichiers déjà téléchargés s'ouvrent toujours. Sur le téléphone, ouvrir la nouvelle adresse `http://192.168.1.25:5173` (avec `--client auto`, elle est suivie au redémarrage).

### Étape 9 : le reste des nouveautés, en 5 minutes

| Où | Action | Ce qu'on doit voir |
|---|---|---|
| N'importe quelle page | **Ctrl+K**, puis taper « TP » | Recherche dans les cours, les devoirs, les fichiers et les pages |
| Page **Devoirs** (étudiant) | **Ajouter à mon calendrier** | Fichier `echeances-moodle.ics`, que le téléphone ou Google Agenda peut importer |
| **Paramètres › Rappels** | **Envoyer un rappel de test** | Un rappel avec le bouton « Ouvrir » (la veille et 2 h avant une échéance) |
| **Paramètres › Stockage** | **Libérer** sur DEV101 | La place libérée est affichée ; la copie rendue d'Alice est protégée |
| Barre du haut | Changer la langue (FR / EN) et le thème | Toute l'interface suit |
| Écran de connexion | Saisir 5 mauvais mots de passe | Le profil est bloqué pendant 15 min. Le **Journal d'activité** garde les essais |
| **Profil** | Changer la photo et le nom | La photo s'affiche dans la barre et sur « Qui se connecte ? » ; le nom part sur Moodle à la synchro |

## 3. Grille de résultats

| # | Vérification | Appareil | OK |
|---|---|---|---|
| 1 | Première synchro complète, barre qui ne recule pas | Tous | ☐ |
| 2 | PDF rouvert à la bonne page hors ligne | PC Alice | ☐ |
| 3 | 4 éléments « en attente » listés hors ligne | PC Alice | ☐ |
| 4 | Envoi automatique dans les 15 s au retour du Wi-Fi | PC Alice | ☐ |
| 5 | Remise, messages du forum et achèvement visibles sur Moodle web | Téléphone | ☐ |
| 6 | Journal d'activité complet | PC Alice | ☐ |
| 7 | Correction en série : passage à la copie suivante, note hors barème refusée | Téléphone | ☐ |
| 8 | Notes, commentaires et réponse du forum reçus | PC Alice et Bruno | ☐ |
| 9 | Emails des participants cachés aux étudiants | PC Bruno | ☐ |
| 10 | Conflit : la version de l'étudiant gagne | PC Bruno | ☐ |
| 11 | Devoir supprimé : travail non envoyé conservé, avec un message | PC Alice | ☐ |
| 12 | Changement d'adresse sans recréer les profils | Tous | ☐ |
| 13 | Interface lisible sur téléphone, thèmes et langues | Téléphone | ☐ |

Noter pour chaque échec : l'appareil, l'heure, le message affiché et l'entrée de **Synchronisation › Historique › Détails**.

## 4. Dépannage pendant la démo

| Symptôme | Cause probable | Que faire |
|---|---|---|
| `--tester` : `ne répond pas` | Pare-feu, mauvaise IP, Wi-Fi qui isole les appareils | `sudo ufw allow 80/tcp`, vérifier `hostname -I`, changer de réseau |
| Le téléphone n'ouvre pas `:5173` | Port fermé ou `--client local` sur le PC serveur | `sudo ufw allow 5173/tcp`, puis `--client auto --relancer` |
| Le forum reste vide après la synchro | Service `moodle` incomplet, ou forum d'annonces vide | `php public/local/offline_sync/cli/setup_service.php`, puis resynchroniser |
| « Session Moodle expirée » | Token révoqué ou mot de passe Moodle changé | Se reconnecter : le badge le propose |
| Création de cours ou changement de nom refusés | Plugin absent ou pas à jour | Réinstaller `offline_sync.zip` (version 2027010200 ou plus) |
| La synchro ne part pas toute seule | `AUTO_SYNC=false` dans `backend/.env` | Retirer la ligne et redémarrer |

Voir aussi [RESEAU_LOCAL.md](RESEAU_LOCAL.md) pour les adresses et [FONCTIONNALITES.md](FONCTIONNALITES.md) pour le détail de chaque fonctionnalité.
