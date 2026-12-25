
# D10 - Sauvegarde et restauration des données

## 1. Objectif

D10 met en place un mécanisme de sauvegarde et de validation de restauration des données locales de Moodle Client.

Les éléments concernés sont :

- La base centrale `master.db`.
- Toutes les bases SQLite des profils enregistrés.
- Le répertoire des médias.
- Les informations permettant d'identifier les clés de chiffrement nécessaires.

La sauvegarde et la restauration de validation sont exécutées manuellement avec le backend arrêté.

## 2. Prérequis

- Node.js installé.
- Dépendances npm installées.
- SQLite CLI disponible.
- Accès en lecture aux bases et aux médias.
- Fichier `.env` configuré.

Vérifier la disponibilité de SQLite :

```bash
sqlite3 --version
```

Le fichier `.env` ne doit jamais être ajouté à Git ni inclus dans une archive de sauvegarde ordinaire.

## 3. Créer une sauvegarde

Arrêter le backend Moodle Client.

Depuis le dossier `backend`, exécuter :

```bash
npm run backup
```

Une sauvegarde est créée dans :

```text
data/backups/manual/
```

Structure d'une sauvegarde :

```text
backup-<timestamp>/
├── databases/
│   ├── master.db
│   └── users/
│       ├── user-001.db
│       └── ...
├── media/
└── manifest.json
```

Les bases SQLite sont copiées à l'aide de SQLite Backup API via la commande `.backup`.

Les médias sont copiés sans déchiffrement.

## 4. Manifeste

Le fichier `manifest.json` contient :

- La version du format.
- La date de création.
- La liste des bases sauvegardées.
- Les chemins d'origine des bases.
- Les tailles des fichiers.
- Les empreintes SHA-256.
- Les identifiants des clés disponibles.
- L'identifiant de la clé active.
- Le mode de gestion de l'ancienne clé des tokens.

Les clés elles-mêmes ne sont jamais écrites dans le manifeste.

## 5. Vérifier une sauvegarde et effectuer une restauration isolée

Exécuter :

```bash
npm run restore:validate -- <chemin-de-la-sauvegarde>
```

Exemple :

```bash
npm run restore:validate -- data/backups/manual/backup-2026-12-26T00-00-00-000Z
```

Le script :

1. Lit le manifeste.
2. Vérifie la configuration des clés.
3. Vérifie les chemins des fichiers.
4. Vérifie les tailles.
5. Vérifie les empreintes SHA-256.
6. Exécute `PRAGMA integrity_check` sur les bases.
7. Copie les données dans un répertoire isolé.
8. Vérifie une nouvelle fois les fichiers restaurés.

Le répertoire de validation est créé dans :

```text
data/backups/restores/
```

Cette opération ne remplace aucune donnée active.

## 6. Protection des clés

Les données chiffrées nécessitent le trousseau original.

Conserver de manière sécurisée :

- `ENCRYPTION_KEYS`.
- `ACTIVE_KEY_ID`.
- `JWT_SECRET`.
- `TOKEN_ENCRYPTION_KEY` si cette ancienne clé est encore utilisée.

Conserver toutes les anciennes clés encore nécessaires à la lecture des données.

Ne jamais inscrire les valeurs secrètes dans le manifeste ou dans Git.

Le manifeste indique uniquement les identifiants de clés nécessaires.

## 7. Vérification de l'intégrité

Chaque base sauvegardée est contrôlée avec :

```sql
PRAGMA integrity_check;
```

Le résultat attendu est :

```text
ok
```

Les fichiers sauvegardés sont également contrôlés avec leur empreinte SHA-256.

## 8. Limites de la restauration

La restauration implémentée est une restauration de validation isolée.

Elle ne réaffecte pas automatiquement les bases restaurées à une instance de production.

La remise en service doit faire l'objet d'une procédure distincte comprenant :

- L'arrêt du backend.
- La conservation des données existantes.
- La vérification des chemins `dbPath`.
- La vérification de la disponibilité des clés.
- La vérification des bases restaurées.
- Le contrôle des permissions des fichiers.

## 9. Conservation externe

Les sauvegardes locales ne protègent pas contre la perte complète du disque ou de la machine.

Il est recommandé de copier périodiquement les sauvegardes vers un support externe sécurisé.

Les secrets nécessaires à la restauration doivent être conservés séparément et protégés.

## 10. Limites techniques connues

Le mode WAL a été activé et vérifié sur les bases existantes.

Le paramètre `busy_timeout` n'est pas configuré explicitement dans l'adaptateur Prisma/libSQL actuel. Son intégration doit être traitée séparément après vérification de la compatibilité avec la version de l'adaptateur utilisée.
