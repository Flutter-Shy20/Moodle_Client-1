# Travailler à plusieurs ordinateurs sur un réseau local

Exemple : un ordinateur pour l'enseignant, un pour chaque étudiant, sur le même Wi-Fi ou le même routeur. Internet n'est pas nécessaire une fois tout installé.

```
Ordinateur enseignant (192.168.1.10)          Ordinateur étudiant
  Moodle          http://192.168.1.10   ◄───    Moodle Client (ses données restent chez lui)
  Moodle Client   http://localhost:5173         http://localhost:5173
```

Chaque ordinateur a son propre Moodle Client. Il continue de marcher sans réseau, et la synchronisation passe par le Moodle de l'enseignant. **Tout se règle avec un seul script**, sans toucher au code :

```bash
node launcher/adresse.mjs          # pose les questions une par une
```

Il faut Node.js 22.12 ou plus (exigence du backend). Le script marche sous Linux et Windows. Les adresses ci-dessous sont des exemples.

## 1. Ordinateur qui héberge Moodle (celui de l'enseignant, ou un PC serveur)

**Seul cet ordinateur a besoin de la configuration Moodle** : installer le plugin `offline_sync` (`backend/docs/offline_sync.zip`, version 2027010200 ou plus pour la détection rapide des changements) suffit, il crée et complète tout seul le service `moodle` (README, « Configuration du serveur Moodle », étapes 2 et 3). Les téléphones et les autres ordinateurs n'ont que l'application et l'adresse du serveur.

Trouver son adresse sur le réseau : `hostname -I` (Linux) ou `ipconfig` (Windows). Puis :

```bash
# Moodle doit connaître sa nouvelle adresse (adapter le chemin de config.php)
sudo node launcher/adresse.mjs --moodle http://192.168.1.10 --moodle-config /var/www/html/moodle/config.php

# Le client de l'enseignant utilise la même adresse
node launcher/adresse.mjs --moodle http://192.168.1.10 --client local --tester
```

Si Moodle est dans un sous-dossier, il fait partie de l'adresse : `http://192.168.1.10/moodle`.
Si `sudo node` est introuvable (Node installé avec nvm) : `sudo "$(which node)" launcher/adresse.mjs …`.

Le pare-feu doit laisser entrer le port de Moodle. Sous Linux avec ufw : `sudo ufw allow 80/tcp`.

Pour permettre aux autres clients de trouver Moodle automatiquement, activer l'annonce sur le PC serveur :

```bash
node launcher/adresse.mjs --moodle http://192.168.1.10/moodle --annoncer-moodle --tester
```

Le backend répond aux demandes de découverte sur **UDP 43291**. Autoriser ce port sur le pare-feu local du PC serveur. Cette annonce ne transmet que l'adresse Moodle, jamais les identifiants. Le backend doit rester démarré. Pour la désactiver, remettre `LAN_DISCOVERY_ADVERTISE=false` dans `backend/.env`, puis redémarrer l'application.

## 2. Ordinateur de chaque étudiant

Installer Moodle Client (voir le [README](../README.md)), puis :

```bash
node launcher/adresse.mjs --moodle http://192.168.1.10 --client local --tester
```

Avec l'annonce du serveur activée, l'adresse peut être découverte sans la saisir :

```bash
node launcher/adresse.mjs --decouvrir-moodle --client local --tester
```

`✓ Moodle répond` : démarrer l'application, créer son profil, synchroniser. Ne pas copier le `backend/.env` d'un autre ordinateur : le script en crée un avec des clés propres à la machine.

Sans annonce (ou si le Wi-Fi bloque UDP), saisir l'adresse de Moodle comme dans la première commande. Une réservation DHCP pour le PC serveur reste recommandée : la découverte repère l'adresse courante, mais ne rend pas à elle seule une adresse IP dynamique permanente.

## Variante : l'étudiant n'installe rien

L'ordinateur de l'enseignant peut aussi servir l'application aux autres navigateurs :

```bash
node launcher/adresse.mjs --client auto     # puis redémarrer l'application
```

Le script affiche l'adresse à ouvrir sur les autres ordinateurs, par exemple `http://192.168.1.10:5173` (port 5173 à ouvrir dans le pare-feu). Mais dans ce cas, les données des étudiants sont sur l'ordinateur de l'enseignant, et rien ne marche sans lui.

Sur le réseau, l'application est servie dans sa version compilée, jamais par le serveur de développement. Le lanceur Linux s'en charge. Sans lui (Windows), lancer `npm run reseau` dans `frontend/` au lieu de `npm run dev`, qui reste réservé à cet ordinateur.

## Changer d'adresse plus tard

| Besoin | Commande |
|---|---|
| Voir les adresses actuelles | `node launcher/adresse.mjs --voir` |
| Rechercher Moodle sur le réseau | `node launcher/adresse.mjs --decouvrir-moodle --tester` |
| Moodle a changé d'ordinateur ou d'IP | étape 1, puis `--moodle http://nouvelle-adresse` sur chaque ordinateur |
| Ouvrir l'application à une adresse précise | `--client 192.168.1.20` |
| Changer aussi le port | `--client 192.168.1.20:8080` |
| Suivre l'IP de l'ordinateur à chaque démarrage | `--client auto` (avec le lanceur Linux) |
| Revenir à cet ordinateur seulement | `--client local` |
| Appliquer tout de suite (Linux) | ajouter `--relancer` |

Sans `--relancer`, il faut redémarrer l'application. Les fichiers déjà synchronisés suivent la nouvelle adresse. Il doit s'agir du **même** Moodle : pour un autre serveur, il faut recréer les profils.

Pour que l'adresse ne change pas à chaque connexion, réserver l'IP de l'ordinateur enseignant dans le routeur (« bail DHCP statique »).

## Sécurité

- L'API (port 5000) reste fermée au réseau : garder `HOST=false`. Les navigateurs passent par le port de l'application, qui relaie `/api`.
- La découverte demande aussi UDP 43291 vers le PC Moodle. Si le réseau filtre UDP ou isole les appareils Wi-Fi, utiliser l'adresse Moodle explicitement.
- **Dans la variante, la liste des profils est publique** : tout ordinateur du réseau qui ouvre l'application voit le nom, l'identifiant et la dernière connexion de chaque profil de l'ordinateur enseignant, et peut essayer un mot de passe. Les essais sont limités (5 par profil, 20 par ordinateur, puis 15 minutes de blocage). Avec un client par ordinateur (`--client local`), rien de cela n'est visible depuis le réseau.
- Seules l'adresse choisie et `localhost` sont autorisées dans `CORS_ORIGIN` ; l'ancienne adresse est retirée.
- Tout circule en `http`, donc non chiffré, mots de passe compris. À réserver à un réseau de confiance, pas à un Wi-Fi public.
- La découverte UDP n'authentifie pas le serveur : elle ne fait qu'afficher une adresse candidate. L'utilisateur doit vérifier le Moodle choisi et se connecter avec son propre compte.

## Dépannage

| Message de `--tester` | Cause |
|---|---|
| `ne répond pas (ECONNREFUSED / TimeoutError)` | Mauvaise adresse, Moodle arrêté, pare-feu, ou ordinateurs sur deux réseaux différents (certains Wi-Fi isolent les appareils) |
| `son $CFG->wwwroot contient une autre adresse` | Refaire la première commande de l'étape 1 |
| `pas de Moodle à …` | Il manque souvent `/moodle` à la fin |
| `services web ne sont pas activés` | Voir « Configuration du serveur Moodle » dans le README |
