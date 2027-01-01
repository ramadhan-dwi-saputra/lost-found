<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/moderasi.php';

require_method('POST');
require_admin();
verify_csrf();

$id   = (int) ($_POST['id_pelaporan'] ?? 0);
$pdo  = db();
$awal = cari_pelaporan($pdo, $id);

$pdo->beginTransaction();
try {
    $p     = kunci_pelaporan($pdo, $id, $awal);
    $kolom = $p['tindakan'] === 'akun' ? 'id_user_target' : 'id_laporan_target';
    if ($p['status'] !== 'ditindaklanjuti' || $p['dipulihkan_pada'] !== null
        || $p['tindakan'] === null || $p[$kolom] === null) {
        $pdo->rollBack();
        json_error(409, 'REPORT_NOT_AVAILABLE', 'Pelaporan ini tidak bisa dipulihkan.');
    }

    $sql = $p['tindakan'] === 'akun'
        ? "UPDATE `user` SET status_akun = 'aktif' WHERE id_user = ?"
        : 'UPDATE laporan_barang SET is_disembunyikan = 0 WHERE id_laporan = ?';
    $pdo->prepare($sql)->execute([(int) $p[$kolom]]);

    // $kolom hanya salah satu dari dua nama literal di atas.
    $upd = $pdo->prepare(
        "UPDATE pelaporan_penyalahgunaan SET dipulihkan_pada = NOW()
         WHERE $kolom = ? AND tindakan = ? AND status = 'ditindaklanjuti' AND dipulihkan_pada IS NULL"
    );
    $upd->execute([(int) $p[$kolom], $p['tindakan']]);
    $jumlah = $upd->rowCount();
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_ok(['id_pelaporan' => $id, 'jumlah_dipulihkan' => $jumlah], 'Moderasi dipulihkan.');
