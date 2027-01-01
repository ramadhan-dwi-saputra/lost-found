-- Bagian C: jalankan SEKALI pada database lama (database baru cukup schema.sql).
ALTER TABLE `pelaporan_penyalahgunaan`
  ADD COLUMN `tindakan` ENUM('konten', 'akun') NULL DEFAULT NULL,
  ADD COLUMN `dipulihkan_pada` DATETIME NULL DEFAULT NULL,
  ADD COLUMN `aktif_key` TINYINT(1) GENERATED ALWAYS AS (IF(`status` = 'menunggu', 1, NULL)) VIRTUAL,
  ADD UNIQUE KEY `uq_pelaporan_menunggu` (`id_pelapor`, `id_laporan_target`, `aktif_key`),
  ADD KEY `idx_pelaporan_daftar` (`status`, `dibuat_pada`);
