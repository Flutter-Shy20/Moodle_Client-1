# Tester la synchronisation avec deux PC

## Matériel et prérequis

- **PC A** : Moodle installé, accessible sur le réseau local et doté du plugin `offline_sync`.
- **PC B** : Moodle Client installé.
- Les deux PC sont sur le même Wi-Fi/routeur. Pour tester sans Internet public, garder le Wi-Fi local actif et couper seulement l'accès WAN du routeur.
- Node.js 22.12 ou plus et les dépendances du projet sont installés sur les PC. L'installation initiale des dépendances peut nécessiter Internet.
- Le routeur ne doit pas isoler les clients Wi-Fi entre eux.

Chaque ordinateur garde ses propres bases et ses propres clés ; **ne pas copier `backend/.env` de PC A vers PC B**.

## 1. Préparer PC A (serveur Moodle)

Remplacer l'adresse et le chemin selon l'installation Moodle :

```bash
node launcher/adresse.mjs --moodle http://192.168.1.10/moodle --annoncer-moodle --tester
sudo node launcher/adresse.mjs --moodle http://192.168.1.10/moodle --moodle-config /var/www/html/moodle/config.php --tester
```

La seconde commande n'est utile que si `$CFG->wwwroot` de Moodle n'est pas déjà cette adresse. Le compte système doit pouvoir modifier `config.php`. Ensuite :

1. Mettre à niveau `backend/docs/offline_sync.zip` dans Moodle, puis terminer la mise à niveau proposée par Moodle.
2. Autoriser le port HTTP/HTTPS de Moodle et **UDP 43291** sur le pare-feu de PC A.
3. Démarrer Moodle Client sur PC A afin que son backend annonce l'URL :

```bash
bash launcher/start-moodle-client.sh
```

Garder le backend démarré pendant le test. Sous Windows, démarrer l'application/backend avec la méthode prévue pour cette installation et autoriser UDP 43291 dans le pare-feu.

## 2. Configurer PC B sans saisir l'adresse

Depuis la racine du dépôt sur PC B :

```bash
node launcher/adresse.mjs --decouvrir-moodle --client local --tester
```

Le résultat attendu est `✓ Moodle répond`. Démarrer ensuite Moodle Client et se connecter avec un compte Moodle autorisé :

```bash
bash launcher/start-moodle-client.sh
```

Si la découverte ne trouve rien, vérifier le pare-feu UDP et l'isolation Wi-Fi. Solution de repli :

```bash
node launcher/adresse.mjs --moodle http://192.168.1.10/moodle --client local --tester
```

Une réservation DHCP pour PC A évite que l'adresse change. L'assistant réseau et les autres variantes sont décrits dans [RESEAU_LOCAL.md](./RESEAU_LOCAL.md).

## 3. Scénarios de test

Noter l'heure de départ, l'utilisateur utilisé, le changement effectué, le délai de visibilité et l'état affiché dans le badge / l'historique de synchronisation.

### A. Découverte automatique

1. Vérifier que PC A annonce Moodle.
2. Sur PC B, exécuter `--decouvrir-moodle --client local --tester`.
3. Vérifier que l'adresse détectée est bien l'adresse LAN (pas `localhost`) et que `✓ Moodle répond` s'affiche.
4. Répéter avec le pare-feu UDP fermé : la découverte doit échouer clairement ; saisir ensuite l'adresse Moodle manuellement et vérifier que le test HTTP fonctionne.

### B. Modification faite sur Moodle par un enseignant

1. Connecter un enseignant sur PC A et un étudiant sur PC B.
2. Sur PC A, modifier le nom ou la description d'un cours, ou modifier une activité du cours.
3. Ne pas cliquer sur « Synchroniser » sur PC B ; laisser son application ouverte.
4. Vérifier que le badge indique une synchronisation, puis que le changement apparaît sur PC B.
5. Attendre la fin effective de la récupération : la détection est vérifiée toutes les 15 secondes par défaut, puis la synchronisation complète prend un délai supplémentaire.

### C. Envoi d'une modification locale

1. Sur PC B, créer une modification locale prise en charge (par exemple un événement calendrier ou un brouillon de devoir).
2. Vérifier que l'élément en attente apparaît dans l'interface de synchronisation.
3. Laisser le réseau actif ; vérifier que l'élément est envoyé à Moodle, puis visible depuis PC A.

### D. Travail hors ligne, sans Internet public

1. Vérifier d'abord que le scénario C fonctionne.
2. Couper l'accès WAN du routeur **sans couper le Wi-Fi local**, puis vérifier que PC A et PC B atteignent toujours Moodle par son adresse locale.
3. Sur PC B, créer une modification locale. Vérifier qu'elle reste en attente et n'est pas présentée comme synchronisée.
4. Rétablir l'accès WAN en le laissant désactivé si Moodle est local ; la synchronisation doit continuer à fonctionner via le LAN.
5. Vérifier sur PC A que la modification est arrivée dans Moodle.

### E. Moodle temporairement indisponible

1. Arrêter Moodle ou bloquer temporairement son port sur PC A.
2. Sur PC B, effectuer une modification locale ; vérifier qu'elle reste en attente et que l'état signale l'indisponibilité.
3. Rétablir Moodle ; vérifier que le client reprend l'envoi et la récupération sans recréer la modification.

### F. Permissions et conflits

1. Se connecter avec deux comptes ayant des rôles différents ; vérifier que chacun ne récupère que les données autorisées par Moodle.
2. Si le cas métier est pris en charge, modifier le même élément hors ligne et sur Moodle avant la reconnexion ; vérifier qu'il n'y a pas d'écrasement silencieux et suivre le flux de résolution de conflit.

## 4. Test sur un seul PC

Quand Moodle et Moodle Client sont sur la même machine, la découverte réseau n'est pas nécessaire :

```bash
node launcher/adresse.mjs --moodle http://localhost/moodle --client local --tester
```

Créer une modification hors ligne, puis la synchroniser tant que Moodle reste accessible localement. `localhost` ne doit pas être utilisé pour annoncer Moodle aux autres PC.

## 5. Résultats automatisés

À exécuter sur Node.js 22.12 ou plus récent :

```bash
cd backend
npm test -- tests/sync/autoSync.test.ts tests/network/lanDiscovery.test.ts
npm run typecheck

cd ../frontend
npm test -- tests/ecrans/syncAuto.test.jsx

cd ..
node --test launcher/lan-discovery.test.mjs
```

Le test matériel à deux PC reste nécessaire : les tests automatisés ne peuvent pas vérifier le routeur, le pare-feu ou la configuration réelle de Moodle.
