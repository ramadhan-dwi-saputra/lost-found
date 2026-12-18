<?php
declare(strict_types=1);

require_once __DIR__ . '/../_lib/laporan.php';

require_method('POST');
$user = require_auth();
verify_csrf();

$idLaporan = (int) ($_POST['id_laporan'] ?? 0);
$pdo       = db();
$adaFoto   = isset($_FILES['foto']) && ($_FILES['foto']['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_NO_FILE;
$fotoBaru  = null;

$pdo->beginTransaction();
try {
    // Hak akses dan status diperiksa lebih dulu; baris terkunci sampai perubahan tersimpan.
    $laporan = kunci_laporan_milik($pdo, $idLaporan, $user);
    if (!laporan_boleh_diubah($laporan)) {
        $pdo->rollBack();
        json_error(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sudah tidak dapat diubah.');
    }

    [$isi, $errors] = baca_isi_laporan($pdo);
    if ($errors !== []) {
        $pdo->rollBack();
        json_error(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', $errors);
    }

    $fotoUrl = $laporan['foto_url'];
    if ($adaFoto) {
        $fotoBaru = 'uploads/laporan/' . handle_image_upload($_FILES['foto'], UPLOAD_LAPORAN_DIR, 'foto');
        $fotoUrl  = $fotoBaru;
    }

    $upd = $pdo->prepare(
        'UPDATE laporan_barang
         SET nama_barang = ?, id_kategori = ?, deskripsi = ?, lokasi = ?, tanggal_kejadian = ?, foto_url = ?
         WHERE id_laporan = ?'
    );
    $upd->execute([
        $isi['nama_barang'], $isi['id_kategori'], $isi['deskripsi'], $isi['lokasi'],
        $isi['tanggal_kejadian'], $fotoUrl, $idLaporan,
    ]);
    $pdo->commit();
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    hapus_file_unggahan($fotoBaru);
    throw $e;
}

// Foto lama baru dihapus setelah perubahan tersimpan.
if ($fotoBaru !== null) {
    hapus_file_unggahan($laporan['foto_url']);
}

json_ok(['id_laporan' => $idLaporan], 'Laporan berhasil diperbarui.');
