<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('GET');
$user = require_auth();

$stmt = db()->prepare(
    "SELECT l.id_laporan, l.jenis_laporan, l.nama_barang, l.lokasi, l.tanggal_kejadian,
            l.status, l.foto_url, l.id_kategori, k.nama_kategori, l.dibuat_pada,
            l.is_disembunyikan, l.is_diarsipkan,
            (SELECT COUNT(*) FROM klaim c
              WHERE c.id_laporan = l.id_laporan AND c.status_klaim = 'menunggu') AS klaim_menunggu,
            (SELECT COUNT(*) FROM laporan_barang t
              WHERE t.id_laporan_terkait = l.id_laporan AND t.jenis_laporan = 'temuan'
                AND " . sql_tampil_publik('t') . ") AS temuan_terkait,
            EXISTS (SELECT 1 FROM pelaporan_penyalahgunaan p
              WHERE p.id_laporan_target = l.id_laporan AND p.status = 'menunggu') AS sedang_dilaporkan
     FROM laporan_barang l
     JOIN kategori k ON k.id_kategori = l.id_kategori
     WHERE l.id_user = ?
     ORDER BY l.dibuat_pada DESC, l.id_laporan DESC
     LIMIT 100"
);
$stmt->execute([$user['id_user']]);

$data = array_map(static function (array $r): array {
    $bisa = laporan_boleh_diubah($r);
    return [
        'id_laporan'            => (int) $r['id_laporan'],
        'jenis_laporan'         => $r['jenis_laporan'],
        'nama_barang'           => $r['nama_barang'],
        'lokasi'                => $r['lokasi'],
        'tanggal_kejadian'      => $r['tanggal_kejadian'],
        'status'                => $r['status'],
        'foto_url'              => $r['foto_url'] ?: null,
        'id_kategori'           => (int) $r['id_kategori'],
        'nama_kategori'         => $r['nama_kategori'],
        'dibuat_pada'           => $r['dibuat_pada'],
        'is_disembunyikan'      => (int) $r['is_disembunyikan'] === 1,
        'is_diarsipkan'         => (int) $r['is_diarsipkan'] === 1,
        'jumlah_klaim_menunggu' => (int) $r['klaim_menunggu'],
        'jumlah_temuan_terkait' => $r['jenis_laporan'] === 'hilang' ? (int) $r['temuan_terkait'] : 0,
        'bisa_diubah'           => $bisa,
        'bisa_dihapus'          => $bisa,
        'sedang_dilaporkan'     => (bool) $r['sedang_dilaporkan'],
        'status_aksi'           => laporan_status_aksi($r, (int) $r['klaim_menunggu']),
    ];
}, $stmt->fetchAll());

json_ok($data);
