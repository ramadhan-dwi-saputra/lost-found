<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$idLaporan = (int) ($_POST['id_laporan_target'] ?? 0);
$alasan    = trim((string) ($_POST['alasan'] ?? ''));

$errors = [];
if ($idLaporan <= 0) {
    $errors['id_laporan_target'] = 'Laporan tidak valid.';
}
$len = mb_strlen($alasan, 'UTF-8');
if ($len < 10 || $len > 500) {
    $errors['alasan'] = 'Alasan harus 10–500 karakter.';
}
if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

$pdo = db();
$pdo->beginTransaction();
try {
    // Kunci laporan agar tidak bisa diubah/dihapus pemiliknya di tengah proses.
    $stmt = $pdo->prepare(
        'SELECT l.id_user, (' . sql_tampil_publik('l') . ') AS tampil
         FROM laporan_barang l WHERE l.id_laporan = ? FOR UPDATE'
    );
    $stmt->execute([$idLaporan]);
    $laporan = $stmt->fetch();
    if (!$laporan || !(int) $laporan['tampil']) {
        $pdo->rollBack();
        json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
    }

    $target = (int) $laporan['id_user'];
    if ($target === $user['id_user']) {
        $pdo->rollBack();
        json_error(403, 'FORBIDDEN', 'Anda tidak dapat melaporkan laporan sendiri.');
    }
    $role = $pdo->prepare('SELECT role FROM `user` WHERE id_user = ?');
    $role->execute([$target]);
    if ($role->fetchColumn() === 'admin') {
        $pdo->rollBack();
        json_error(403, 'FORBIDDEN', 'Laporan milik admin tidak dapat dilaporkan.');
    }

    $dup = $pdo->prepare(
        "SELECT 1 FROM pelaporan_penyalahgunaan
         WHERE id_pelapor = ? AND id_laporan_target = ? AND status = 'menunggu' LIMIT 1"
    );
    $dup->execute([$user['id_user'], $idLaporan]);
    if ($dup->fetchColumn()) {
        $pdo->rollBack();
        json_error(409, 'DUPLICATE_REPORT', 'Anda sudah melaporkan laporan ini dan masih menunggu admin.');
    }

    $rate = $pdo->prepare(
        'SELECT COUNT(*) FROM pelaporan_penyalahgunaan
         WHERE id_pelapor = ? AND dibuat_pada >= DATE_SUB(NOW(), INTERVAL 24 HOUR)'
    );
    $rate->execute([$user['id_user']]);
    if ((int) $rate->fetchColumn() >= PELAPORAN_MAX_PER_24H) {
        $pdo->rollBack();
        json_error(429, 'RATE_LIMITED', 'Anda sudah mencapai batas pelaporan dalam 24 jam.');
    }

    $pdo->prepare(
        'INSERT INTO pelaporan_penyalahgunaan (id_pelapor, id_laporan_target, id_user_target, alasan)
         VALUES (?, ?, ?, ?)'
    )->execute([$user['id_user'], $idLaporan, $target, $alasan]);
    $id = (int) $pdo->lastInsertId();
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_ok(['id_pelaporan' => $id], 'Laporan penyalahgunaan terkirim.', null, 201);
