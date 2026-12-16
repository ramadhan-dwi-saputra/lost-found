<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';
require_once __DIR__ . '/../_lib/phone.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$noWa = normalize_wa((string) ($_POST['no_wa'] ?? ''));
if ($noWa === null) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
        'no_wa' => 'Nomor WhatsApp tidak valid. Contoh: 081234567890.',
    ]);
}

$stmt = db()->prepare('UPDATE `user` SET no_wa = ? WHERE id_user = ?');
$stmt->execute([$noWa, $user['id_user']]);

json_ok(['no_wa' => $noWa], 'Profil berhasil diperbarui.');
