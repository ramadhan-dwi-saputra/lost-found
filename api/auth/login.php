<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('POST');

$identifier = trim((string) ($_POST['identifier'] ?? ''));
$password   = (string) ($_POST['password'] ?? '');

$errors = [];
if ($identifier === '') {
    $errors['identifier'] = 'NPM atau email wajib diisi.';
}
if ($password === '') {
    $errors['password'] = 'Kata sandi wajib diisi.';
}
if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

check_login_rate_limit($identifier);

$pdo = db();
if (str_contains($identifier, '@')) {
    $stmt = $pdo->prepare('SELECT id_user, nama, password, role, status_akun FROM `user` WHERE LOWER(email) = ? LIMIT 1');
    $stmt->execute([strtolower($identifier)]);
} else {
    $stmt = $pdo->prepare('SELECT id_user, nama, password, role, status_akun FROM `user` WHERE npm = ? LIMIT 1');
    $stmt->execute([$identifier]);
}

$user = $stmt->fetch();

if (!$user || !password_verify($password, $user['password'])) {
    record_login_failure($identifier);
    json_error(401, 'INVALID_CREDENTIALS', 'NPM/email atau kata sandi salah.');
}

if ($user['status_akun'] !== 'aktif') {
    json_error(403, 'ACCOUNT_SUSPENDED', 'Akun Anda sedang ditangguhkan. Hubungi admin.');
}

clear_login_failures($identifier);

start_session_if_needed();
session_regenerate_id(true);
$_SESSION['user_id']    = (int) $user['id_user'];
$_SESSION['csrf_token'] = bin2hex(random_bytes(32));

json_ok([
    'user' => [
        'id_user' => (int) $user['id_user'],
        'nama'    => $user['nama'],
        'role'    => $user['role'],
    ],
    'csrf_token' => $_SESSION['csrf_token'],
], 'Berhasil masuk.');
