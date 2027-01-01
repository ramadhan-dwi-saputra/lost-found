<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$idKlaim    = (int) ($_POST['id_klaim'] ?? 0);
$keputusan  = trim((string) ($_POST['keputusan'] ?? ''));
$alasan     = trim((string) ($_POST['alasan_penolakan'] ?? ''));

$errors = [];
if ($idKlaim <= 0) {
    $errors['id_klaim'] = 'Klaim tidak valid.';
}
if (!in_array($keputusan, ['diterima', 'ditolak'], true)) {
    $errors['keputusan'] = 'Keputusan harus diterima atau ditolak.';
} elseif ($keputusan === 'ditolak') {
    $len = mb_strlen($alasan, 'UTF-8');
    if ($len < 10 || $len > 300) {
        $errors['alasan_penolakan'] = 'Alasan penolakan harus 10–300 karakter.';
    }
}
if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

$pdo = db();

// Urutan kunci sama dengan klaim/create.php dan laporan/update_status.php: laporan dulu, baru klaim.
$find = $pdo->prepare('SELECT id_laporan FROM klaim WHERE id_klaim = ?');
$find->execute([$idKlaim]);
$idLaporan = $find->fetchColumn();
if ($idLaporan === false) {
    json_error(404, 'NOT_FOUND', 'Klaim tidak ditemukan.');
}
$idLaporan = (int) $idLaporan;

$pdo->beginTransaction();
try {
    $laporan = kunci_laporan_milik($pdo, $idLaporan, $user);

    $stmt = $pdo->prepare('SELECT id_laporan, id_pengklaim, status_klaim FROM klaim WHERE id_klaim = ? FOR UPDATE');
    $stmt->execute([$idKlaim]);
    $klaim = $stmt->fetch();
    if (!$klaim || (int) $klaim['id_laporan'] !== $idLaporan) {
        $pdo->rollBack();
        json_error(404, 'NOT_FOUND', 'Klaim tidak ditemukan.');
    }

    if ((int) $laporan['is_disembunyikan'] === 1) {
        $pdo->rollBack();
        json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sedang disembunyikan admin, klaim belum dapat diputuskan.');
    }
    if ($klaim['status_klaim'] !== 'menunggu' || $laporan['status'] !== 'dalam_proses_klaim') {
        $pdo->rollBack();
        json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Klaim ini sudah diputuskan atau tidak lagi dapat diputuskan.');
    }
    if ($keputusan === 'diterima') {
        $aktif = $pdo->prepare('SELECT status_akun FROM `user` WHERE id_user = ?');
        $aktif->execute([(int) $klaim['id_pengklaim']]);
        if ($aktif->fetchColumn() !== 'aktif') {
            $pdo->rollBack();
            json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Akun pengklaim ditangguhkan. Klaim ini hanya bisa ditolak.');
        }
    }

    $pdo->prepare(
        'UPDATE klaim SET status_klaim = ?, alasan_penolakan = ?, diputuskan_pada = NOW() WHERE id_klaim = ?'
    )->execute([$keputusan, $keputusan === 'ditolak' ? $alasan : null, $idKlaim]);

    if ($keputusan === 'ditolak') {
        $pdo->prepare("UPDATE laporan_barang SET status = 'tersedia' WHERE id_laporan = ?")->execute([$idLaporan]);
    }
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_ok(
    ['id_klaim' => $idKlaim, 'status_klaim' => $keputusan],
    $keputusan === 'diterima' ? 'Klaim diterima.' : 'Klaim ditolak.'
);
