<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/db.php';
require_once __DIR__ . '/../_lib/response.php';

require_method('GET');

$q          = trim((string) ($_GET['q'] ?? ''));
$jenis      = trim((string) ($_GET['jenis'] ?? ''));
$idKategori = isset($_GET['id_kategori']) && $_GET['id_kategori'] !== '' ? (int) $_GET['id_kategori'] : 0;
$lokasi     = trim((string) ($_GET['lokasi'] ?? ''));
$tanggalDari   = trim((string) ($_GET['tanggal_dari'] ?? ''));
$tanggalSampai = trim((string) ($_GET['tanggal_sampai'] ?? ''));

$page  = max(1, (int) ($_GET['page'] ?? 1));
$limit = (int) ($_GET['limit'] ?? 12);
if ($limit < 1) {
    $limit = 12;
} elseif ($limit > 50) {
    $limit = 50;
}

$where  = ['l.is_disembunyikan = 0', 'l.is_diarsipkan = 0'];
$params = [];

if ($q !== '') {
    $where[]  = '(l.nama_barang LIKE ? OR l.deskripsi LIKE ?)';
    $likeQ    = '%' . $q . '%';
    $params[] = $likeQ;
    $params[] = $likeQ;
}

if (in_array($jenis, ['hilang', 'temuan'], true)) {
    $where[]  = 'l.jenis_laporan = ?';
    $params[] = $jenis;
}

if ($idKategori > 0) {
    $where[]  = 'l.id_kategori = ?';
    $params[] = $idKategori;
}

if ($lokasi !== '') {
    $where[]  = 'l.lokasi LIKE ?';
    $params[] = '%' . $lokasi . '%';
}

$tanggalErrors = [];
$isDate = static function (string $v): bool {
    $d = DateTimeImmutable::createFromFormat('Y-m-d', $v);
    return $d !== false && $d->format('Y-m-d') === $v;
};
if ($tanggalDari !== '' && !$isDate($tanggalDari)) {
    $tanggalErrors['tanggal_dari'] = 'Format tanggal awal harus YYYY-MM-DD.';
}
if ($tanggalSampai !== '' && !$isDate($tanggalSampai)) {
    $tanggalErrors['tanggal_sampai'] = 'Format tanggal akhir harus YYYY-MM-DD.';
}
if ($tanggalErrors === [] && $tanggalDari !== '' && $tanggalSampai !== '' && $tanggalDari > $tanggalSampai) {
    $tanggalErrors['tanggal_sampai'] = 'Tanggal akhir tidak boleh sebelum tanggal awal.';
}
if ($tanggalErrors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $tanggalErrors);
}
if ($tanggalDari !== '') {
    $where[]  = 'l.tanggal_kejadian >= ?';
    $params[] = $tanggalDari;
}
if ($tanggalSampai !== '') {
    $where[]  = 'l.tanggal_kejadian <= ?';
    $params[] = $tanggalSampai;
}

$whereSql = implode(' AND ', $where);
$pdo      = db();

$countStmt = $pdo->prepare("SELECT COUNT(*) FROM laporan_barang l WHERE $whereSql");
$countStmt->execute($params);
$total = (int) $countStmt->fetchColumn();

$offset = ($page - 1) * $limit;
$sql = "SELECT l.id_laporan, l.jenis_laporan, l.nama_barang, l.lokasi,
               l.tanggal_kejadian, l.status, l.foto_url,
               l.id_kategori, k.nama_kategori
        FROM laporan_barang l
        JOIN kategori k ON k.id_kategori = l.id_kategori
        WHERE $whereSql
        ORDER BY l.dibuat_pada DESC, l.id_laporan DESC
        LIMIT ? OFFSET ?";

$listStmt = $pdo->prepare($sql);
$listParams = array_merge($params, [$limit, $offset]);
$listStmt->execute($listParams);

$data = array_map(static fn(array $r): array => [
    'id_laporan'       => (int) $r['id_laporan'],
    'jenis_laporan'    => $r['jenis_laporan'],
    'nama_barang'      => $r['nama_barang'],
    'lokasi'           => $r['lokasi'],
    'tanggal_kejadian' => $r['tanggal_kejadian'],
    'status'           => $r['status'],
    'foto_url'         => $r['foto_url'] ?: null,
    'id_kategori'      => (int) $r['id_kategori'],
    'nama_kategori'    => $r['nama_kategori'],
], $listStmt->fetchAll());

json_ok($data, 'OK', [
    'page'        => $page,
    'limit'       => $limit,
    'total'       => $total,
    'total_pages' => max(1, (int) ceil($total / $limit)),
]);
