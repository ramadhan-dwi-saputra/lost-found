<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('GET');
$user = require_auth();

$stmt = db()->prepare('SELECT nama, npm, email, no_wa, role FROM `user` WHERE id_user = ? LIMIT 1');
$stmt->execute([$user['id_user']]);
$row = $stmt->fetch();

if (!$row) {
    json_error(404, 'NOT_FOUND', 'Akun tidak ditemukan.');
}

// Hanya data milik sendiri; tidak pernah mengirim hash kata sandi.
json_ok([
    'nama'  => $row['nama'],
    'npm'   => $row['npm'],
    'email' => $row['email'],
    'no_wa' => $row['no_wa'],
    'role'  => $row['role'],
]);
