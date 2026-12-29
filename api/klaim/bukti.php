<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/klaim.php';

require_method('GET');
$user = require_auth();

$idKlaim = (int) ($_GET['id_klaim'] ?? 0);
if ($idKlaim <= 0) {
    json_error(404, 'NOT_FOUND', 'Bukti tidak ditemukan.');
}

$stmt = db()->prepare(
    'SELECT k.bukti_url, k.id_pengklaim, l.id_user AS id_penemu
     FROM klaim k JOIN laporan_barang l ON l.id_laporan = k.id_laporan
     WHERE k.id_klaim = ?'
);
$stmt->execute([$idKlaim]);
$row = $stmt->fetch();
if (!$row) {
    json_error(404, 'NOT_FOUND', 'Bukti tidak ditemukan.');
}

$uid = $user['id_user'];
if ($user['role'] !== 'admin' && $uid !== (int) $row['id_pengklaim'] && $uid !== (int) $row['id_penemu']) {
    json_error(403, 'FORBIDDEN', 'Anda tidak berhak melihat bukti ini.');
}

// Nilai dari database tetap divalidasi: hanya nama berkas acak di uploads/klaim/.
if (!preg_match('#^uploads/klaim/([a-f0-9]+\.(?:jpg|png|webp))$#', (string) $row['bukti_url'], $m)) {
    error_log('[LostFound] bukti_url tidak valid pada klaim ' . $idKlaim);
    json_error(404, 'NOT_FOUND', 'Bukti tidak ditemukan.');
}
$path = rtrim(UPLOAD_KLAIM_DIR, '/\\') . '/' . $m[1];
if (!is_file($path)) {
    json_error(404, 'NOT_FOUND', 'Bukti tidak ditemukan.');
}

$mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
if (!is_string($mime) || !isset(ALLOWED_IMAGE_MIMES[$mime])) {
    error_log('[LostFound] MIME bukti tidak diizinkan pada klaim ' . $idKlaim);
    json_error(404, 'NOT_FOUND', 'Bukti tidak ditemukan.');
}

header('Content-Type: ' . $mime);
header('Content-Length: ' . filesize($path));
header('X-Content-Type-Options: nosniff');
header('Cache-Control: private');
header('Content-Disposition: inline');
readfile($path);
exit;
