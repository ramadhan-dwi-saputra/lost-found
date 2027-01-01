<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('GET');

$idLaporan = (int) ($_GET['id_laporan'] ?? 0);
if ($idLaporan <= 0) {
    json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
}

$pdo  = db();
$stmt = $pdo->prepare(
    'SELECT l.id_laporan, l.id_user, l.jenis_laporan, l.nama_barang, l.deskripsi,
            l.lokasi, l.tanggal_kejadian, l.status, l.foto_url, l.dibuat_pada,
            l.is_disembunyikan, l.is_diarsipkan, l.id_laporan_terkait,
            l.id_kategori, k.nama_kategori,
            u.nama AS pelapor_nama, u.status_akun AS status_pemilik, u.role AS role_pemilik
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

$tampilPublik = (int) $row['is_disembunyikan'] === 0 && (int) $row['is_diarsipkan'] === 0
    && $row['status_pemilik'] === 'aktif';

// 404 bila tidak tampil publik dan peminta bukan pemilik/admin
if (!$tampilPublik && !$isPemilik && !$isAdmin) {
    json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
}

$sudahKlaim = false;
$jumlahKlaim = 0;
if ($user !== null) {
    $klaimStmt = $pdo->prepare(
        "SELECT COUNT(*) AS total, COALESCE(SUM(status_klaim = 'menunggu'), 0) AS menunggu
         FROM klaim
         WHERE id_laporan = ? AND id_pengklaim = ?"
    );
    $klaimStmt->execute([$idLaporan, $userId]);
    $k = $klaimStmt->fetch();
    $jumlahKlaim = (int) $k['total'];
    $sudahKlaim  = (int) $k['menunggu'] > 0;
}

// Sisa kesempatan klaim hanya relevan bagi pengguna login, bukan pemilik, pada laporan temuan.
$sisaKlaim = null;
if ($user !== null && !$isPemilik && $row['jenis_laporan'] === 'temuan') {
    $sisaKlaim = max(0, KLAIM_MAX_PER_LAPORAN - $jumlahKlaim);
}

$bisaKlaim = $user !== null
    && $tampilPublik
    && !$isPemilik
    && $row['jenis_laporan'] === 'temuan'
    && $row['status'] === 'tersedia'
    && !$sudahKlaim
    && $sisaKlaim > 0;

$sedangDilaporkan = laporan_sedang_dilaporkan($pdo, $idLaporan);
$row['sedang_dilaporkan'] = $sedangDilaporkan;

$sudahMelaporkan = false;
if ($user !== null) {
    $pStmt = $pdo->prepare(
        "SELECT 1 FROM pelaporan_penyalahgunaan
         WHERE id_pelapor = ? AND id_laporan_target = ? AND status = 'menunggu' LIMIT 1"
    );
    $pStmt->execute([$userId, $idLaporan]);
    $sudahMelaporkan = (bool) $pStmt->fetchColumn();
}

// Tombol "Saya menemukan barang ini": login, bukan pemilik, laporan hilang yang masih aktif.
$bisaMenemukan = $user !== null
    && !$isPemilik
    && $row['jenis_laporan'] === 'hilang'
    && $row['status'] === 'aktif'
    && $tampilPublik;

// Laporan temuan yang menjawab laporan hilang tertentu.
$laporanTerkait = null;
if ($row['jenis_laporan'] === 'temuan' && $row['id_laporan_terkait'] !== null) {
    $tStmt = $pdo->prepare(
        'SELECT t.id_laporan, t.nama_barang FROM laporan_barang t
         WHERE t.id_laporan = ? AND ' . sql_tampil_publik('t') . ' LIMIT 1'
    );
    $tStmt->execute([(int) $row['id_laporan_terkait']]);
    $t = $tStmt->fetch();
    if ($t) {
        $laporanTerkait = ['id_laporan' => (int) $t['id_laporan'], 'nama_barang' => $t['nama_barang']];
    }
}

// Daftar barang temuan yang menjawab laporan hilang ini (publik, hanya yang tampil).
$temuanTerkait = [];
if ($row['jenis_laporan'] === 'hilang') {
    $lStmt = $pdo->prepare(
        "SELECT t.id_laporan, t.nama_barang, t.lokasi, t.tanggal_kejadian, t.status, t.foto_url
         FROM laporan_barang t
         WHERE t.id_laporan_terkait = ? AND t.jenis_laporan = 'temuan'
           AND " . sql_tampil_publik('t') . "
         ORDER BY t.dibuat_pada DESC, t.id_laporan DESC
         LIMIT 20"
    );
    $lStmt->execute([$idLaporan]);
    foreach ($lStmt->fetchAll() as $r) {
        $temuanTerkait[] = [
            'id_laporan'       => (int) $r['id_laporan'],
            'nama_barang'      => $r['nama_barang'],
            'lokasi'           => $r['lokasi'],
            'tanggal_kejadian' => $r['tanggal_kejadian'],
            'status'           => $r['status'],
            'foto_url'         => $r['foto_url'] ?: null,
        ];
    }
}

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
    'sisa_kesempatan_klaim'  => $sisaKlaim,
    'bisa_menemukan'         => $bisaMenemukan,
    'bisa_diubah'            => $isPemilik && laporan_boleh_diubah($row),
    'laporan_terkait'        => $laporanTerkait,
    'temuan_terkait'         => $temuanTerkait,
    'bisa_dilaporkan'        => $user !== null && !$isPemilik && $row['role_pemilik'] !== 'admin'
        && $tampilPublik && !$sudahMelaporkan,
    'sudah_melaporkan'       => $sudahMelaporkan,
]);
