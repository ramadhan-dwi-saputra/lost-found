<?php
declare(strict_types=1);

require_once __DIR__ . '/auth.php';

/** Batas jumlah baris daftar klaim (tanpa paginasi, sama seperti laporan/saya). */
const KLAIM_LIST_MAX = 100;

/**
 * Satu-satunya aturan visibilitas nomor WhatsApp pihak lawan (keputusan kelompok 1).
 * Dipakai klaim/masuk.php dan klaim/saya.php. Bagian C menambahkan dampak penangguhan akun di sini.
 *
 * @return array{0: string, 1: ?string} [kontak_status, no_wa]
 */
function klaim_kontak(string $statusKlaim, bool $diarsipkan, bool $disembunyikan, ?string $noWaLawan): array
{
    if ($statusKlaim !== 'diterima') {
        return ['tidak_berlaku', null];
    }
    if ($diarsipkan) {
        return ['diarsipkan', null];
    }
    if ($disembunyikan) {
        return ['disembunyikan', null];
    }
    if ($noWaLawan === null || $noWaLawan === '') {
        return ['belum_diisi', null];
    }
    return ['tersedia', $noWaLawan];
}

/** Klaim dari pengklaim yang ditangguhkan hanya boleh ditolak. */
function klaim_bisa_diterima(string $statusKlaim, bool $disembunyikan, bool $pengklaimAktif): bool
{
    return klaim_bisa_diputuskan($statusKlaim, $disembunyikan) && $pengklaimAktif;
}

/** Klaim `menunggu` baru boleh diputuskan selama laporannya tidak disembunyikan admin. */
function klaim_bisa_diputuskan(string $statusKlaim, bool $disembunyikan): bool
{
    return $statusKlaim === 'menunggu' && !$disembunyikan;
}
