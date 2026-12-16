-- Migrasi 001: nomor WhatsApp pengguna dan tautan laporan temuan -> laporan hilang
-- Untuk database yang SUDAH dibuat dari schema.sql versi lama. Jalankan SEKALI.
-- (Database baru cukup mengimpor schema.sql terbaru; file ini tidak perlu dijalankan.)

USE `lostfound`;

ALTER TABLE `user`
  ADD COLUMN `no_wa` VARCHAR(20) NULL DEFAULT NULL AFTER `email`;

ALTER TABLE `laporan_barang`
  ADD COLUMN `id_laporan_terkait` INT UNSIGNED NULL DEFAULT NULL AFTER `id_kategori`,
  ADD KEY `idx_laporan_terkait` (`id_laporan_terkait`),
  ADD CONSTRAINT `fk_laporan_terkait` FOREIGN KEY (`id_laporan_terkait`)
    REFERENCES `laporan_barang` (`id_laporan`) ON DELETE SET NULL;

-- Nomor contoh untuk akun uji bawaan (aman diabaikan bila akun tidak ada).
UPDATE `user` SET `no_wa` = '6281200000001' WHERE `email` = 'adhan@mail.com' AND `no_wa` IS NULL;
UPDATE `user` SET `no_wa` = '6281200000003' WHERE `email` = 'rani@mail.com'  AND `no_wa` IS NULL;
