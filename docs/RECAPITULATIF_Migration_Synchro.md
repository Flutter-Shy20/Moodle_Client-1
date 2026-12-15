# Récapitulatif — Migration TypeScript et synchronisation Moodle

**Auteur :** Daniel Kiki
**Périmètre :** migration du backend en TypeScript et fiabilisation de la synchronisation avec Moodle.

Ce document explique **quels problèmes il y avait**, **comment on les a trouvés**, **pourquoi ils arrivaient** et **comment on les a résolus**. Le détail technique (fichiers, commits, commandes) est dans [RAPPORT_DanielKiki.md](RAPPORT_DanielKiki.md).

---

## 1. Le point de départ

Moodle Client permet de travailler **sans connexion** :
- un étudiant consulte ses cours, prépare et remet ses devoirs ;
- un enseignant crée des cours, ajoute des activités et corrige les copies.

Tout cela est d'abord enregistré sur l'ordinateur. La **synchronisation** est le moment où l'application échange ces données avec le serveur Moodle : elle envoie ce qui a été fait hors ligne, puis récupère ce qui a changé sur Moodle.

Au départ, il y avait deux problèmes :

1. **Un backend difficile à faire évoluer sans casser.** Il était écrit en JavaScript, qui ne vérifie rien avant l'exécution. Une donnée mal lue (par exemple une note absente) ne se voyait qu'au moment où l'application tournait, parfois devant l'utilisateur.
2. **Une synchronisation à laquelle on ne pouvait pas se fier.** Le constat de départ : « des modifications faites dans l'application n'arrivent pas sur Moodle ». Mais on ne savait ni lesquelles, ni pourquoi, et l'application affichait quand même « Synchronisation terminée avec succès ».

Si la synchronisation se trompe, les conséquences sont directes : un étudiant croit avoir rendu un devoir qui n'est jamais arrivé, un enseignant ne voit pas le cours qu'il vient de créer.

---

## 2. La migration du backend en TypeScript

### Ce que c'est

Le backend est la partie de l'application qui gère les données et dialogue avec Moodle. TypeScript est une version de JavaScript où chaque donnée a un **type** déclaré : un nombre, un texte, une liste de devoirs, la réponse attendue de Moodle… Un outil vérifie ensuite tout le code et signale chaque endroit où une donnée est mal utilisée, **avant de lancer l'application**.

### Comment on s'y est pris

La migration s'est faite **par couches**, de la base vers le haut. Chaque étape devait passer la vérification complète avant de passer à la suivante :

1. **Mise en place** : configuration de TypeScript en mode **strict** (le plus exigeant) et ajout des commandes pour vérifier, compiler et lancer le projet.
2. **Les fondations** : configuration, outils communs, contrôles d'accès et validation des données reçues.
3. **Le cœur de l'API** : les routes, la logique métier (cours, devoirs, notes, calendrier…) et le serveur.
4. **Le moteur de synchronisation** et les scripts, la partie la plus sensible.

Deux règles ont guidé tout le travail :
- **Ne rien changer pour l'utilisateur.** Les routes, les paramètres et les réponses de l'API sont restés identiques. Le frontend n'a pas eu besoin d'une seule modification.
- **Décrire précisément ce que Moodle renvoie.** La forme de chaque réponse de Moodle a été écrite noir sur blanc, pour que le code ne puisse plus la lire de travers.

### Ce que ça a apporté

- Environ 70 fichiers convertis, plus aucun fichier JavaScript utilisé.
- En reprenant chaque fichier, **9 bugs** ont été trouvés et corrigés. Exemple : une note vide venue de Moodle devenait une valeur invalide, qui faisait échouer l'enregistrement de **toutes** les notes du cours.
- Les mises à jour de la base de données s'appliquent maintenant toutes seules au démarrage. Avant, il fallait les lancer à la main, sinon l'application plantait.
- Pour l'équipe : une erreur est signalée tout de suite, au lieu d'apparaître plus tard comme un bug.

---

## 3. Comment fonctionne la synchronisation

Il faut d'abord comprendre ce mécanisme pour suivre la suite.

Chaque élément enregistré dans l'application (un devoir, une remise, un événement, une note…) porte un **état** :
- **synchronisé** : il est identique sur l'ordinateur et sur Moodle ;
- **à envoyer** : il a été créé ou modifié hors ligne et n'est pas encore sur Moodle.

Une synchronisation se déroule toujours dans le même ordre :

1. **Vérification** : l'application vérifie que Moodle répond et que l'utilisateur est bien connecté.
2. **Envoi** : tout ce qui est « à envoyer » part vers Moodle. Un élément ne repasse à « synchronisé » que lorsque Moodle a confirmé l'avoir reçu.
3. **Récupération** : l'application récupère ce qui a changé sur Moodle depuis la dernière synchronisation.

Si la connexion coupe au milieu, rien n'est perdu : ce qui n'est pas parti reste « à envoyer » et repartira à la synchronisation suivante.

**Les conflits.** Un conflit arrive quand le même élément a été modifié à la fois dans l'application et sur le site Moodle. La règle est simple : **c'est l'auteur qui gagne.** Pour une remise de devoir, l'auteur est l'étudiant : sa version l'emporte. Pour les contenus de cours venus de Moodle, c'est Moodle qui l'emporte.

---

## 4. La méthode pour la synchronisation

Le constat de départ était trop vague pour être corrigé directement. On a donc suivi la même démarche pour chaque problème, en quatre temps.

### Étape 1 — Reproduire, une action à la fois

On a installé un **vrai serveur Moodle** en local, avec trois comptes : un enseignant et deux étudiants. Puis chaque action de l'application a été testée **séparément**, de bout en bout :

1. faire l'action dans l'application (par exemple, remettre un devoir) ;
2. lancer une synchronisation ;
3. vérifier **sur Moodle** que le résultat est bien là ;
4. faire aussi le chemin inverse : modifier sur Moodle, puis vérifier dans l'application.

Avant chaque série de tests, les données locales ont été sauvegardées, pour pouvoir revenir en arrière.

### Étape 2 — Trouver la cause

Quand une action échouait, on regardait trois choses : ce que l'application avait envoyé, ce que Moodle avait répondu, et ce qui était enregistré des deux côtés. C'est souvent là qu'on a découvert que l'erreur existait bien, mais que **personne ne l'affichait**.

### Étape 3 — Corriger à la source

On a toujours cherché la correction qui respecte le fonctionnement normal de Moodle, plutôt qu'un contournement. Quand Moodle réservait une action aux administrateurs, on n'a pas donné plus de droits aux utilisateurs : on a reproduit exactement ce que fait le site Moodle lui-même.

### Étape 4 — Re-tester en conditions réelles

Chaque correction a été vérifiée en refaisant le test de l'étape 1, et dans des conditions réalistes. Par exemple, pour l'inscription des enseignants, on a testé avec un compte qui n'avait **que** les droits d'un enseignant ordinaire, pas ceux d'un gestionnaire.

### Le résultat des tests

**15 actions testées : 9 fonctionnaient déjà, 6 étaient cassées.** La plupart des 6 échouaient **sans aucun message d'erreur**.

| Action testée | Résultat au départ |
|---|---|
| Créer un événement dans le calendrier | Fonctionnait |
| Modifier puis supprimer un événement | Fonctionnait |
| Ajouter un lien dans un cours | Fonctionnait |
| Ajouter une ressource, un dossier avec fichiers, un devoir avec pièce jointe | Fonctionnait |
| Créer un nouveau cours avec ses sections | Fonctionnait |
| Remettre un devoir avec un fichier | Fonctionnait |
| Remettre un devoir avec une réponse texte, puis récupérer la note | Fonctionnait |
| Noter une copie avec un commentaire | Fonctionnait |
| Même copie modifiée dans l'application et sur le site (conflit) | Fonctionnait |
| Modifier son nom dans son profil | **Cassé** |
| Créer un cours en tant qu'enseignant ordinaire | **Cassé** |
| Créer un devoir et le faire remettre par un étudiant | **Cassé** |
| Enregistrer un brouillon sans le remettre | **Cassé** |
| Supprimer un élément sur Moodle | **Cassé** |
| Suivre la barre de progression | **Cassé** |

---

## 5. Les problèmes, leurs causes et leurs solutions

### 5.1 Un « succès » affiché alors que l'envoi avait échoué

- **Le problème :** quand un élément ne pouvait pas être envoyé à Moodle, l'application affichait quand même « Synchronisation terminée avec succès ». L'étudiant pensait avoir rendu son devoir et ne vérifiait plus.
- **La cause :** l'erreur était bien détectée en interne, mais elle n'était transmise nulle part : ni à l'écran, ni dans l'historique des synchronisations.
- **Ce qu'on a fait :** le moteur de synchronisation garde maintenant la liste des éléments non envoyés, avec la raison. Cette liste est enregistrée dans l'historique et transmise à l'application, qui affiche un avertissement : « X modification(s) non envoyée(s) à Moodle ».
- **Résultat vérifié :** sur un envoi qui échouait réellement (le changement de nom, avant sa correction), l'erreur est arrivée jusqu'à l'application et dans l'historique, et l'élément est reparti à la synchronisation suivante.

C'est la correction la plus importante : **un faux « succès » est pire qu'une erreur**, parce qu'il empêche l'utilisateur de réagir. C'est aussi grâce à elle que les autres problèmes sont devenus visibles.

### 5.2 Le changement de nom n'arrivait jamais sur Moodle

- **Le problème :** quand un étudiant ou un enseignant modifiait son nom, Moodle ne recevait jamais la modification.
- **La cause :** l'application utilisait une fonction de Moodle qui sert à modifier **n'importe quel** utilisateur. Moodle la réserve logiquement aux administrateurs, et la refusait donc à tous les autres.
- **Ce qu'on a fait :** on a ajouté à notre petite extension Moodle une fonction qui permet de modifier **uniquement son propre nom**, avec le même droit que sur le site (« modifier son propre profil »).
- **Résultat vérifié :** le nouveau nom apparaît sur Moodle après la synchronisation.

### 5.3 L'enseignant n'avait pas accès au cours qu'il venait de créer

- **Le problème :** un enseignant qui créait un cours depuis l'application ne pouvait pas y accéder, sauf s'il avait des droits de gestionnaire de la plateforme.
- **La cause :** en deux temps. La fonction de Moodle qui crée un cours n'inscrit pas son créateur, alors que le site, lui, le fait automatiquement. L'application essayait ensuite de l'inscrire avec une fonction réservée aux gestionnaires, qui échouait sans rien dire. Le problème ne se voyait pas en test, parce que le compte enseignant de test avait des droits de gestionnaire.
- **Ce qu'on a fait :** une fonction de l'extension crée le cours **exactement comme le fait Moodle**, puis inscrit le créateur selon **la même règle que le site**. Aucun droit supplémentaire n'est accordé.
- **Résultat vérifié :** avec un compte enseignant ordinaire, le créateur est inscrit comme enseignant du cours, et les sections portent les noms choisis dans l'application.

### 5.4 Les devoirs créés depuis l'application étaient inutilisables

- **Le problème :** les étudiants ne pouvaient rien remettre (ni texte, ni fichier) sur un devoir créé depuis l'application, et le commentaire de correction de l'enseignant était ignoré.
- **La cause :** lors de la création du devoir, l'application n'indiquait pas à Moodle quels types de remise activer. Moodle créait donc un devoir sans aucune remise possible.
- **Ce qu'on a fait :** l'application transmet maintenant les types de remise demandés pour le devoir (texte, fichier, nombre de fichiers), et active le commentaire de correction.
- **Résultat vérifié :** sur un nouveau devoir, un étudiant remet un texte et un fichier, l'enseignant note avec un commentaire, et l'étudiant récupère sa note et le commentaire.

### 5.5 Un brouillon était considéré comme rendu

- **Le problème :** un étudiant qui enregistrait un simple brouillon le voyait verrouillé à la synchronisation suivante, comme s'il l'avait remis.
- **La cause :** les devoirs étaient créés avec une option qui dit à Moodle « tout enregistrement vaut remise ». L'application, elle, fonctionne en deux temps (brouillon, puis « Remettre »). Moodle marquait donc le brouillon comme remis, et l'application bloquait la copie.
- **Ce qu'on a fait :** les devoirs sont maintenant créés avec la même logique que l'application : l'étudiant doit cliquer sur « Remettre ».
- **Résultat vérifié :** le brouillon reste un brouillon sur Moodle et reste modifiable dans l'application.

### 5.6 Ce qui était supprimé sur Moodle restait dans l'application

- **Le problème :** un événement, une activité ou une note supprimés sur Moodle restaient dans l'application pour toujours.
- **La cause :** la récupération ajoutait et mettait à jour les éléments, mais ne gérait **aucune** suppression.
- **Ce qu'on a fait :** à chaque synchronisation, l'application compare ce qu'elle a avec ce que Moodle renvoie. Ce qui a disparu de Moodle est supprimé de l'application, fichiers compris. Les données étant liées entre elles (un devoir, ses remises, leurs fichiers), tout est supprimé ensemble, d'un seul bloc.
- **Une sécurité :** si un étudiant a un travail pas encore envoyé dans un devoir supprimé, ce travail n'est **jamais effacé**. Il voit un message clair : « Le devoir … a été supprimé sur Moodle : votre travail n'a pas pu être envoyé (il reste enregistré dans le client) ».
- **Résultat vérifié :** les éléments supprimés disparaissent pour les trois comptes. Le devoir qui contenait un brouillon non envoyé est conservé, avec le message.

### 5.7 Les notes d'un même devoir s'écrasaient entre élèves

- **Le problème :** l'enseignant ne voyait qu'une seule note par devoir, au lieu d'une par élève.
- **La cause :** les notes étaient enregistrées par devoir seulement. Chaque élève récupéré écrasait la note du précédent.
- **Ce qu'on a fait :** chaque note est maintenant enregistrée pour un devoir **et** un élève. L'onglet **Notes** d'un cours affiche un vrai carnet de notes : un tableau élèves × devoirs pour l'enseignant, et la note totale avec le détail pour l'étudiant.
- **Résultat vérifié :** chaque élève a sa note, et le carnet de l'enseignant est complet.

### 5.8 La barre de progression reculait

- **Le problème :** pendant une synchronisation, la barre montait à 20 %, puis redescendait à 5 %, ce qui ressemblait à un bug.
- **La cause :** la phase d'envoi recommençait son compte à 5 %, sans tenir compte de la phase de vérification déjà faite.
- **Ce qu'on a fait :** chaque phase reprend là où la précédente s'est arrêtée.
- **Résultat vérifié :** la barre monte sans jamais reculer jusqu'à 100 %.

---

## 6. Ce qui reste à faire

| Point | Pourquoi ce n'est pas encore fait |
|---|---|
| Un cours supprimé sur Moodle, ou dont l'utilisateur est désinscrit, reste dans l'application | Le supprimer effacerait aussi les remises et fichiers locaux de l'étudiant. Il faut d'abord décider quoi en faire. |
| L'extension Moodle doit être installée sur le serveur | Sans elle, le changement de nom et la création de cours par un enseignant ordinaire ne fonctionnent pas. L'application le signale à l'utilisateur. |
| L'environnement Moodle de test n'est pas dans le dépôt | Les autres membres de l'équipe ne peuvent pas recréer le même Moodle de test en une seule commande. |

---

## 7. Comment le travail est livré

Le travail a été découpé en **4 pull requests**, une par sujet, pour être relu plus facilement. Chacune s'appuyait sur la précédente : elles ont été fusionnées dans `main` **dans cet ordre** :

| Ordre | Sujet |
|---|---|
| 1 | Migration du backend en TypeScript, premiers correctifs, notes par élève |
| 2 | Synchronisation : profil, avertissement en cas d'échec d'envoi |
| 3 | Inscription de l'enseignant au cours qu'il crée |
| 4 | Devoirs, brouillons, suppressions, barre de progression |

Avant la fusion, elles ont été vérifiées : aucun conflit avec la branche principale, et le projet compile entièrement (backend et frontend). Après la fusion, le contenu de `main` est identique à celui de la dernière pull request.
