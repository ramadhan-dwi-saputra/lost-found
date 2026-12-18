<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$idLaporan = (int) ($_POST['id_laporan'] ?? 0);
$status    = trim((string) ($_POST['status'] ?? ''));
if (!in_array($status, ['dikembalikan', 'ditemukan'], true)) {
    json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', [
        'status' => 'Status harus dikembalikan atau ditemukan.',
    ]);
}

$pdo = db();
$pdo->beginTransaction();
try {
    $laporan = kunci_laporan_milik($pdo, $idLaporan, $user);

    $cnt = $pdo->prepare("SELECT COUNT(*) FROM klaim WHERE id_laporan = ? AND status_klaim = 'menunggu'");
    $cnt->execute([$idLaporan]);

    if (laporan_status_aksi($laporan, (int) $cnt->fetchColumn()) !== $status) {
        $pdo->rollBack();
        json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Status laporan ini tidak dapat diubah ke pilihan tersebut.');
    }

    // Laporan yang selesai langsung diarsipkan.
    $pdo->prepare(
        'UPDATE laporan_barang SET status = ?, is_diarsipkan = 1, tanggal_arsip = NOW() WHERE id_laporan = ?'
    )->execute([$status, $idLaporan]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    throw $e;
}

json_ok(['id_laporan' => $idLaporan, 'status' => $status], 'Status laporan diperbarui dan laporan diarsipkan.');
