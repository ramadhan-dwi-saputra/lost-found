<?php
declare(strict_types=1);

require_once __DIR__ . '/bootstrap.php';
require_once __DIR__ . '/response.php';

/**
 * Memvalidasi dan menyimpan file gambar upload (jpg/png/webp, maks 2 MB).
 * Menggunakan finfo untuk memeriksa MIME asli file, bukan ekstensi nama file.
 *
 * @return string Nama file acak yang tersimpan (mis. "9f3a1c...jpg")
 */
function handle_image_upload(array $file, string $targetDir, string $fieldName): string
{
    $err = $file['error'] ?? UPLOAD_ERR_NO_FILE;
    if ($err === UPLOAD_ERR_INI_SIZE || $err === UPLOAD_ERR_FORM_SIZE) {
        json_error(413, 'FILE_TOO_LARGE', 'Ukuran file maksimal 2 MB.');
    }
    if ($err !== UPLOAD_ERR_OK) {
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
            $fieldName => 'File gagal diunggah.',
        ]);
    }

    $size = (int) ($file['size'] ?? 0);
    if ($size <= 0) {
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
            $fieldName => 'File tidak boleh kosong.',
        ]);
    }
    if ($size > MAX_UPLOAD_BYTES) {
        json_error(413, 'FILE_TOO_LARGE', 'Ukuran file maksimal 2 MB.');
    }

    $tmpPath = (string) ($file['tmp_name'] ?? '');
    if ($tmpPath === '' || !is_uploaded_file($tmpPath)) {
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
            $fieldName => 'File upload tidak valid.',
        ]);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file($tmpPath);
    $allowed = ALLOWED_IMAGE_MIMES;

    if (!is_string($mime) || !isset($allowed[$mime])) {
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
            $fieldName => 'Format file harus JPG, PNG, atau WebP.',
        ]);
    }

    if (!is_dir($targetDir) && !mkdir($targetDir, 0755, true) && !is_dir($targetDir)) {
        throw new RuntimeException('Gagal membuat direktori upload.');
    }

    $filename = bin2hex(random_bytes(16)) . '.' . $allowed[$mime];
    $destPath = rtrim($targetDir, '/') . '/' . $filename;

    if (!move_uploaded_file($tmpPath, $destPath)) {
        throw new RuntimeException('Gagal memindahkan file upload.');
    }

    return $filename;
}
