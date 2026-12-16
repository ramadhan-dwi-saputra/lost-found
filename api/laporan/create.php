<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';
require_once __DIR__ . '/../_lib/upload.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$jenis      = trim((string) ($_POST['jenis_laporan'] ?? ''));
$namaBarang = trim((string) ($_POST['nama_barang'] ?? ''));
$idKategori = (int) ($_POST['id_kategori'] ?? 0);
$deskripsi  = trim((string) ($_POST['deskripsi'] ?? ''));
$lokasi     = trim((string) ($_POST['lokasi'] ?? ''));
$tanggal    = trim((string) ($_POST['tanggal_kejadian'] ?? ''));
$terkaitRaw = trim((string) ($_POST['id_laporan_terkait'] ?? ''));

$errors = [];

if (!in_array($jenis, ['hilang', 'temuan'], true)) {
    $errors['jenis_laporan'] = 'Jenis laporan harus hilang atau temuan.';
}

$namaLen = mb_strlen($namaBarang, 'UTF-8');
if ($namaLen < 3 || $namaLen > 100) {
    $errors['nama_barang'] = 'Nama barang harus 3–100 karakter.';
}

$pdo = db();
if ($idKategori <= 0) {
    $errors['id_kategori'] = 'Kategori wajib dipilih.';
} else {
    $katStmt = $pdo->prepare('SELECT 1 FROM kategori WHERE id_kategori = ? LIMIT 1');
    $katStmt->execute([$idKategori]);
    if (!$katStmt->fetchColumn()) {
        $errors['id_kategori'] = 'Kategori tidak valid.';
    }
}

$deskLen = mb_strlen($deskripsi, 'UTF-8');
if ($deskLen < 10 || $deskLen > 1000) {
    $errors['deskripsi'] = 'Deskripsi harus 10–1000 karakter.';
}

$lokLen = mb_strlen($lokasi, 'UTF-8');
if ($lokLen < 3 || $lokLen > 100) {
    $errors['lokasi'] = 'Lokasi harus 3–100 karakter.';
}

$dt = DateTimeImmutable::createFromFormat('Y-m-d', $tanggal);
$validDate = $dt !== false && $dt->format('Y-m-d') === $tanggal;
if (!$validDate) {
    $errors['tanggal_kejadian'] = 'Format tanggal harus YYYY-MM-DD.';
} elseif ($tanggal > date('Y-m-d')) {
    $errors['tanggal_kejadian'] = 'Tanggal kejadian tidak boleh di masa depan.';
}

// Tautan opsional: laporan temuan ini menjawab laporan hilang milik orang lain.
$idTerkait = null;
if ($terkaitRaw !== '') {
    if ($jenis !== 'temuan') {
        $errors['id_laporan_terkait'] = 'Hanya laporan temuan yang dapat ditautkan ke laporan hilang.';
    } elseif (!ctype_digit($terkaitRaw)) {
        $errors['id_laporan_terkait'] = 'Laporan hilang yang dituju tidak valid.';
    } else {
        $tStmt = $pdo->prepare(
            'SELECT id_user, jenis_laporan, status, is_disembunyikan, is_diarsipkan
             FROM laporan_barang WHERE id_laporan = ? LIMIT 1'
        );
        $tStmt->execute([(int) $terkaitRaw]);
        $t = $tStmt->fetch();
        if (!$t || $t['jenis_laporan'] !== 'hilang' || $t['status'] !== 'aktif'
            || (int) $t['is_disembunyikan'] === 1 || (int) $t['is_diarsipkan'] === 1) {
            $errors['id_laporan_terkait'] = 'Laporan hilang yang dituju tidak ditemukan atau sudah tidak aktif.';
        } elseif ((int) $t['id_user'] === $user['id_user']) {
            $errors['id_laporan_terkait'] = 'Anda tidak dapat menautkan ke laporan hilang milik sendiri.';
        } else {
            $idTerkait = (int) $terkaitRaw;
        }
    }
}

if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

// Batas: maks 5 laporan / user / 24 jam
$rateStmt = $pdo->prepare(
    'SELECT COUNT(*) FROM laporan_barang
     WHERE id_user = ? AND dibuat_pada >= DATE_SUB(NOW(), INTERVAL 24 HOUR)'
);
$rateStmt->execute([$user['id_user']]);
if ((int) $rateStmt->fetchColumn() >= LAPORAN_MAX_PER_24H) {
    json_error(429, 'RATE_LIMITED', 'Anda sudah mencapai batas maksimal 5 laporan dalam 24 jam.');
}

// Upload foto jika ada
$fotoUrl = null;
if (isset($_FILES['foto']) && ($_FILES['foto']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE) {
    $filename = handle_image_upload($_FILES['foto'], UPLOAD_LAPORAN_DIR, 'foto');
    $fotoUrl  = 'uploads/laporan/' . $filename;
}

$statusAwal = $jenis === 'hilang' ? 'aktif' : 'tersedia';

$ins = $pdo->prepare(
    'INSERT INTO laporan_barang
     (id_user, id_kategori, id_laporan_terkait, jenis_laporan, nama_barang, deskripsi, lokasi, tanggal_kejadian, foto_url, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
);
$ins->execute([
    $user['id_user'],
    $idKategori,
    $idTerkait,
    $jenis,
    $namaBarang,
    $deskripsi,
    $lokasi,
    $tanggal,
    $fotoUrl,
    $statusAwal,
]);

json_ok(
    ['id_laporan' => (int) $pdo->lastInsertId()],
    'Laporan berhasil dibuat.',
    null,
    201
);
