<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/moderasi.php';

require_method('POST');
$admin = require_admin();
verify_csrf();

$id       = (int) ($_POST['id_pelaporan'] ?? 0);
$terbukti = trim((string) ($_POST['terbukti'] ?? ''));
$langgar  = trim((string) ($_POST['yang_dilanggar'] ?? ''));
$catatan  = trim((string) ($_POST['catatan_admin'] ?? ''));

$errors = [];
if (!in_array($terbukti, ['ya', 'tidak'], true)) {
    $errors['terbukti'] = 'Pilih terbukti atau tidak.';
} elseif ($terbukti === 'ya' && !in_array($langgar, ['konten', 'akun'], true)) {
    $errors['yang_dilanggar'] = 'Pilih konten atau akun.';
}
if (mb_strlen($catatan, 'UTF-8') > 300) {
    $errors['catatan_admin'] = 'Catatan maksimal 300 karakter.';
}
if ($errors !== []) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
}

$pdo  = db();
$awal = cari_pelaporan($pdo, $id);

$pdo->beginTransaction();
try {
    $p = kunci_pelaporan($pdo, $id, $awal);
    if ($p['status'] !== 'menunggu') {
        $pdo->rollBack();
        json_error(409, 'REPORT_NOT_AVAILABLE', 'Pelaporan ini sudah ditangani.');
    }

    $tindakan = $terbukti === 'ya' ? $langgar : null;
    $status   = $terbukti === 'ya' ? 'ditindaklanjuti' : 'ditutup';

    if ($tindakan !== null) {
        $idTarget = $p[$tindakan === 'konten' ? 'id_laporan_target' : 'id_user_target'];
        if ($idTarget === null) {
            $pdo->rollBack();
            json_error(409, 'REPORT_NOT_AVAILABLE', 'Target pelaporan sudah dihapus.');
        }
        if ($tindakan === 'konten') {
            $pdo->prepare('UPDATE laporan_barang SET is_disembunyikan = 1 WHERE id_laporan = ?')
                ->execute([(int) $idTarget]);
        } else {
            $role = $pdo->prepare('SELECT role FROM `user` WHERE id_user = ?');
            $role->execute([(int) $idTarget]);
            if ($role->fetchColumn() === 'admin') {
                $pdo->rollBack();
                json_error(403, 'FORBIDDEN', 'Akun admin tidak dapat ditangguhkan.');
            }
            $pdo->prepare("UPDATE `user` SET status_akun = 'ditangguhkan' WHERE id_user = ?")
                ->execute([(int) $idTarget]);
        }
    }

    $pdo->prepare(
        'UPDATE pelaporan_penyalahgunaan
         SET status = ?, tindakan = ?, catatan_admin = ?, id_admin = ?, ditangani_pada = NOW()
         WHERE id_pelaporan = ?'
    )->execute([$status, $tindakan, $catatan === '' ? null : $catatan, $admin['id_user'], $id]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_ok(['id_pelaporan' => $id, 'status' => $status], 'Pelaporan ditangani.');
