<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';

// Jangan tampilkan error PHP ke client; catat ke error_log saja.
ini_set('display_errors', '0');

set_exception_handler(function (Throwable $e): void {
    error_log('[LostFound] Uncaught exception: ' . $e->getMessage() . ' in ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        json_error(500, 'SERVER_ERROR', 'Terjadi kesalahan pada server. Silakan coba lagi.');
    }
    exit;
});

/**
 * Mengirim respons JSON sukses sesuai kesepakatan FE-BE.
 */
function json_ok(mixed $data = null, string $message = 'OK', ?array $meta = null, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');

    $payload = [
        'success' => true,
        'message' => $message,
        'data'    => $data,
    ];
    if ($meta !== null) {
        $payload['meta'] = $meta;
    }

    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Mengirim respons JSON gagal sesuai kesepakatan FE-BE.
 */
function json_error(int $status, string $code, string $message, ?array $errors = null): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');

    $payload = [
        'success' => false,
        'message' => $message,
        'code'    => $code,
    ];
    if ($errors !== null && $errors !== []) {
        $payload['errors'] = $errors;
    }

    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Memastikan HTTP method sesuai yang diizinkan endpoint.
 */
function require_method(string $method): void
{
    if (strtoupper($_SERVER['REQUEST_METHOD'] ?? '') !== strtoupper($method)) {
        json_error(405, 'METHOD_NOT_ALLOWED', 'Metode HTTP tidak diizinkan.');
    }
}
