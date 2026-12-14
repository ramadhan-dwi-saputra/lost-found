# Lost & Found — Frontend (Fase 1)

## Menjalankan
1. **Tanpa backend (mock):** buka `frontend/index.html` langsung di browser (atau pakai Live Server). `USE_MOCK = true` di `frontend/assets/js/config.js`.
   Akun uji: `adhan@mail.com` / `password123` · NPM `50423001` · admin `admin@lostfound.test` / `admin12345`.
2. **Dengan backend:** taruh folder `frontend/`, `api/`, `uploads/` di `htdocs/lostfound/`, set `USE_MOCK = false`, buka `http://localhost/lostfound/frontend/`.

## Struktur
- `KESEPAKATAN-FE-BE.md` — kontrak API (baca dulu, kirim ke tim backend)
- `frontend/assets/js/api.js` — satu-satunya tempat `fetch`; semua halaman memakai `LF.api.get/post`
- `frontend/assets/js/mock.js` — backend palsu mengikuti kontrak (hapus saat BE selesai)
- `frontend/assets/js/ui.js` — helper bersama (navbar, kartu, validasi, toast)
- `frontend/assets/js/pages/*.js` — logika per halaman

## Aturan FE
- Nama field/`name` form = kolom di kontrak. Jangan ganti sendiri.
- Data dari API ditampilkan lewat `LF.el()` / `textContent`, bukan `innerHTML`.
- Flag `bisa_klaim`, `is_pemilik`, `sudah_mengajukan_klaim` dari BE dipatuhi apa adanya.
