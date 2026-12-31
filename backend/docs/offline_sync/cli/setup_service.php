<?php
// Prépare (ou répare) le service web de Moodle Client sur ce serveur Moodle.
// Usage, depuis le dossier de Moodle :
//   php local/offline_sync/cli/setup_service.php          (Moodle classique)
//   php public/local/offline_sync/cli/setup_service.php   (Moodle avec dossier public/, ex. 5.x)
define('CLI_SCRIPT', true);

// config.php est à la racine de Moodle : 3 niveaux au-dessus, ou 4 avec le dossier public/
$config = file_exists(__DIR__ . '/../../../config.php') ? __DIR__ . '/../../../config.php' : __DIR__ . '/../../../../config.php';
require($config);
require_once($CFG->libdir . '/clilib.php');
require_once(__DIR__ . '/../locallib.php');

$result = local_offline_sync_setup_service();
purge_all_caches();

cli_writeln($result['created'] ? "Service « moodle » créé." : "Service « moodle » trouvé.");
cli_writeln(count($result['added']) . " fonction(s) ajoutée(s)" . ($result['added'] ? " : " . implode(', ', $result['added']) : '.'));
if ($result['missing']) {
    cli_writeln("Absentes de cette version de Moodle (ignorées) : " . implode(', ', $result['missing']));
}
cli_writeln("Caches purgés. Le service est prêt pour Moodle Client.");
