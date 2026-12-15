<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('GET');

$user = current_user();
if ($user === null) {
    json_ok([
        'user'       => null,
        'csrf_token' => null,
    ]);
}

json_ok([
    'user'       => $user,
    'csrf_token' => ensure_csrf_token(),
]);
