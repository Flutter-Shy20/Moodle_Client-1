<?php
namespace local_offline_sync;

defined('MOODLE_INTERNAL') || die();

class observer {
    private static bool $marked = false;

    public static function mark_changed(\core\event\base $event): void {
        if (self::$marked) {
            return;
        }
        self::$marked = true;
        set_config('revision', bin2hex(random_bytes(16)), 'local_offline_sync');
    }
}
