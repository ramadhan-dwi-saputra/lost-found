<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/upload.php';

/**
 * Validasi isian laporan yang dipakai create.php dan update.php.
 *
 * @return array{0: array<string,mixed>, 1: array<string,string>} [data, errors]
 */
function baca_isi_laporan(PDO $pdo): array
{
    $data = [
        'nama_barang'      => trim((string) ($_POST['nama_barang'] ?? '')),
        'id_kategori'      => (int) ($_POST['id_kategori'] ?? 0),
        'deskripsi'        => trim((string) ($_POST['deskripsi'] ?? '')),
        'lokasi'           => trim((string) ($_POST['lokasi'] ?? '')),
        'tanggal_kejadian' => trim((string) ($_POST['tanggal_kejadian'] ?? '')),
    ];
    $errors = [];

    $namaLen = mb_strlen($data['nama_barang'], 'UTF-8');
    if ($namaLen < 3 || $namaLen > 100) {
        $errors['nama_barang'] = 'Nama barang harus 3–100 karakter.';
    }

    if ($data['id_kategori'] <= 0) {
        $errors['id_kategori'] = 'Kategori wajib dipilih.';
    } else {
        $stmt = $pdo->prepare('SELECT 1 FROM kategori WHERE id_kategori = ? LIMIT 1');
        $stmt->execute([$data['id_kategori']]);
        if (!$stmt->fetchColumn()) {
            $errors['id_kategori'] = 'Kategori tidak valid.';
        }
    }

    $deskLen = mb_strlen($data['deskripsi'], 'UTF-8');
    if ($deskLen < 10 || $deskLen > 1000) {
        $errors['deskripsi'] = 'Deskripsi harus 10–1000 karakter.';
    }

    $lokLen = mb_strlen($data['lokasi'], 'UTF-8');
    if ($lokLen < 3 || $lokLen > 100) {
        $errors['lokasi'] = 'Lokasi harus 3–100 karakter.';
    }

    $tanggal = $data['tanggal_kejadian'];
    $dt = DateTimeImmutable::createFromFormat('Y-m-d', $tanggal);
    if ($dt === false || $dt->format('Y-m-d') !== $tanggal) {
        $errors['tanggal_kejadian'] = 'Format tanggal harus YYYY-MM-DD.';
    } elseif ($tanggal > date('Y-m-d')) {
        $errors['tanggal_kejadian'] = 'Tanggal kejadian tidak boleh di masa depan.';
    }

    return [$data, $errors];
}

/** Kondisi SQL: pemilik laporan (alias $a) masih aktif. $a selalu literal dari kode. */
function sql_pemilik_aktif(string $a): string
{
    return "EXISTS (SELECT 1 FROM `user` pa WHERE pa.id_user = $a.id_user AND pa.status_akun = 'aktif')";
}

/** Satu-satunya definisi "laporan tampil publik". */
function sql_tampil_publik(string $a): string
{
    return "$a.is_disembunyikan = 0 AND $a.is_diarsipkan = 0 AND " . sql_pemilik_aktif($a);
}

/** Ada pelaporan penyalahgunaan yang belum ditangani pada laporan ini. */
function laporan_sedang_dilaporkan(PDO $pdo, int $idLaporan): bool
{
    $stmt = $pdo->prepare(
        "SELECT 1 FROM pelaporan_penyalahgunaan WHERE id_laporan_target = ? AND status = 'menunggu' LIMIT 1"
    );
    $stmt->execute([$idLaporan]);
    return (bool) $stmt->fetchColumn();
}

/** Boleh diubah/dihapus pemilik: tidak diarsipkan/disembunyikan/dilaporkan, belum ada proses klaim. */
function laporan_boleh_diubah(array $l): bool
{
    return (int) $l['is_diarsipkan'] === 0
        && (int) $l['is_disembunyikan'] === 0
        && !$l['sedang_dilaporkan']
        && in_array($l['status'], ['aktif', 'tersedia'], true);
}

/** Status tujuan yang boleh dipilih pemilik saat ini, atau null. */
function laporan_status_aksi(array $l, int $klaimMenunggu): ?string
{
    if ((int) $l['is_diarsipkan'] === 1 || (int) $l['is_disembunyikan'] === 1) {
        return null;
    }
    if ($l['jenis_laporan'] === 'hilang') {
        return $l['status'] === 'aktif' ? 'ditemukan' : null;
    }
    if ($l['status'] === 'tersedia' || ($l['status'] === 'dalam_proses_klaim' && $klaimMenunggu === 0)) {
        return 'dikembalikan';
    }
    return null;
}

/**
 * Mengunci baris laporan (FOR UPDATE) dan memastikan peminta adalah pemiliknya.
 * Harus dipanggil di dalam transaksi.
 */
function kunci_laporan_milik(PDO $pdo, int $idLaporan, array $user): array
{
    $stmt = $pdo->prepare(
        'SELECT id_laporan, id_user, jenis_laporan, status, foto_url, is_disembunyikan, is_diarsipkan
         FROM laporan_barang WHERE id_laporan = ? FOR UPDATE'
    );
    $stmt->execute([$idLaporan]);
    $l = $stmt->fetch();

    if ($l && (int) $l['id_user'] === $user['id_user']) {
        $l['sedang_dilaporkan'] = laporan_sedang_dilaporkan($pdo, $idLaporan);
        return $l;
    }

    $pdo->rollBack();
    $tertutup = $l && ((int) $l['is_disembunyikan'] === 1 || (int) $l['is_diarsipkan'] === 1);
    if (!$l || ($tertutup && $user['role'] !== 'admin')) {
        json_error(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
    }
    json_error(403, 'FORBIDDEN', 'Anda bukan pemilik laporan ini.');
}

/** Menghapus file unggahan berdasarkan path yang tersimpan di database. */
function hapus_file_unggahan(?string $url): void
{
    if ($url === null || !preg_match('#^uploads/(laporan|klaim)/([a-f0-9]+\.(?:jpg|png|webp))$#', $url, $m)) {
        return;
    }
    $dir  = $m[1] === 'laporan' ? UPLOAD_LAPORAN_DIR : UPLOAD_KLAIM_DIR;
    $path = rtrim($dir, '/\\') . '/' . $m[2];
    if (is_file($path) && !unlink($path)) {
        error_log('[LostFound] Gagal menghapus file: ' . $path);
    }
}
