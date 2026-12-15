<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/auth.php';

require_method('POST');
require_auth();
verify_csrf();

destroy_auth_session();

json_ok(null, 'Berhasil keluar.');
