<?php
// Mise à jour du plugin : complète le service web à chaque nouvelle version
// (nouvelles fonctions appelées par le backend, par exemple les forums).
defined('MOODLE_INTERNAL') || die();

function xmldb_local_offline_sync_upgrade($oldversion) {
    require_once(__DIR__ . '/../locallib.php');
    if ($oldversion < 2026123100) {
        local_offline_sync_setup_service();
        upgrade_plugin_savepoint(true, 2026123100, 'local', 'offline_sync');
    }
    if ($oldversion < 2027010200) {
        local_offline_sync_setup_service();
        upgrade_plugin_savepoint(true, 2027010200, 'local', 'offline_sync');
    }
    return true;
}
