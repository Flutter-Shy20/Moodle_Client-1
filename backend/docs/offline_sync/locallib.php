<?php
// Configuration automatique du service web utilisé par Moodle Client.
// Appelée à l'installation et à chaque mise à jour du plugin (db/install.php, db/upgrade.php),
// et à la demande par cli/setup_service.php. Ainsi, n'importe quel serveur Moodle sur lequel
// on installe le plugin est prêt pour l'application, sans configuration à la main.

defined('MOODLE_INTERNAL') || die();

/** Nom abrégé du service : valeur de MOODLE_SERVICE dans backend/.env */
const LOCAL_OFFLINE_SYNC_SERVICE = 'moodle';

/**
 * Fonctions appelées par le backend de Moodle Client.
 * À compléter quand le backend appelle une nouvelle fonction (puis augmenter version.php).
 */
function local_offline_sync_required_functions(): array {
    return [
        // Site, cours, inscriptions
        'core_webservice_get_site_info',
        'core_course_get_courses',
        'core_course_get_contents',
        'core_course_get_user_administration_options',
        'core_enrol_get_users_courses',
        'core_enrol_get_enrolled_users',
        'enrol_self_enrol_user',
        'core_update_inplace_editable',
        // Calendrier
        'core_calendar_get_calendar_events',
        'core_calendar_create_calendar_events',
        'core_calendar_delete_calendar_events',
        // Progression
        'core_completion_get_activities_completion_status',
        'core_completion_update_activity_completion_status_manually',
        // Ressources
        'mod_resource_get_resources_by_courses',
        'mod_folder_get_folders_by_courses',
        'mod_url_get_urls_by_courses',
        // Devoirs et notes
        'mod_assign_get_assignments',
        'mod_assign_get_submissions',
        'mod_assign_get_submission_status',
        'mod_assign_save_submission',
        'mod_assign_submit_for_grading',
        'mod_assign_save_grade',
        'gradereport_user_get_grade_items',
        // Forums (les versions « paginated » et « forum_discussion_posts » servent aux anciens Moodle)
        'mod_forum_get_forums_by_courses',
        'mod_forum_get_forum_discussions',
        'mod_forum_get_forum_discussions_paginated',
        'mod_forum_get_discussion_posts',
        'mod_forum_get_forum_discussion_posts',
        'mod_forum_add_discussion',
        'mod_forum_add_discussion_post',
        // Ce plugin
        'local_offline_sync_get_revision',
        'local_offline_sync_create_courses',
        'local_offline_sync_create_module',
        'local_offline_sync_update_own_profile',
    ];
}

/**
 * Crée le service « moodle » s'il n'existe pas, sinon le complète (un service créé à la main
 * avant est réutilisé). Active le service et l'envoi / téléchargement de fichiers, puis ajoute
 * les fonctions manquantes. Ne retire jamais rien.
 *
 * @return array{created: bool, added: string[], missing: string[]} fonctions ajoutées, et absentes de ce Moodle
 */
function local_offline_sync_setup_service(): array {
    global $DB;
    $now = time();

    $service = $DB->get_record('external_services', ['shortname' => LOCAL_OFFLINE_SYNC_SERVICE]);
    $created = false;
    if (!$service) {
        $service = (object) [
            'name' => 'Moodle Client',
            'shortname' => LOCAL_OFFLINE_SYNC_SERVICE,
            'enabled' => 1,
            'requiredcapability' => '',
            'restrictedusers' => 0,
            'component' => null,
            'timecreated' => $now,
            'timemodified' => $now,
            'downloadfiles' => 1,
            'uploadfiles' => 1,
        ];
        $service->id = $DB->insert_record('external_services', $service);
        $created = true;
    } else if (!$service->enabled || !$service->downloadfiles || !$service->uploadfiles) {
        $DB->update_record('external_services', (object) [
            'id' => $service->id, 'enabled' => 1, 'downloadfiles' => 1, 'uploadfiles' => 1, 'timemodified' => $now,
        ]);
    }

    $added = [];
    $missing = [];
    foreach (local_offline_sync_required_functions() as $name) {
        // Les fonctions de ce plugin sont enregistrées juste après l'installation : on les ajoute quand même.
        $own = strpos($name, 'local_offline_sync_') === 0;
        if (!$own && !$DB->record_exists('external_functions', ['name' => $name])) {
            $missing[] = $name; // absente de cette version de Moodle (ex. fonction de repli)
            continue;
        }
        if (!$DB->record_exists('external_services_functions', ['externalserviceid' => $service->id, 'functionname' => $name])) {
            $DB->insert_record('external_services_functions', (object) ['externalserviceid' => $service->id, 'functionname' => $name]);
            $added[] = $name;
        }
    }
    return ['created' => $created, 'added' => $added, 'missing' => $missing];
}
