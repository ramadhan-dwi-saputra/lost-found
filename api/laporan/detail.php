<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('GET');

$idLaporan = (int) ($_GET['id_laporan'] ?? 0);
if ($idLaporan <= 0) {
    json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
}

$pdo  = db();
$stmt = $pdo->prepare(
    'SELECT l.id_laporan, l.id_user, l.jenis_laporan, l.nama_barang, l.deskripsi,
            l.lokasi, l.tanggal_kejadian, l.status, l.foto_url, l.dibuat_pada,
            l.is_disembunyikan, l.is_diarsipkan,
            l.id_kategori, k.nama_kategori,
            u.nama AS pelapor_nama
     FROM laporan_barang l
     JOIN kategori k ON k.id_kategori = l.id_kategori
     JOIN `user` u ON u.id_user = l.id_user
     WHERE l.id_laporan = ?
     LIMIT 1'
);
$stmt->execute([$idLaporan]);
$row = $stmt->fetch();

if (!$row) {
    json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
}

$user     = current_user();
$userId   = $user !== null ? $user['id_user'] : 0;
$isAdmin  = $user !== null && $user['role'] === 'admin';
$isPemilik = $user !== null && $userId === (int) $row['id_user'];

// 404 bila disembunyikan/diarsipkan dan peminta bukan pemilik/admin
if (((int) $row['is_disembunyikan'] === 1 || (int) $row['is_diarsipkan'] === 1) && !$isPemilik && !$isAdmin) {
    json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
}

$sudahKlaim = false;
if ($user !== null) {
    $klaimStmt = $pdo->prepare(
        "SELECT 1 FROM klaim
         WHERE id_laporan = ? AND id_pengklaim = ? AND status_klaim = 'menunggu'
         LIMIT 1"
    );
    $klaimStmt->execute([$idLaporan, $userId]);
    $sudahKlaim = (bool) $klaimStmt->fetchColumn();
}

$bisaKlaim = $user !== null
    && !$isPemilik
    && $row['jenis_laporan'] === 'temuan'
    && $row['status'] === 'tersedia'
    && !$sudahKlaim;

// Dilarang mengirim id_user, NPM, atau email pelapor
json_ok([
    'id_laporan'             => (int) $row['id_laporan'],
    'jenis_laporan'          => $row['jenis_laporan'],
    'nama_barang'            => $row['nama_barang'],
    'lokasi'                 => $row['lokasi'],
    'tanggal_kejadian'       => $row['tanggal_kejadian'],
    'status'                 => $row['status'],
    'foto_url'               => $row['foto_url'] ?: null,
    'id_kategori'            => (int) $row['id_kategori'],
    'nama_kategori'          => $row['nama_kategori'],
    'deskripsi'              => $row['deskripsi'],
    'dibuat_pada'            => $row['dibuat_pada'],
    'pelapor_nama'           => $row['pelapor_nama'],
    'is_pemilik'             => $isPemilik,
    'bisa_klaim'             => $bisaKlaim,
    'sudah_mengajukan_klaim' => $sudahKlaim,
]);
