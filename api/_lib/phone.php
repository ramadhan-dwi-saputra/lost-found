<?php
declare(strict_types=1);

/**
 * Menormalkan nomor WhatsApp Indonesia ke format internasional tanpa tanda plus: 628xxxxxxxxxx.
 *
 * Menerima: 081234567890, 0812-3456-7890, +62 812 3456 7890, 6281234567890.
 * Mengembalikan null bila tidak valid (bukan nomor seluler Indonesia 628 + 8–11 digit).
 */
function normalize_wa(string $raw): ?string
{
    $digits = preg_replace('/[\s\-\(\)\.]/', '', trim($raw));
    if ($digits === null || $digits === '') {
        return null;
    }
    if ($digits[0] === '+') {
        $digits = substr($digits, 1);
    }
    if ($digits === '' || !ctype_digit($digits)) {
        return null;
    }
    if (str_starts_with($digits, '0')) {
        $digits = '62' . substr($digits, 1);
    } elseif (!str_starts_with($digits, '62')) {
        return null;
    }
    return preg_match('/^628\d{8,11}$/', $digits) === 1 ? $digits : null;
}
