<?php
declare(strict_types=1);

// Matikan tampilan error lebih dulu, sebelum ada yang bisa gagal; catat ke log saja.
ini_set('display_errors', '0');
ini_set('log_errors', '1');

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => false,
        'message' => 'Konfigurasi server belum dibuat. Salin config.example.php menjadi config.php di api/_lib.',
        'code'    => 'SERVER_ERROR',
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
require_once $configFile;

// Nilai bawaan untuk konstanta yang ditambahkan setelah config.php dibuat (config lama tetap berjalan).
defined('KLAIM_MAX_PER_LAPORAN') || define('KLAIM_MAX_PER_LAPORAN', 3);
defined('PELAPORAN_MAX_PER_24H') || define('PELAPORAN_MAX_PER_24H', 10);
