<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/db.php';
require_once __DIR__ . '/../_lib/response.php';

require_method('GET');

$stmt = db()->query(
    "SELECT id_kategori, nama_kategori
     FROM kategori
     ORDER BY (nama_kategori = 'Lainnya') ASC, nama_kategori ASC"
);

$rows = array_map(static fn(array $r): array => [
    'id_kategori'   => (int) $r['id_kategori'],
    'nama_kategori' => $r['nama_kategori'],
], $stmt->fetchAll());

json_ok($rows);
