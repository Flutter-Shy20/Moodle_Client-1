<?php
defined('MOODLE_INTERNAL') || die();

$functions = array(
    'local_offline_sync_get_revision' => array(
        'classname'   => 'local_offline_sync_external',
        'methodname'  => 'get_revision',
        'description' => 'Retourne une version opaque pour détecter les changements Moodle',
        'type'        => 'read',
        'ajax'        => false,
    ),
    'local_offline_sync_create_module' => array(
        'classname'   => 'local_offline_sync_external',
        'methodname'  => 'create_module',
        'description' => 'Crée une activité ou ressource (assign, url, folder, resource)',
        'type'        => 'write',
        'ajax'        => true,
    ),
    'local_offline_sync_update_own_profile' => array(
        'classname'    => 'local_offline_sync_external',
        'methodname'   => 'update_own_profile',
        'description'  => 'Met à jour le prénom et le nom de l\'utilisateur connecté',
        'type'         => 'write',
        'capabilities' => 'moodle/user:editownprofile',
    ),
    'local_offline_sync_create_courses' => array(
        'classname'    => 'local_offline_sync_external',
        'methodname'   => 'create_courses',
        'description'  => 'Crée des cours (comme core_course_create_courses) et y inscrit le créateur',
        'type'         => 'write',
        'capabilities' => 'moodle/course:create',
    )
);