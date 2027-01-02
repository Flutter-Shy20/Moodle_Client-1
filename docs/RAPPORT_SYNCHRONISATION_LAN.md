# Rapport de synchronisation LAN

## Résultat de ce travail

Le fonctionnement s'appuie toujours sur Moodle comme source commune. Chaque installation conserve ses propres données locales ; les clients ne se copient pas directement leurs bases entre eux.

| Sujet | Avant | Après |
|---|---|---|
| Trouver Moodle sur le réseau | Il fallait connaître et saisir l'adresse Moodle. `--client auto` ne détectait que l'adresse de l'application. | Le PC serveur peut annoncer son URL en UDP ; un poste client peut la rechercher avec `--decouvrir-moodle` ou la sélectionner dans l'assistant interactif. |
| Détecter les changements Moodle | Récupération complète toutes les 15 minutes par défaut. | Le plugin Moodle met à jour une version opaque lors des événements pris en charge ; le backend la vérifie toutes les 15 secondes par défaut et lance une récupération complète si elle change. Le contrôle complet périodique reste en secours. |
| Erreurs de lecture de la file locale | Une erreur de comptage pouvait être interprétée comme « aucune modification ». | L'erreur reste visible dans l'état automatique et empêche de prétendre que la file est vide. |
| Erreur du backend dans l'interface | Le dernier état affiché pouvait rester sans avertissement. | Le badge de synchronisation signale que le backend est inaccessible ou qu'une erreur automatique est présente. |
| Dépendance à Internet | La documentation pouvait laisser penser que l'accès Internet public était toujours nécessaire. | Le message utilisateur indique maintenant que c'est le serveur Moodle qui doit être joignable, pas nécessairement Internet. |

## Conditions de fonctionnement

- **Internet public n'est pas nécessaire pour synchroniser** si Moodle et tous les clients sont sur le même réseau local et que Moodle répond à son adresse LAN.
- Une première installation avec `npm install` peut encore avoir besoin d'Internet pour télécharger les dépendances et les moteurs Prisma. Une installation initiale entièrement hors ligne nécessite un paquet de déploiement préparé à l'avance.
- La découverte LAN exige le backend du PC serveur démarré, `LAN_DISCOVERY_ADVERTISE=true` et le passage d'UDP 43291 sur le réseau local.
- Le plugin Moodle doit être mis à jour en version `2027010200` ou plus récente ; sa mise à niveau ajoute le Web Service de version au service `moodle`.
- Les changements reconnus par les observateurs du plugin déclenchent une récupération en général sous 15 secondes, puis le temps que prend la synchronisation complète. Si le réseau filtre UDP, l'adresse peut être entrée manuellement.
- La synchronisation automatique est attachée à un frontend connecté et actif. Si tous les clients sont fermés, ils ne scrutent pas Moodle ; ils reprendront au prochain lancement.
- Les modifications hors ligne restent locales jusqu'à ce qu'un serveur Moodle soit de nouveau joignable. Un Moodle arrêté ou inaccessible ne peut pas relayer les changements entre les appareils.
- Les événements Moodle enregistrés par d'autres extensions ou des modifications directes de base de données qui ne déclenchent pas les observateurs restent couverts par la synchronisation complète périodique, pas par la détection rapide.
- L'annonce UDP ne transmet que l'URL configurée, sans mot de passe ni jeton. Elle ne prouve pas l'identité de la machine annoncée ; vérifier l'adresse/Moodle sélectionné et se connecter avec son propre compte. Le guide réseau signale également que l'HTTP local n'est pas chiffré.

## Vérifications automatisées

Les tests ciblés couvrent la détection d'une nouvelle version Moodle, le maintien du secours lorsqu'elle échoue, l'affichage des erreurs, et la réponse du service de découverte aux requêtes valides. Ils ne remplacent pas le test réel à deux ordinateurs décrit dans [TESTER_SYNCHRONISATION_DEUX_PC.md](./TESTER_SYNCHRONISATION_DEUX_PC.md).
