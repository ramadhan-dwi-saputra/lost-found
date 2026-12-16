<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';
require_once __DIR__ . '/../_lib/upload.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$idLaporan      = (int) ($_POST['id_laporan'] ?? 0);
$deskripsiKlaim = trim((string) ($_POST['deskripsi_klaim'] ?? ''));

$errors = [];
if ($idLaporan <= 0) {
    $errors['id_laporan'] = 'Laporan tidak valid.';
}

$deskLen = mb_strlen($deskripsiKlaim, 'UTF-8');
if ($deskLen < 20 || $deskLen > 1000) {
    $errors['deskripsi_klaim'] = 'Deskripsi klaim harus 20–1000 karakter.';
}

if (!isset($_FILES['bukti_klaim']) || ($_FILES['bukti_klaim']['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE) {
    $errors['bukti_klaim'] = 'Bukti klaim wajib diunggah.';
}

if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

$pdo = db();
$pdo->beginTransaction();

try {
    // Kunci baris laporan untuk mencegah race condition klaim ganda
    $stmt = $pdo->prepare(
        'SELECT id_laporan, id_user, jenis_laporan, status, is_disembunyikan, is_diarsipkan
         FROM laporan_barang
         WHERE id_laporan = ?
         FOR UPDATE'
    );
    $stmt->execute([$idLaporan]);
    $laporan = $stmt->fetch();

    if (!$laporan || (int) $laporan['is_disembunyikan'] === 1 || (int) $laporan['is_diarsipkan'] === 1) {
        $pdo->rollBack();
        json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
    }

    if ($laporan['jenis_laporan'] !== 'temuan') {
        $pdo->rollBack();
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
            'id_laporan' => 'Klaim hanya dapat diajukan untuk laporan barang temuan.',
        ]);
    }

    if ((int) $laporan['id_user'] === $user['id_user']) {
        $pdo->rollBack();
        json_error(403, 'FORBIDDEN', 'Anda tidak dapat mengklaim laporan sendiri.');
    }

    if ($laporan['status'] !== 'tersedia') {
        $pdo->rollBack();
        json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sedang dalam proses klaim atau sudah tidak tersedia.');
    }

    $cntStmt = $pdo->prepare('SELECT COUNT(*) FROM klaim WHERE id_laporan = ? AND id_pengklaim = ?');
    $cntStmt->execute([$idLaporan, $user['id_user']]);
    if ((int) $cntStmt->fetchColumn() >= KLAIM_MAX_PER_LAPORAN) {
        $pdo->rollBack();
        json_error(
            403,
            'CLAIM_LIMIT_REACHED',
            'Batas klaim tercapai: Anda sudah mengajukan klaim ' . KLAIM_MAX_PER_LAPORAN . ' kali pada laporan ini.'
        );
    }

    $dupStmt = $pdo->prepare(
        "SELECT 1 FROM klaim
         WHERE id_laporan = ? AND id_pengklaim = ? AND status_klaim = 'menunggu'
         LIMIT 1"
    );
    $dupStmt->execute([$idLaporan, $user['id_user']]);
    if ($dupStmt->fetchColumn()) {
        $pdo->rollBack();
        json_error(409, 'DUPLICATE_CLAIM', 'Anda sudah memiliki klaim aktif pada laporan ini.');
    }

    $filename = handle_image_upload($_FILES['bukti_klaim'], UPLOAD_KLAIM_DIR, 'bukti_klaim');
    $buktiUrl = 'uploads/klaim/' . $filename;

    $ins = $pdo->prepare(
        "INSERT INTO klaim (id_laporan, id_pengklaim, deskripsi_klaim, bukti_url, status_klaim)
         VALUES (?, ?, ?, ?, 'menunggu')"
    );
    $ins->execute([$idLaporan, $user['id_user'], $deskripsiKlaim, $buktiUrl]);
    $idKlaim = (int) $pdo->lastInsertId();

    $upd = $pdo->prepare("UPDATE laporan_barang SET status = 'dalam_proses_klaim' WHERE id_laporan = ?");
    $upd->execute([$idLaporan]);

    $pdo->commit();

    json_ok([
        'id_klaim'     => $idKlaim,
        'status_klaim' => 'menunggu',
    ], 'Klaim berhasil diajukan.', null, 201);
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}
