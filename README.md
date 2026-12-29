# Lost & Found — Fase 1

## Persyaratan
- **PHP >= 8.1** (kode backend memakai return type `never`, versi lebih lama akan gagal dengan syntax error).
- **MySQL** atau **MariaDB**.
- **Apache** dengan dukungan `.htaccess` aktif (`AllowOverride All` agar proteksi folder `uploads/` berjalan).

## Menjalankan
1. **Dengan backend (XAMPP / Apache + MySQL):**
   - Taruh folder project di web root (misal `htdocs/lostfound/`).
   - Salin `api/_lib/config.example.php` menjadi `api/_lib/config.php`, lalu sesuaikan kredensial database jika berbeda dari default (`127.0.0.1:3306`, database `lostfound`, user `root`, password kosong).
   - Import `database/schema.sql` ke MySQL/MariaDB.
   - **Sudah punya database dari `schema.sql` versi lama?** Jangan import ulang di atasnya (data lama tidak diubah). Jalankan file di `database/migrations/` secara berurutan, **sekali saja** (lewat tab SQL phpMyAdmin), atau `DROP DATABASE lostfound;` lalu import `schema.sql` terbaru (data uji kembali ke awal).
   - Pastikan `USE_MOCK` bernilai `false` di `frontend/assets/js/config.js`.
   - Buka `http://localhost/lostfound/frontend/`.
2. **Tanpa backend (mock):** set `USE_MOCK = true` di `frontend/assets/js/config.js`, lalu buka `frontend/index.html` langsung di browser (atau pakai Live Server).
   Akun uji: `adhan@mail.com` / `password123` · NPM `50423001` · admin `admin@lostfound.test` / `admin12345`. Nomor WhatsApp akun uji berupa nomor contoh (bukan nomor asli). Akun uji kedua: `rani@mail.com` / `password123` (di mode mock sudah ada riwayat klaim: Adhan dan Rani saling punya klaim diterima/ditolak; untuk mencoba Terima/Tolak, masuk sebagai Adhan, klaim barang milik Rani, lalu masuk sebagai Rani di Klaim Masuk).

## Struktur
- `KESEPAKATAN-FE-BE.md` — kontrak API (baca dulu, kirim ke tim backend)
- `frontend/assets/js/api.js` — satu-satunya tempat `fetch`; semua halaman memakai `LF.api.get/post`
- `frontend/assets/js/mock.js` — backend palsu mengikuti kontrak (hapus saat BE selesai)
- `frontend/assets/js/ui.js` — helper bersama (navbar dan menu akun, kartu, dialog konfirmasi, validasi, toast)
- `frontend/assets/js/pages/*.js` — logika per halaman
- `tests/` — skrip tes BE/FE/kontrak (`bash tests/jalankan-semua.sh`; lihat `tests/README.md`)
- `database/schema.sql` — skema + data uji; `database/migrations/` — perubahan skema untuk database lama

## Aturan FE
- Nama field/`name` form = kolom di kontrak. Jangan ganti sendiri.
- Data dari API ditampilkan lewat `LF.el()` / `textContent`, bukan `innerHTML`.
- Flag `bisa_klaim`, `bisa_menemukan`, `bisa_diubah`, `is_pemilik`, `sudah_mengajukan_klaim`, `sisa_kesempatan_klaim`, `bisa_diputuskan`, `kontak_status` dari BE dipatuhi apa adanya (FE tidak menebak alasan `no_wa_*` kosong).
