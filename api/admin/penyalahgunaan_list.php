<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('GET');
require_admin();

$status = trim((string) ($_GET['status'] ?? ''));
if ($status !== '' && !in_array($status, ['menunggu', 'ditindaklanjuti', 'ditutup'], true)) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', ['status' => 'Status tidak dikenal.']);
}
$page  = max(1, (int) ($_GET['page'] ?? 1));
$limit = (int) ($_GET['limit'] ?? 20);
$limit = $limit < 1 ? 20 : min($limit, 50);

$where  = $status === '' ? '1 = 1' : 'p.status = ?';
$params = $status === '' ? [] : [$status];

$pdo   = db();
$count = $pdo->prepare("SELECT COUNT(*) FROM pelaporan_penyalahgunaan p WHERE $where");
$count->execute($params);
$total = (int) $count->fetchColumn();

$stmt = $pdo->prepare(
    "SELECT p.id_pelaporan, p.status, p.alasan, p.dibuat_pada, p.ditangani_pada, p.catatan_admin,
            a.nama AS pelapor_nama, p.id_laporan_target, l.nama_barang, l.is_disembunyikan,
            t.nama AS nama_user_target, t.status_akun AS status_akun_target,
            p.tindakan, p.dipulihkan_pada
     FROM pelaporan_penyalahgunaan p
     JOIN `user` a ON a.id_user = p.id_pelapor
     LEFT JOIN laporan_barang l ON l.id_laporan = p.id_laporan_target
     LEFT JOIN `user` t ON t.id_user = p.id_user_target
     WHERE $where
     ORDER BY (p.status = 'menunggu') DESC, p.dibuat_pada DESC, p.id_pelaporan DESC
     LIMIT ? OFFSET ?"
);
$stmt->execute(array_merge($params, [$limit, ($page - 1) * $limit]));

$data = array_map(static function (array $r): array {
    $adaTarget = $r['tindakan'] === 'akun' ? $r['nama_user_target'] !== null : $r['id_laporan_target'] !== null;
    $r['id_pelaporan']      = (int) $r['id_pelaporan'];
    $r['id_laporan_target'] = $r['id_laporan_target'] === null ? null : (int) $r['id_laporan_target'];
    $r['is_disembunyikan']  = (int) $r['is_disembunyikan'] === 1;
    $r['bisa_dipulihkan']   = $r['status'] === 'ditindaklanjuti' && $r['dipulihkan_pada'] === null && $adaTarget;
    return $r;
}, $stmt->fetchAll());

json_ok($data, 'OK', [
    'page' => $page, 'limit' => $limit, 'total' => $total,
    'total_pages' => max(1, (int) ceil($total / $limit)),
]);
