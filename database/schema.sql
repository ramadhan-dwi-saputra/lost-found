-- Schema & Seed Data Sistem Informasi Lost & Found
-- Sesuai KESEPAKATAN-FE-BE.md v1.0

CREATE DATABASE IF NOT EXISTS `lostfound`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `lostfound`;

SET time_zone = '+07:00';

-- --------------------------------------------------------
-- Tabel user
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `user` (
  `id_user` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama` VARCHAR(100) NOT NULL,
  `npm` VARCHAR(12) NULL DEFAULT NULL,
  `email` VARCHAR(100) NOT NULL,
  `no_wa` VARCHAR(20) NULL DEFAULT NULL,
  `password` VARCHAR(255) NOT NULL,
  `role` ENUM('mahasiswa', 'admin') NOT NULL DEFAULT 'mahasiswa',
  `status_akun` ENUM('aktif', 'ditangguhkan') NOT NULL DEFAULT 'aktif',
  `dibuat_pada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_user`),
  UNIQUE KEY `uq_user_email` (`email`),
  UNIQUE KEY `uq_user_npm` (`npm`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Tabel kategori
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `kategori` (
  `id_kategori` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `nama_kategori` VARCHAR(60) NOT NULL,
  PRIMARY KEY (`id_kategori`),
  UNIQUE KEY `uq_kategori_nama` (`nama_kategori`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Tabel laporan_barang
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `laporan_barang` (
  `id_laporan` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_user` INT UNSIGNED NOT NULL,
  `id_kategori` INT UNSIGNED NOT NULL,
  `id_laporan_terkait` INT UNSIGNED NULL DEFAULT NULL,
  `jenis_laporan` ENUM('hilang', 'temuan') NOT NULL,
  `nama_barang` VARCHAR(100) NOT NULL,
  `deskripsi` TEXT NOT NULL,
  `lokasi` VARCHAR(100) NOT NULL,
  `tanggal_kejadian` DATE NOT NULL,
  `foto_url` VARCHAR(255) NULL DEFAULT NULL,
  `status` ENUM('aktif', 'tersedia', 'dalam_proses_klaim', 'dikembalikan', 'ditemukan', 'ditutup') NOT NULL,
  `is_disembunyikan` TINYINT(1) NOT NULL DEFAULT 0,
  `is_diarsipkan` TINYINT(1) NOT NULL DEFAULT 0,
  `tanggal_arsip` DATETIME NULL DEFAULT NULL,
  `dibuat_pada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_laporan`),
  KEY `idx_laporan_list` (`is_disembunyikan`, `is_diarsipkan`, `jenis_laporan`, `dibuat_pada`),
  KEY `idx_laporan_user_waktu` (`id_user`, `dibuat_pada`),
  KEY `idx_laporan_terkait` (`id_laporan_terkait`),
  CONSTRAINT `fk_laporan_user` FOREIGN KEY (`id_user`) REFERENCES `user` (`id_user`) ON DELETE CASCADE,
  CONSTRAINT `fk_laporan_kategori` FOREIGN KEY (`id_kategori`) REFERENCES `kategori` (`id_kategori`) ON DELETE RESTRICT,
  CONSTRAINT `fk_laporan_terkait` FOREIGN KEY (`id_laporan_terkait`) REFERENCES `laporan_barang` (`id_laporan`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Tabel klaim
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `klaim` (
  `id_klaim` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_laporan` INT UNSIGNED NOT NULL,
  `id_pengklaim` INT UNSIGNED NOT NULL,
  `deskripsi_klaim` TEXT NOT NULL,
  `bukti_url` VARCHAR(255) NOT NULL,
  `status_klaim` ENUM('menunggu', 'diterima', 'ditolak') NOT NULL DEFAULT 'menunggu',
  `alasan_penolakan` VARCHAR(300) NULL DEFAULT NULL,
  `dibuat_pada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `diputuskan_pada` DATETIME NULL DEFAULT NULL,
  -- Kolom bantu untuk UNIQUE parsial satu klaim 'menunggu' per (id_laporan, id_pengklaim)
  `aktif_key` TINYINT(1) GENERATED ALWAYS AS (IF(`status_klaim` = 'menunggu', 1, NULL)) VIRTUAL,
  PRIMARY KEY (`id_klaim`),
  UNIQUE KEY `uq_klaim_menunggu` (`id_laporan`, `id_pengklaim`, `aktif_key`),
  KEY `idx_klaim_pengklaim` (`id_pengklaim`, `status_klaim`),
  CONSTRAINT `fk_klaim_laporan` FOREIGN KEY (`id_laporan`) REFERENCES `laporan_barang` (`id_laporan`) ON DELETE CASCADE,
  CONSTRAINT `fk_klaim_pengklaim` FOREIGN KEY (`id_pengklaim`) REFERENCES `user` (`id_user`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Tabel pelaporan_penyalahgunaan (disiapkan untuk Fase 2)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `pelaporan_penyalahgunaan` (
  `id_pelaporan` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_pelapor` INT UNSIGNED NOT NULL,
  `id_admin` INT UNSIGNED NULL DEFAULT NULL,
  `id_laporan_target` INT UNSIGNED NULL DEFAULT NULL,
  `id_user_target` INT UNSIGNED NULL DEFAULT NULL,
  `alasan` VARCHAR(500) NOT NULL,
  `status` ENUM('menunggu', 'ditindaklanjuti', 'ditutup') NOT NULL DEFAULT 'menunggu',
  `catatan_admin` VARCHAR(500) NULL DEFAULT NULL,
  `dibuat_pada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `ditangani_pada` DATETIME NULL DEFAULT NULL,
  `tindakan` ENUM('konten', 'akun') NULL DEFAULT NULL,
  `dipulihkan_pada` DATETIME NULL DEFAULT NULL,
  -- Satu pelaporan 'menunggu' per (pelapor, laporan)
  `aktif_key` TINYINT(1) GENERATED ALWAYS AS (IF(`status` = 'menunggu', 1, NULL)) VIRTUAL,
  PRIMARY KEY (`id_pelaporan`),
  UNIQUE KEY `uq_pelaporan_menunggu` (`id_pelapor`, `id_laporan_target`, `aktif_key`),
  KEY `idx_pelaporan_daftar` (`status`, `dibuat_pada`),
  CONSTRAINT `fk_penyalahgunaan_pelapor` FOREIGN KEY (`id_pelapor`) REFERENCES `user` (`id_user`) ON DELETE CASCADE,
  CONSTRAINT `fk_penyalahgunaan_admin` FOREIGN KEY (`id_admin`) REFERENCES `user` (`id_user`) ON DELETE SET NULL,
  CONSTRAINT `fk_penyalahgunaan_laporan_target` FOREIGN KEY (`id_laporan_target`) REFERENCES `laporan_barang` (`id_laporan`) ON DELETE SET NULL,
  CONSTRAINT `fk_penyalahgunaan_user_target` FOREIGN KEY (`id_user_target`) REFERENCES `user` (`id_user`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Tabel percobaan_login (rate limiting login)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `percobaan_login` (
  `id_percobaan` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `identifier` VARCHAR(100) NOT NULL,
  `ip_address` VARCHAR(45) NOT NULL,
  `gagal_pada` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_percobaan`),
  KEY `idx_login_rate` (`identifier`, `ip_address`, `gagal_pada`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------
-- Seed kategori
-- --------------------------------------------------------
INSERT INTO `kategori` (`id_kategori`, `nama_kategori`) VALUES
  (1, 'Dompet dan tas'),
  (2, 'Kunci'),
  (3, 'Elektronik'),
  (4, 'Pakaian'),
  (5, 'Dokumen dan kartu'),
  (6, 'Botol dan alat makan'),
  (7, 'Lainnya')
ON DUPLICATE KEY UPDATE `nama_kategori` = VALUES(`nama_kategori`);

-- --------------------------------------------------------
-- Seed user uji (password hash menggunakan password_hash BCRYPT)
-- adhan@mail.com      / password123 (mahasiswa, NPM 50423001)
-- admin@lostfound.test / admin12345  (admin)
-- rani@mail.com       / password123 (mahasiswa, NPM 50423002)
-- --------------------------------------------------------
INSERT INTO `user` (`id_user`, `nama`, `npm`, `email`, `no_wa`, `password`, `role`, `status_akun`) VALUES
  (1, 'Adhan', '50423001', 'adhan@mail.com', '6281200000001', '$2y$12$pRZ//BGhk14SlRfTr..uwuAnwzMNA/F.nnhXT01gfc/X0VW4FQyqq', 'mahasiswa', 'aktif'),
  (2, 'Admin', NULL, 'admin@lostfound.test', NULL, '$2y$12$NXGFNFF4rYr5ybsEl2HkR.3Ovxfts0/v9F.IvXDjln/Ub2ZrrBWv.', 'admin', 'aktif'),
  (3, 'Rani', '50423002', 'rani@mail.com', '6281200000003', '$2y$12$pRZ//BGhk14SlRfTr..uwuAnwzMNA/F.nnhXT01gfc/X0VW4FQyqq', 'mahasiswa', 'aktif')
ON DUPLICATE KEY UPDATE `nama` = VALUES(`nama`), `no_wa` = VALUES(`no_wa`), `password` = VALUES(`password`);

-- --------------------------------------------------------
-- Seed laporan contoh (opsional, untuk uji tampilan awal)
-- --------------------------------------------------------
INSERT INTO `laporan_barang` (`id_laporan`, `id_user`, `id_kategori`, `id_laporan_terkait`, `jenis_laporan`, `nama_barang`, `deskripsi`, `lokasi`, `tanggal_kejadian`, `foto_url`, `status`, `dibuat_pada`) VALUES
  (1, 3, 1, NULL, 'temuan', 'Dompet Kulit Cokelat', 'Dompet kulit warna cokelat tua, ditemukan di meja dosen. Isi dompet belum diperiksa oleh penemu.', 'J1519', '2026-12-10', NULL, 'tersedia', '2026-12-10 09:00:00'),
  (2, 1, 2, NULL, 'hilang', 'Kunci Motor Honda Vario', 'Kunci motor dengan gantungan kunci karakter kucing. Hilang sekitar waktu istirahat siang.', 'J1320', '2026-12-08', NULL, 'aktif', '2026-12-08 09:00:00'),
  (3, 3, 6, NULL, 'temuan', 'Tumbler Stanley', 'Tumbler warna hijau tua ditemukan di koridor lantai 2.', 'J1220', '2026-11-20', NULL, 'dalam_proses_klaim', '2026-11-20 09:00:00'),
  (4, 3, 5, NULL, 'temuan', 'Kartu Mahasiswa', 'Kartu mahasiswa ditemukan di dekat tangga. Nama pemilik sengaja tidak ditulis di sini.', 'J1419', '2026-11-09', NULL, 'tersedia', '2026-11-09 09:00:00'),
  (5, 3, 4, NULL, 'temuan', 'Jaket Denim', 'Jaket denim biru ukuran M tertinggal di kursi kelas.', 'J1101', '2026-11-05', NULL, 'tersedia', '2026-11-05 09:00:00'),
  (6, 1, 7, NULL, 'hilang', 'Payung Lipat', 'Payung lipat warna hitam, hilang di kantin.', 'Kantin', '2026-11-03', NULL, 'aktif', '2026-11-03 09:00:00'),
  (7, 3, 3, NULL, 'temuan', 'Earphone Pink', 'Earphone kabel warna pink dalam kotak kecil.', 'Perpustakaan', '2026-10-30', NULL, 'tersedia', '2026-10-30 09:00:00'),
  (8, 3, 3, NULL, 'hilang', 'Flashdisk Merah', 'Flashdisk merah 32GB berisi tugas akhir.', 'Lab 3', '2026-10-28', NULL, 'aktif', '2026-10-28 09:00:00'),
  (9, 3, 7, 6, 'temuan', 'Payung Hitam Lipat', 'Payung lipat hitam ditemukan di dekat kantin. Menjawab laporan hilang Payung Lipat.', 'Kantin', '2026-11-04', NULL, 'tersedia', '2026-11-04 09:00:00')
ON DUPLICATE KEY UPDATE `nama_barang` = VALUES(`nama_barang`);
