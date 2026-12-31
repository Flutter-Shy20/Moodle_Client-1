<?php
// Installation du plugin : prépare le service web de Moodle Client (voir locallib.php).
defined('MOODLE_INTERNAL') || die();

function xmldb_local_offline_sync_install() {
    require_once(__DIR__ . '/../locallib.php');
    local_offline_sync_setup_service();
    return true;
}
