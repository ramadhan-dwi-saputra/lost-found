# Tes Lost & Found

Skrip tes untuk BE, FE (lewat mock), dan kecocokan kontrak. Folder ini hanya untuk pengembangan;
`tests/.htaccess` menutup aksesnya lewat web. Dijalankan di Linux/WSL/CI (bukan di XAMPP Windows).

```bash
bash tests/jalankan-semua.sh            # semua tes terhadap repo ini; ringkasan di akhir
bash tests/jalankan-semua.sh . be       # hanya BE   (atau: fe | kontrak)
bash tests/jalankan-semua.sh . be be-klaim.mjs # hanya satu berkas tes
bash tests/jalankan-semua.sh /jalur/ke/clone   # terhadap salinan repo lain
```
Pertama kali, skrip memasang php-cli, php-mysql, php-mbstring, mariadb-server (apt) dan jsdom (npm, dari
`tests/package.json`). Butuh Node 22 dan akses root untuk apt.

## Berkas
- `be-<fitur>.mjs`: tes BE terhadap PHP + MariaDB sungguhan. `be-dasar` (auth, profil, laporan, klaim create, tautan temuan, batas klaim, rentang tanggal), `be-kelola-laporan` (saya, ubah, ubah status, hapus), `be-klaim` (Bagian B), `be-penyalahgunaan` (Bagian C: moderasi, penangguhan, arsip).
- `fe-<fitur>.js`: tes FE di jsdom lewat mock (`USE_MOCK: true` pada salinan sementara; `config.js` asli tidak disentuh).
- `kontrak-mock-vs-be.mjs`: membandingkan bentuk respons mock dengan BE nyata. Tambahkan endpoint baru ke sini tiap fitur.
- `tools/`: `env.sh` (menyalakan MariaDB), `serve.sh` (PHP built-in server :8081, 8 worker).

## Cara kerja
- Tiap tes BE mendapat DB baru dari `database/schema.sql` (user uji `lf`/`lfpass`) dan salinan repo di `/tmp/be` (`config.php` dari `config.example.php`; folder `tests/` dan `.git` tidak ikut disalin).
- jsdom tidak punya `fetch`, jadi FE hanya bisa diuji lewat mock; jsdom lewat `file://` menolak `history.replaceState`, jadi FE disajikan lewat HTTP di :8082.
- Proses latar belakang di sandbox mati di akhir tiap panggilan: jalankan seluruhnya dalam satu panggilan.
- Tes konkurensi menahan kunci baris dari sesi SQL lain (bukan balapan acak). Setelah menulis tes kunci, buktikan tes bisa gagal: hapus `FOR UPDATE` di salinan, tes harus gagal.
- Tes mengisi data sendiri; database XAMPP lokal tidak dipakai dan tidak terpengaruh.
- Menambah fitur: tambahkan `be-<fitur>.mjs` dan `fe-<fitur>.js` (otomatis ditemukan lewat pola nama) dan perluas `kontrak-mock-vs-be.mjs`.
