<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$idLaporan = (int) ($_POST['id_laporan'] ?? 0);
$pdo       = db();
$pdo->beginTransaction();
try {
    $laporan = kunci_laporan_milik($pdo, $idLaporan, $user);
    if (!laporan_boleh_diubah($laporan)) {
        $pdo->rollBack();
        json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sudah tidak dapat dihapus.');
    }

    // Catat file bukti sebelum baris klaim ikut terhapus (ON DELETE CASCADE).
    $stmt = $pdo->prepare('SELECT bukti_url FROM klaim WHERE id_laporan = ?');
    $stmt->execute([$idLaporan]);
    $files   = $stmt->fetchAll(PDO::FETCH_COLUMN);
    $files[] = $laporan['foto_url'];

    $pdo->prepare('DELETE FROM laporan_barang WHERE id_laporan = ?')->execute([$idLaporan]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

foreach ($files as $url) {
    hapus_file_unggahan($url);
}

json_ok(null, 'Laporan berhasil dihapus.');
