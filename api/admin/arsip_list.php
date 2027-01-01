<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('GET');
require_admin();

$q     = trim((string) ($_GET['q'] ?? ''));
$page  = max(1, (int) ($_GET['page'] ?? 1));
$limit = (int) ($_GET['limit'] ?? 12);
$limit = $limit < 1 ? 12 : min($limit, 50);

$where  = 'l.is_diarsipkan = 1';
$params = [];
if ($q !== '') {
    $where   .= ' AND l.nama_barang LIKE ?';
    $params[] = '%' . $q . '%';
}

$pdo   = db();
$count = $pdo->prepare("SELECT COUNT(*) FROM laporan_barang l WHERE $where");
$count->execute($params);
$total = (int) $count->fetchColumn();

$stmt = $pdo->prepare(
    "SELECT l.id_laporan, l.jenis_laporan, l.nama_barang, l.lokasi, l.tanggal_kejadian, l.status,
            l.foto_url, l.id_kategori, k.nama_kategori, l.tanggal_arsip, u.nama AS pelapor_nama
     FROM laporan_barang l
     JOIN kategori k ON k.id_kategori = l.id_kategori
     JOIN `user` u ON u.id_user = l.id_user
     WHERE $where
     ORDER BY l.tanggal_arsip DESC, l.id_laporan DESC
     LIMIT ? OFFSET ?"
);
$stmt->execute(array_merge($params, [$limit, ($page - 1) * $limit]));

$data = array_map(static function (array $r): array {
    $r['id_laporan']  = (int) $r['id_laporan'];
    $r['id_kategori'] = (int) $r['id_kategori'];
    $r['foto_url']    = $r['foto_url'] ?: null;
    return $r;
}, $stmt->fetchAll());

json_ok($data, 'OK', [
    'page' => $page, 'limit' => $limit, 'total' => $total,
    'total_pages' => max(1, (int) ceil($total / $limit)),
]);
