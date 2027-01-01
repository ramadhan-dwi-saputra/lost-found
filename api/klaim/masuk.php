<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/klaim.php';

require_method('GET');
$user = require_auth();

$stmt = db()->prepare(
    "SELECT k.id_klaim, k.id_laporan, l.nama_barang, u.nama AS nama_pengklaim, u.no_wa AS no_wa_lawan, u.status_akun AS status_lawan,
            k.deskripsi_klaim, k.status_klaim, k.alasan_penolakan, k.dibuat_pada, k.diputuskan_pada,
            l.is_diarsipkan, l.is_disembunyikan
     FROM klaim k
     JOIN laporan_barang l ON l.id_laporan = k.id_laporan
     JOIN `user` u ON u.id_user = k.id_pengklaim
     WHERE l.id_user = ? AND l.jenis_laporan = 'temuan'
     ORDER BY (k.status_klaim = 'menunggu') DESC, k.dibuat_pada DESC, k.id_klaim DESC
     LIMIT " . KLAIM_LIST_MAX
);
$stmt->execute([$user['id_user']]);

$data = [];
foreach ($stmt->fetchAll() as $r) {
    $diarsip = (int) $r['is_diarsipkan'] === 1;
    $sembunyi = (int) $r['is_disembunyikan'] === 1;
    $lawanAktif = $r['status_lawan'] === 'aktif';
    [$kontakStatus, $noWa] = klaim_kontak($r['status_klaim'], $diarsip, $sembunyi || !$lawanAktif, $r['no_wa_lawan']);
    $data[] = [
        'id_klaim'         => (int) $r['id_klaim'],
        'id_laporan'       => (int) $r['id_laporan'],
        'nama_barang'      => $r['nama_barang'],
        'nama_pengklaim'   => $r['nama_pengklaim'],
        'deskripsi_klaim'  => $r['deskripsi_klaim'],
        'bukti_url'        => 'klaim/bukti.php?id_klaim=' . (int) $r['id_klaim'],
        'status_klaim'     => $r['status_klaim'],
        'alasan_penolakan' => $r['alasan_penolakan'],
        'dibuat_pada'      => $r['dibuat_pada'],
        'diputuskan_pada'  => $r['diputuskan_pada'],
        'bisa_diputuskan'  => klaim_bisa_diputuskan($r['status_klaim'], $sembunyi),
        'bisa_diterima'    => klaim_bisa_diterima($r['status_klaim'], $sembunyi, $lawanAktif),
        'kontak_status'    => $kontakStatus,
        'no_wa_pengklaim'  => $noWa,
    ];
}

json_ok($data, 'Daftar klaim masuk.');
