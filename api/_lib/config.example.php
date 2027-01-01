<?php
declare(strict_types=1);

// Konfigurasi aplikasi & database.
// CARA PAKAI: salin file ini menjadi config.php (di folder yang sama)
// Sesuaikan nilainya bila setup Anda berbeda. Nilai awal cocok untuk XAMPP bawaan.
// JANGAN menulis kata sandi asli di file ini: file ini ikut ter-commit ke Git.
// Nilai bisa di-override lewat environment variable (berguna untuk local/staging/prod).
date_default_timezone_set('Asia/Jakarta');

define('DB_HOST', getenv('LF_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('LF_DB_PORT') ?: '3306');          // ganti bila MySQL memakai port lain, mis. 3307
define('DB_NAME', getenv('LF_DB_NAME') ?: 'lostfound');     // nama database hasil import schema.sql
define('DB_USER', getenv('LF_DB_USER') ?: 'root');
define('DB_PASS', getenv('LF_DB_PASS') !== false ? getenv('LF_DB_PASS') : '');  // kosong = bawaan XAMPP

define('ROOT_DIR', dirname(__DIR__, 2));
define('UPLOAD_LAPORAN_DIR', ROOT_DIR . '/uploads/laporan');
define('UPLOAD_KLAIM_DIR', ROOT_DIR . '/uploads/klaim');

define('MAX_UPLOAD_BYTES', 2 * 1024 * 1024); // 2 MB
define('ALLOWED_IMAGE_MIMES', [
    'image/jpeg' => 'jpg',
    'image/png'  => 'png',
    'image/webp' => 'webp',
]);

define('LOGIN_MAX_ATTEMPTS', 5);        // batas gagal login per NPM/email + IP
define('LOGIN_WINDOW_MINUTES', 15);     // dalam rentang menit ini
define('LAPORAN_MAX_PER_24H', 5);       // batas laporan baru per pengguna per 24 jam
define('KLAIM_MAX_PER_LAPORAN', 3);   // batas klaim per pengguna pada satu laporan temuan
define('PELAPORAN_MAX_PER_24H', 10);  // batas pelaporan penyalahgunaan per pengguna per 24 jam
