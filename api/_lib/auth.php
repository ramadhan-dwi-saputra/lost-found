<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/response.php';

/**
 * Memulai sesi PHP dengan konfigurasi cookie aman (HttpOnly, SameSite=Lax).
 */
function start_session_if_needed(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }

    $isHttps = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => $isHttps,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    session_start();
}

/**
 * Mengambil atau membuat CSRF token pada sesi aktif.
 */
function ensure_csrf_token(): string
{
    start_session_if_needed();
    if (empty($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf_token'];
}

/**
 * Memverifikasi header X-CSRF-Token terhadap $_SESSION['csrf_token'].
 */
function verify_csrf(): void
{
    start_session_if_needed();
    $headerToken = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $sessionToken = $_SESSION['csrf_token'] ?? '';

    if ($headerToken === '' || $sessionToken === '' || !hash_equals($sessionToken, $headerToken)) {
        json_error(403, 'CSRF_INVALID', 'Token CSRF tidak valid atau tidak ada.');
    }
}

/**
 * Mengembalikan data publik user yang sedang login (atau null jika tamu / akun ditangguhkan).
 */
function current_user(): ?array
{
    start_session_if_needed();
    $userId = $_SESSION['user_id'] ?? null;
    if (!$userId) {
        return null;
    }

    $stmt = db()->prepare('SELECT id_user, nama, role, status_akun FROM `user` WHERE id_user = ? LIMIT 1');
    $stmt->execute([(int) $userId]);
    $user = $stmt->fetch();

    if (!$user || $user['status_akun'] !== 'aktif') {
        destroy_auth_session();
        return null;
    }

    return [
        'id_user' => (int) $user['id_user'],
        'nama'    => $user['nama'],
        'role'    => $user['role'],
    ];
}

/**
 * Memastikan request berasal dari pengguna yang sudah login dan aktif.
 */
function require_auth(): array
{
    $user = current_user();
    if ($user === null) {
        json_error(401, 'UNAUTHENTICATED', 'Silakan masuk terlebih dahulu.');
    }
    return $user;
}

/** Hanya untuk admin: tamu 401, selain admin 403. */
function require_admin(): array
{
    $user = require_auth();
    if ($user['role'] !== 'admin') {
        json_error(403, 'FORBIDDEN', 'Khusus admin.');
    }
    return $user;
}

/**
 * Menghapus sesi dan cookie PHPSESSID.
 */
function destroy_auth_session(): void
{
    start_session_if_needed();
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(
            session_name(),
            '',
            [
                'expires'  => time() - 42000,
                'path'     => $params['path'],
                'domain'   => $params['domain'],
                'secure'   => $params['secure'],
                'httponly' => $params['httponly'],
                'samesite' => $params['samesite'] ?? 'Lax',
            ]
        );
    }

    session_destroy();
}

/**
 * Mengambil IP client untuk kebutuhan rate limit.
 */
function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

/**
 * Memeriksa apakah percobaan login melebihi batas (5 gagal / 15 menit per identifier+IP).
 */
function check_login_rate_limit(string $identifier): void
{
    $stmt = db()->prepare(
        'SELECT COUNT(*) FROM percobaan_login
         WHERE identifier = ? AND ip_address = ?
           AND gagal_pada >= DATE_SUB(NOW(), INTERVAL ? MINUTE)'
    );
    $stmt->execute([strtolower($identifier), client_ip(), LOGIN_WINDOW_MINUTES]);

    if ((int) $stmt->fetchColumn() >= LOGIN_MAX_ATTEMPTS) {
        json_error(429, 'RATE_LIMITED', 'Terlalu banyak percobaan masuk yang gagal. Coba lagi dalam 15 menit.');
    }
}

/**
 * Mencatat kegagalan login ke database.
 */
function record_login_failure(string $identifier): void
{
    $stmt = db()->prepare('INSERT INTO percobaan_login (identifier, ip_address) VALUES (?, ?)');
    $stmt->execute([strtolower($identifier), client_ip()]);
}

/**
 * Menghapus catatan kegagalan login setelah berhasil masuk.
 */
function clear_login_failures(string $identifier): void
{
    $stmt = db()->prepare('DELETE FROM percobaan_login WHERE identifier = ? AND ip_address = ?');
    $stmt->execute([strtolower($identifier), client_ip()]);
}
