<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';

/**
 * Di dalam transaksi: kunci baris laporan target, lalu user target, lalu baris pelaporan.
 * Urutan ini harus sama di tangani dan pulihkan agar tidak deadlock.
 */
function kunci_pelaporan(PDO $pdo, int $idPelaporan, array $awal): array
{
    if ($awal['id_laporan_target'] !== null) {
        $pdo->prepare('SELECT id_laporan FROM laporan_barang WHERE id_laporan = ? FOR UPDATE')
            ->execute([(int) $awal['id_laporan_target']]);
    }
    if ($awal['id_user_target'] !== null) {
        $pdo->prepare('SELECT id_user FROM `user` WHERE id_user = ? FOR UPDATE')
            ->execute([(int) $awal['id_user_target']]);
    }
    $stmt = $pdo->prepare('SELECT * FROM pelaporan_penyalahgunaan WHERE id_pelaporan = ? FOR UPDATE');
    $stmt->execute([$idPelaporan]);
    return $stmt->fetch();
}

/** Baca target pelaporan (di luar transaksi) atau 404. */
function cari_pelaporan(PDO $pdo, int $idPelaporan): array
{
    $stmt = $pdo->prepare(
        'SELECT id_laporan_target, id_user_target FROM pelaporan_penyalahgunaan WHERE id_pelaporan = ?'
    );
    $stmt->execute([$idPelaporan]);
    $row = $stmt->fetch();
    if (!$row) {
        json_error(404, 'NOT_FOUND', 'Pelaporan tidak ditemukan.');
    }
    return $row;
}
