<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/db.php';
require_once __DIR__ . '/../_lib/response.php';
require_once __DIR__ . '/../_lib/phone.php';

require_method('POST');

$nama     = trim((string) ($_POST['nama'] ?? ''));
$npm      = trim((string) ($_POST['npm'] ?? ''));
$email    = strtolower(trim((string) ($_POST['email'] ?? '')));
$password = (string) ($_POST['password'] ?? '');
$noWa     = normalize_wa((string) ($_POST['no_wa'] ?? ''));

$errors = [];

$namaLen = mb_strlen($nama, 'UTF-8');
if ($namaLen < 3 || $namaLen > 100) {
    $errors['nama'] = 'Nama harus 3–100 karakter.';
}

if (!preg_match('/^\d{8,12}$/', $npm)) {
    $errors['npm'] = 'NPM harus berupa angka 8–12 digit.';
}

if ($noWa === null) {
    $errors['no_wa'] = 'Nomor WhatsApp tidak valid. Contoh: 081234567890.';
}

if ($email === '' || mb_strlen($email, 'UTF-8') > 100 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Format email tidak valid.';
}

if (mb_strlen($password, 'UTF-8') < 8 || !preg_match('/[a-zA-Z]/', $password) || !preg_match('/[0-9]/', $password)) {
    $errors['password'] = 'Kata sandi minimal 8 karakter dan mengandung huruf serta angka.';
}

if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

$pdo = db();

// Cek keunikan NPM & email (case-insensitive)
$stmt = $pdo->prepare('SELECT npm, LOWER(email) AS email FROM `user` WHERE npm = ? OR LOWER(email) = ? LIMIT 2');
$stmt->execute([$npm, $email]);
foreach ($stmt->fetchAll() as $row) {
    if ($row['npm'] === $npm) {
        $errors['npm'] = 'NPM sudah terdaftar.';
    }
    if ($row['email'] === $email) {
        $errors['email'] = 'Email sudah terdaftar.';
    }
}

if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

// Role selalu dipaksa 'mahasiswa' dan status_akun 'aktif' (tidak pernah diterima dari client)
$hash = password_hash($password, PASSWORD_DEFAULT);
$ins = $pdo->prepare(
    "INSERT INTO `user` (nama, npm, email, no_wa, password, role, status_akun)
     VALUES (?, ?, ?, ?, ?, 'mahasiswa', 'aktif')"
);
try {
    $ins->execute([$nama, $npm, $email, $noWa, $hash]);
} catch (PDOException $e) {
    if ($e->getCode() === '23000') {
        $field = str_contains($e->getMessage(), 'uq_user_email') ? 'email' : 'npm';
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
            $field => $field === 'email' ? 'Email sudah terdaftar.' : 'NPM sudah terdaftar.',
        ]);
    }
    throw $e;
}

json_ok(
    ['id_user' => (int) $pdo->lastInsertId()],
    'Akun berhasil dibuat.',
    null,
    201
);
