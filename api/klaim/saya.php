<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/klaim.php';

require_method('GET');
$user = require_auth();

$stmt = db()->prepare(
    'SELECT k.id_klaim, k.id_laporan, l.nama_barang, u.no_wa AS no_wa_lawan, u.status_akun AS status_lawan,
            k.status_klaim, k.alasan_penolakan, k.dibuat_pada, k.diputuskan_pada,
            l.is_diarsipkan, l.is_disembunyikan
     FROM klaim k
     JOIN laporan_barang l ON l.id_laporan = k.id_laporan
     JOIN `user` u ON u.id_user = l.id_user
     WHERE k.id_pengklaim = ?
     ORDER BY k.dibuat_pada DESC, k.id_klaim DESC
     LIMIT ' . KLAIM_LIST_MAX
);
$stmt->execute([$user['id_user']]);

$data = [];
foreach ($stmt->fetchAll() as $r) {
    [$kontakStatus, $noWa] = klaim_kontak(
        $r['status_klaim'],
        (int) $r['is_diarsipkan'] === 1,
        (int) $r['is_disembunyikan'] === 1 || $r['status_lawan'] !== 'aktif',
        $r['no_wa_lawan']
    );
    $data[] = [
        'id_klaim'         => (int) $r['id_klaim'],
        'id_laporan'       => (int) $r['id_laporan'],
        'nama_barang'      => $r['nama_barang'],
        'status_klaim'     => $r['status_klaim'],
        'alasan_penolakan' => $r['alasan_penolakan'],
        'dibuat_pada'      => $r['dibuat_pada'],
        'diputuskan_pada'  => $r['diputuskan_pada'],
        'kontak_status'    => $kontakStatus,
        'no_wa_penemu'     => $noWa,
    ];
}

json_ok($data, 'Daftar klaim saya.');
