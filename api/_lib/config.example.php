<?php
declare(strict_types=1);

// Konfigurasi aplikasi & database.
// Bisa di-override lewat environment variable (berguna untuk local/staging/prod).
date_default_timezone_set('Asia/Jakarta');

define('DB_HOST', getenv('LF_DB_HOST') ?: 'sesuaikan dengan host anda');
define('DB_PORT', getenv('LF_DB_PORT') ?: 'sesuaikan dengan port anda');
define('DB_NAME', getenv('LF_DB_NAME') ?: 'sesuaikan dengan nama database anda');
define('DB_USER', getenv('LF_DB_USER') ?: 'sesuaikan dengan user anda');
define('DB_PASS', getenv('LF_DB_PASS') ?: 'sesuaikan dengan password anda');

define('ROOT_DIR', dirname(__DIR__, 2));
define('UPLOAD_LAPORAN_DIR', ROOT_DIR . '/uploads/laporan');
define('UPLOAD_KLAIM_DIR', ROOT_DIR . '/uploads/klaim');

define('MAX_UPLOAD_BYTES', 2 * 1024 * 1024); // 2 MB
define('ALLOWED_IMAGE_MIMES', [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
]);

define('LOGIN_MAX_ATTEMPTS', 5);
define('LOGIN_WINDOW_MINUTES', 15);
define('LAPORAN_MAX_PER_24H', 5);
