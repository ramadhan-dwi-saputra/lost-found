# Kesepakatan FE-BE — Sistem Informasi Lost & Found

Versi 1.0 · Disusun dari: Use Case, Activity Diagram, Diagram Konteks, DFD 0, ERD, dan desain Figma.
Stack: FE = HTML + CSS + JS murni · BE = PHP (PDO) + MySQL.

> Dokumen ini adalah **satu-satunya sumber kebenaran** nama field, nilai enum, dan format respons.
> Kalau ada perubahan, ubah dokumen ini dulu, baru kode. Tandai `[USULAN]` = belum disepakati.

---

## 1. Arsitektur & konvensi

### 1.1 Struktur folder (satu origin)

```
htdocs/lostfound/
├── frontend/          ← semua .html, assets/css, assets/js
├── api/               ← endpoint PHP (satu file = satu aksi)
│   ├── auth/ kategori/ laporan/ klaim/ penyalahgunaan/ admin/
│   └── _lib/          ← db.php, response.php, auth.php, upload.php (tidak boleh diakses publik)
└── uploads/
    ├── laporan/       ← foto barang (publik)
    └── klaim/         ← bukti klaim (PRIVAT, di-deny lewat .htaccess, disajikan via PHP)
```

- FE dan BE **harus satu origin** (`http://localhost/lostfound/...`). Jangan pakai Live Server (port 5500) untuk integrasi: cookie sesi tidak ikut terkirim lintas origin tanpa konfigurasi CORS + credentials yang rumit.
- FE memanggil API dengan path relatif: `../api/<resource>/<aksi>.php`.

### 1.2 Autentikasi

- **Session PHP (cookie `PHPSESSID`)**. Cookie: `HttpOnly`, `SameSite=Lax`. Setelah login wajib `session_regenerate_id(true)`.
- FE mengirim `credentials: 'include'`.
- **CSRF**: `login.php` dan `me.php` mengembalikan `csrf_token`. FE mengirim token itu di header `X-CSRF-Token` pada **semua request POST**. BE menolak (403 `CSRF_INVALID`) bila tidak cocok dengan `$_SESSION['csrf_token']`. Kecuali `login.php` dan `register.php` (belum ada sesi).

### 1.3 Method & format request

| Jenis | Aturan |
|---|---|
| Baca data | `GET` + query string |
| Ubah data | `POST` + body `multipart/form-data` (dibaca lewat `$_POST` dan `$_FILES`). **Bukan JSON** |
| Update | Tetap `POST` (PHP tidak mengisi `$_POST` untuk `PUT`/`DELETE`) |
| Respons | Selalu JSON, `Content-Type: application/json; charset=utf-8` |

### 1.4 Penamaan

- Semua key JSON dan atribut `name` form = **snake_case Bahasa Indonesia, mengikuti nama kolom di skema database (`database/schema.sql`)**. ERD (draw.io) disesuaikan mengikuti skema, bukan sebaliknya.
- Tanggal: `YYYY-MM-DD`. Timestamp: `YYYY-MM-DD HH:MM:SS` (zona waktu `Asia/Jakarta`; set `date_default_timezone_set` dan `SET time_zone = '+07:00'`).
- FE yang memformat tampilan ("10 Desember 2026"). BE tidak mengirim tanggal yang sudah diformat.
- Boolean dikirim sebagai `true/false` (JSON), bukan `0/1`.
- Nilai kosong dikirim sebagai `null`, bukan string kosong.

---

## 2. Format respons

**Sukses**
```json
{ "success": true, "message": "Laporan berhasil dibuat.", "data": { }, "meta": { } }
```
`meta` hanya ada pada endpoint berpaginasi.

**Gagal**
```json
{
  "success": false,
  "message": "Data yang dikirim tidak valid.",
  "code": "VALIDATION_ERROR",
  "errors": { "email": "Format email tidak valid.", "npm": "NPM sudah terdaftar." }
}
```
- `errors` hanya untuk `VALIDATION_ERROR`. Key = `name` field form. Satu pesan per field.
- `message` selalu bahasa Indonesia, siap ditampilkan ke pengguna. Tidak boleh berisi pesan SQL / path server.

### Kode error

| HTTP | `code` | Kapan |
|---|---|---|
| 401 | `UNAUTHENTICATED` | Belum login |
| 401 | `INVALID_CREDENTIALS` | Login salah. Pesan generik: "NPM/email atau kata sandi salah." (jangan bedakan akun tidak ada vs sandi salah) |
| 403 | `FORBIDDEN` | Login tapi tidak berhak (bukan pemilik, bukan admin) |
| 403 | `ACCOUNT_SUSPENDED` | `status_akun` ≠ `aktif` |
| 403 | `CSRF_INVALID` | Token CSRF salah/tidak ada |
| 403 | `CLAIM_LIMIT_REACHED` | Pengklaim sudah mengajukan klaim sebanyak batas (`KLAIM_MAX_PER_LAPORAN`, 3) pada laporan temuan itu |
| 404 | `NOT_FOUND` | Data tidak ada, **atau** laporan disembunyikan/diarsipkan dan peminta bukan pemilik/admin |
| 405 | `METHOD_NOT_ALLOWED` | Metode HTTP tidak sesuai endpoint (mis. GET ke endpoint POST) |
| 409 | `LAPORAN_NOT_AVAILABLE` | Laporan sudah tidak bisa diklaim / diubah (status berubah) |
| 409 | `DUPLICATE_REPORT` | Sudah ada pelaporan `menunggu` dari pengguna yang sama pada laporan itu |
| 409 | `REPORT_NOT_AVAILABLE` | Pelaporan sudah ditangani/dipulihkan, atau targetnya sudah tidak ada |
| 409 | `DUPLICATE_CLAIM` | User sudah punya klaim aktif pada laporan itu |
| 413 | `FILE_TOO_LARGE` | File > 2 MB |
| 422 | `VALIDATION_ERROR` | Validasi gagal (lihat `errors`) |
| 429 | `RATE_LIMITED` | Terlalu banyak permintaan |
| 500 | `SERVER_ERROR` | Error tak terduga |

---

## 3. Enum (nilai tetap, huruf kecil)

| Field | Nilai |
|---|---|
| `role` | `mahasiswa`, `admin` |
| `status_akun` | `aktif`, `ditangguhkan` |
| `jenis_laporan` | `hilang`, `temuan` |
| `status` (laporan) | `aktif` (hilang) · `tersedia` (temuan) · `dalam_proses_klaim` · `dikembalikan` (temuan) · `ditemukan` (hilang) · `ditutup` |
| `status_klaim` | `menunggu`, `diterima`, `ditolak` |
| `status` (penyalahgunaan) | `menunggu`, `ditindaklanjuti`, `ditutup` |
| `kontak_status` (klaim, dihitung BE) | `tersedia`, `belum_diisi`, `diarsipkan`, `disembunyikan`, `tidak_berlaku` (lihat 6.5) |

Label tampilan di FE: `aktif`→"Aktif", `tersedia`→"Tersedia", `dalam_proses_klaim`→"Dalam Proses Klaim", `dikembalikan`→"Dikembalikan", `ditemukan`→"Ditemukan", `ditutup`→"Ditutup".

### Mesin status laporan (BE yang memegang, FE hanya menampilkan)

```
TEMUAN : tersedia ──(klaim diajukan)──▶ dalam_proses_klaim ──(klaim ditolak)──▶ tersedia
                                              │
                                              └──(penemu menandai serah terima)──▶ dikembalikan ──▶ [arsip otomatis]
HILANG : aktif ──(pemilik menandai)──▶ ditemukan ──▶ [arsip otomatis]
Moderasi admin : is_disembunyikan = 1 (status asli tidak diubah)
```
- Arsip otomatis = `is_diarsipkan = 1` + `tanggal_arsip = NOW()`; data tidak dihapus.
- Laporan berstatus `dalam_proses_klaim` **tidak boleh** diubah datanya atau dihapus (409).
- Laporan yang disembunyikan admin (`is_disembunyikan = 1`) **tidak boleh** diubah, dihapus, atau diubah statusnya oleh pemilik (409), supaya konten yang dimoderasi tetap ada untuk dipulihkan.

---

## 4. Daftar endpoint

`🌐` publik · `🔐` wajib login · `🛡` wajib admin. **Fase 1** = dipakai halaman yang sudah dibuat FE sekarang.

| Fase | Aksi | Method | Path | Akses |
|---|---|---|---|---|
| 1 | Daftar | POST | `auth/register.php` | 🌐 |
| 1 | Login | POST | `auth/login.php` | 🌐 |
| 1 | Logout | POST | `auth/logout.php` | 🔐 |
| 1 | Cek sesi | GET | `auth/me.php` | 🌐 |
| 1 | Lihat profil sendiri | GET | `auth/profil.php` | 🔐 |
| 1 | Ubah nomor WhatsApp | POST | `auth/profil_update.php` | 🔐 |
| 1 | Daftar kategori | GET | `kategori/list.php` | 🌐 |
| 1 | Daftar laporan aktif + cari + filter | GET | `laporan/list.php` | 🌐 |
| 1 | Detail laporan | GET | `laporan/detail.php?id_laporan=` | 🌐 |
| 1 | Buat laporan | POST | `laporan/create.php` | 🔐 |
| 1 | Ajukan klaim | POST | `klaim/create.php` | 🔐 |
| 2 | Laporan milik saya | GET | `laporan/saya.php` | 🔐 |
| 2 | Ubah data laporan | POST | `laporan/update.php` | 🔐 pemilik |
| 2 | Ubah status laporan | POST | `laporan/update_status.php` | 🔐 pemilik |
| 2 | Hapus laporan | POST | `laporan/delete.php` | 🔐 pemilik |
| 2 | Klaim masuk (pada laporan temuan saya) | GET | `klaim/masuk.php` | 🔐 |
| 2 | Klaim yang saya ajukan | GET | `klaim/saya.php` | 🔐 |
| 2 | Terima/tolak klaim | POST | `klaim/putuskan.php` | 🔐 penemu |
| 2 | Lihat bukti klaim | GET | `klaim/bukti.php?id_klaim=` | 🔐 penemu/pengklaim/admin |
| 2 | Laporkan penyalahgunaan | POST | `penyalahgunaan/create.php` | 🔐 |
| 2 | Daftar penyalahgunaan | GET | `admin/penyalahgunaan_list.php` | 🛡 |
| 2 | Tangani penyalahgunaan (moderasi) | POST | `admin/penyalahgunaan_tangani.php` | 🛡 |
| 2 | Arsip laporan | GET | `admin/arsip_list.php` | 🛡 |
| 2 | Pulihkan moderasi | POST | `admin/penyalahgunaan_pulihkan.php` | 🛡 |

---

## 5. Detail endpoint Fase 1

### 5.1 `POST auth/register.php`

| Field | Wajib | Aturan |
|---|---|---|
| `nama` | ✔ | 3–100 karakter |
| `npm` | ✔ | hanya angka, 8–12 digit, unik |
| `email` | ✔ | format email valid, maks 100, unik (case-insensitive) |
| `no_wa` | ✔ | nomor seluler Indonesia. Diterima: `081234567890`, `0812-3456-7890`, `+62 812 3456 7890`, `6281234567890`. Disimpan ternormalisasi `628…` (`62` + `8` + 8–11 digit). Tidak valid → `errors.no_wa` |
| `password` | ✔ | min 8 karakter, mengandung huruf dan angka |

- `role` **tidak pernah** diterima dari client. BE memaksa `mahasiswa`, `status_akun = aktif`.
- Simpan `password_hash()`; jangan pernah mengembalikan hash.
- **201** → `data: { "id_user": 7 }`. Tidak auto-login.
- 422 contoh: `errors: { "npm": "NPM sudah terdaftar.", "email": "Email sudah terdaftar." }`
- Akun admin **tidak** dibuat lewat endpoint. Admin dibuat manual lewat seed SQL: satu baris di tabel `user` dengan `role = 'admin'`, kata sandinya hasil `password_hash()` (bukan teks biasa). Login admin memakai `auth/login.php` yang sama.

### 5.2 `POST auth/login.php`

| Field | Wajib | Aturan |
|---|---|---|
| `identifier` | ✔ | NPM **atau** email (BE cek: ada `@` → email, selain itu → npm) |
| `password` | ✔ | tidak kosong |

**200**
```json
{ "success": true, "message": "Berhasil masuk.",
  "data": { "user": { "id_user": 7, "nama": "Adhan", "role": "mahasiswa" }, "csrf_token": "a1b2..." } }
```
Error: 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_SUSPENDED`, 429 `RATE_LIMITED` (maks 5 gagal / 15 menit per identifier+IP).
`user` **hanya** berisi `id_user`, `nama`, `role` (tanpa email/NPM/hash).

### 5.3 `GET auth/me.php`

Selalu **200** (agar tidak ada error merah di console untuk tamu).
```json
{ "success": true, "data": { "user": null, "csrf_token": null } }
```
atau `user` terisi seperti di login + `csrf_token`.

### 5.4 `POST auth/logout.php`
`session_destroy()` + hapus cookie. **200**, `data: null`.

### 5.5 `GET kategori/list.php`
```json
{ "success": true, "data": [ { "id_kategori": 1, "nama_kategori": "Dompet dan tas" } ] }
```
Diurutkan abjad, kecuali "Lainnya" paling akhir.

### 5.6 `GET laporan/list.php` (publik)

| Query | Tipe | Arti |
|---|---|---|
| `q` | string | `LIKE %q%` pada `nama_barang` (dan boleh `deskripsi`) |
| `jenis` | `hilang`\|`temuan` | kosong = semua |
| `id_kategori` | int | |
| `lokasi` | string | `LIKE %lokasi%` |
| `tanggal_dari` | `YYYY-MM-DD` | `tanggal_kejadian` ≥ nilai ini (inklusif). Opsional |
| `tanggal_sampai` | `YYYY-MM-DD` | `tanggal_kejadian` ≤ nilai ini (inklusif). Opsional |
| `page` | int ≥ 1 | default 1 |
| `limit` | int 1–50 | default 12 |

Aturan BE: hanya `is_disembunyikan = 0 AND is_diarsipkan = 0`. Urut `dibuat_pada DESC, id_laporan DESC`.
Filter tanggal: boleh hanya salah satu dari dua parameter. Format salah, tanggal yang tidak ada (mis. 31 Feb), atau `tanggal_dari` > `tanggal_sampai` → 422 `VALIDATION_ERROR` dengan `errors.tanggal_dari` / `errors.tanggal_sampai`.

```json
{ "success": true,
  "data": [ {
      "id_laporan": 12, "jenis_laporan": "temuan", "nama_barang": "Dompet Kulit Cokelat",
      "lokasi": "J1519", "tanggal_kejadian": "2026-12-10", "status": "tersedia",
      "foto_url": "uploads/laporan/9f3a1c.jpg",
      "id_kategori": 1, "nama_kategori": "Dompet dan tas" } ],
  "meta": { "page": 1, "limit": 12, "total": 37, "total_pages": 4 } }
```
- `foto_url`: path **relatif terhadap root proyek** (FE menambah prefix `../`), `null` bila tanpa foto.
- Hasil kosong = `data: []` dengan **200**, bukan 404.

### 5.7 `GET laporan/detail.php?id_laporan=12` (publik)

Semua field item list **ditambah**:
```json
{ "deskripsi": "Dompet kulit cokelat tua, ditemukan di meja dosen.",
  "dibuat_pada": "2026-12-10 09:14:00",
  "pelapor_nama": "Adhan",
  "is_pemilik": false,
  "bisa_klaim": true,
  "sudah_mengajukan_klaim": false,
  "sisa_kesempatan_klaim": 3,
  "bisa_menemukan": false,
  "bisa_diubah": false,
  "laporan_terkait": null,
  "temuan_terkait": [] }
```
- `bisa_klaim` dihitung BE: login ∧ bukan pemilik ∧ `jenis_laporan = temuan` ∧ `status = tersedia` ∧ belum punya klaim aktif ∧ `sisa_kesempatan_klaim > 0`. **FE tidak menghitung ulang**, hanya mengikuti flag ini.
- `sisa_kesempatan_klaim`: `KLAIM_MAX_PER_LAPORAN` (3) dikurangi jumlah klaim milik pengguna itu pada laporan ini (semua status), minimal 0. `null` untuk tamu, pemilik, dan laporan hilang.
- `bisa_menemukan`: login ∧ bukan pemilik ∧ `jenis_laporan = hilang` ∧ `status = aktif` ∧ tampil publik. Dipakai tombol "Saya menemukan barang ini".
- `bisa_diubah`: `true` hanya bila peminta pemilik **dan** aturan bagian 6.1 terpenuhi. Dipakai halaman ubah laporan.
- `laporan_terkait`: untuk laporan **temuan** yang menjawab laporan hilang: `{ "id_laporan": 6, "nama_barang": "Payung Lipat" }`; selain itu `null` (juga `null` bila laporan hilangnya sudah disembunyikan/diarsipkan).
- `temuan_terkait`: untuk laporan **hilang**: daftar laporan temuan yang menjawabnya (maks 20, terbaru dulu, hanya yang tampil publik), tiap item `id_laporan, nama_barang, lokasi, tanggal_kejadian, status, foto_url`. Untuk laporan temuan selalu `[]`.
- Untuk tamu: `is_pemilik=false`, `bisa_klaim=false`, `bisa_menemukan=false`, `sudah_mengajukan_klaim=false`.
- **Dilarang** mengirim `id_user`, NPM, email pelapor.
- 404 bila disembunyikan/diarsipkan dan peminta bukan pemilik/admin.

### 5.8 `POST laporan/create.php` 🔐 (multipart)

| Field | Wajib | Aturan |
|---|---|---|
| `jenis_laporan` | ✔ | `hilang` \| `temuan` |
| `nama_barang` | ✔ | 3–100 |
| `id_kategori` | ✔ | harus ada di tabel kategori |
| `deskripsi` | ✔ | 10–1000. Untuk temuan: **jangan** tulis ciri rahasia barang |
| `lokasi` | ✔ | 3–100 |
| `tanggal_kejadian` | ✔ | `YYYY-MM-DD`, tidak boleh di masa depan |
| `foto` | – | file; jpg/png/webp; maks 2 MB |
| `id_laporan_terkait` | – | hanya untuk `jenis_laporan = temuan`: id laporan hilang yang dijawab. Harus laporan `hilang`, `aktif`, tampil publik, dan bukan milik pembuat. Selain itu → 422 `errors.id_laporan_terkait` |

- Status awal: `hilang` → `aktif`, `temuan` → `tersedia`. Langsung tayang (sesuai activity diagram: tanpa verifikasi admin).
- Validasi file di BE: cek `finfo` (MIME asli), bukan ekstensi; nama file diacak; simpan di `uploads/laporan/`.
- Batas: maks **5 laporan / user / 24 jam** → 429 `RATE_LIMITED`. Yang dihitung adalah laporan **yang masih ada**; laporan yang sudah dihapus tidak dihitung (diterima untuk lingkup tugas ini).
- Laporan temuan yang bertaut **tetap tampil** di daftar temuan publik seperti laporan temuan lain.
- **201** → `data: { "id_laporan": 12 }`.

### 5.9 `POST klaim/create.php` 🔐 (multipart)

| Field | Wajib | Aturan |
|---|---|---|
| `id_laporan` | ✔ | harus laporan `temuan` |
| `deskripsi_klaim` | ✔ | 20–1000 (ciri khusus barang) |
| `bukti_klaim` | ✔ | file; jpg/png/webp; maks 2 MB |

Aturan BE (dalam **satu transaksi**, `SELECT ... FOR UPDATE` pada baris laporan):
1. Laporan harus `tersedia`; kalau tidak → 409 `LAPORAN_NOT_AVAILABLE`.
2. Pengklaim ≠ pelapor → selain itu 403 `FORBIDDEN`.
3. Jumlah klaim user yang sama pada laporan ini (semua status) < `KLAIM_MAX_PER_LAPORAN` (3) → selain itu 403 `CLAIM_LIMIT_REACHED`.
4. Belum ada klaim `menunggu` dari user yang sama → selain itu 409 `DUPLICATE_CLAIM`.
5. Simpan klaim `menunggu`, ubah laporan ke `dalam_proses_klaim` (klaim lain otomatis terkunci).
6. Bukti disimpan di `uploads/klaim/` (tidak bisa diakses langsung).

**201** → `data: { "id_klaim": 3, "status_klaim": "menunggu" }`.

### 5.10 `GET auth/profil.php` 🔐
Data milik sendiri. **200** → `data: { "nama", "npm", "email", "no_wa", "role" }` (`no_wa` boleh `null`). Tidak pernah memuat hash kata sandi. 401 bila belum login.

### 5.11 `POST auth/profil_update.php` 🔐
| Field | Wajib | Aturan |
|---|---|---|
| `no_wa` | ✔ | aturan sama dengan register |

Hanya `no_wa` yang bisa diubah (nama, NPM, email mengikuti data kampus). Butuh `X-CSRF-Token`. **200** → `data: { "no_wa": "6287712345678" }`. 422 bila tidak valid.

**Privasi nomor WhatsApp:** nomor tidak pernah dikirim di endpoint publik (`list`, `detail`) maupun `auth/me.php`. Nomor pihak lawan baru ditampilkan setelah klaim `diterima` (endpoint klaim, bagian 6.5–6.6) dan berhenti ditampilkan setelah laporan diarsipkan atau disembunyikan admin.

---

## 6. Endpoint Fase 2 

### 6.1 `GET laporan/saya.php` 🔐
Semua laporan milik pengguna, **termasuk** yang diarsipkan atau disembunyikan. Urut `dibuat_pada DESC, id_laporan DESC`. Tanpa paginasi (maks 100).
Item = field item list (5.6) ditambah:
```json
{ "dibuat_pada": "2026-12-11 09:00:00", "is_disembunyikan": false, "is_diarsipkan": false,
  "jumlah_klaim_menunggu": 1, "jumlah_temuan_terkait": 0,
  "bisa_diubah": false, "bisa_dihapus": false, "status_aksi": null }
```
- `bisa_diubah` = `bisa_dihapus` = tidak diarsipkan ∧ tidak disembunyikan ∧ tidak ada pelaporan `menunggu` ∧ `status` `aktif`/`tersedia`.
- `status_aksi`: `null` bila diarsipkan atau disembunyikan; `ditemukan` bila hilang ∧ `aktif`; `dikembalikan` bila temuan ∧ (`tersedia` ∨ (`dalam_proses_klaim` ∧ tidak ada klaim `menunggu`)); selain itu `null`.
- `jumlah_temuan_terkait`: hanya untuk laporan hilang (temuan = 0); menghitung temuan bertaut yang tampil publik.

### 6.2 `POST laporan/update.php` 🔐 pemilik
`id_laporan` + field create (5.8) **tanpa** `jenis_laporan` dan `id_laporan_terkait` (keduanya tidak bisa diganti; bila dikirim, diabaikan). `foto` opsional: kosong = foto lama dipertahankan; bila diganti, file lama dihapus.
**200** → `data: { "id_laporan": 12 }`.

### 6.3 `POST laporan/update_status.php` 🔐 pemilik
`id_laporan`, `status` (`dikembalikan` | `ditemukan`; nilai lain → 422 `errors.status`). Nilai harus sama dengan `status_aksi` saat itu, selain itu 409. Setelah sukses BE langsung mengarsipkan (`is_diarsipkan = 1`, `tanggal_arsip = NOW()`). **200** → `data: { "id_laporan", "status" }`.

### 6.4 `POST laporan/delete.php` 🔐 pemilik
`id_laporan`. Hapus permanen beserta klaimnya; file foto dan bukti klaim ikut dihapus. Menghapus laporan **hilang** yang punya temuan terkait hanya melepas tautan (`id_laporan_terkait = NULL`); laporan temuannya tetap ada. **200** → `data: null`.

**Error 6.2–6.4** (semuanya dalam satu transaksi, `SELECT ... FOR UPDATE`): laporan tidak ada → 404; bukan pemilik → 403 (404 bila laporan itu disembunyikan/diarsipkan dan peminta bukan admin); aksi tidak diizinkan oleh aturan 6.1 → 409 `LAPORAN_NOT_AVAILABLE`.

### 6.5 `GET klaim/masuk.php` 🔐
Klaim yang masuk pada laporan **temuan milik pengguna** (semua status, termasuk pada laporan yang sudah diarsipkan atau disembunyikan, sebagai riwayat). Urut: `menunggu` dahulu, lalu `dibuat_pada DESC, id_klaim DESC`. Tanpa paginasi (maks 100). Pengguna tanpa laporan temuan (termasuk admin) mendapat `data: []`.
```json
{ "id_klaim": 2, "id_laporan": 9, "nama_barang": "Charger Laptop", "nama_pengklaim": "Rani",
  "deskripsi_klaim": "...", "bukti_url": "klaim/bukti.php?id_klaim=2", "status_klaim": "menunggu",
  "alasan_penolakan": null, "dibuat_pada": "2026-12-12 08:30:00", "diputuskan_pada": null,
  "bisa_diputuskan": true, "kontak_status": "tidak_berlaku", "no_wa_pengklaim": null }
```
- `bukti_url` = **URL endpoint** (bagian 6.8), relatif terhadap `API_BASE` (FE menambah prefix `../api/`); bukan path file di disk.
- `bisa_diputuskan` (dihitung BE) = `status_klaim = menunggu` ∧ laporan tidak disembunyikan admin. Bila `menunggu` tetapi `false`, laporan sedang disembunyikan (6.7 akan menolak dengan 409); FE menampilkan penjelasan, bukan tombol.
- **Aturan kontak WhatsApp** (berlaku juga untuk 6.6), dihitung BE dengan satu fungsi bersama. `kontak_status` memberi alasan kenapa nomor ada atau tidak, supaya FE tidak menebak dari `null`. Urutan pemeriksaan:

| `kontak_status` | Kondisi | `no_wa_*` |
|---|---|---|
| `tidak_berlaku` | `status_klaim` bukan `diterima` | `null` |
| `diarsipkan` | `diterima` ∧ laporan sudah diarsipkan (serah terima selesai) | `null` |
| `disembunyikan` | `diterima` ∧ laporan disembunyikan admin | `null` |
| `belum_diisi` | `diterima` ∧ pihak lawan belum mengisi `no_wa` (akun lama) | `null` |
| `tersedia` | `diterima` ∧ selain di atas | nomor pihak lawan (`628…`) |

- `no_wa_pengklaim` = nomor pengklaim (dilihat penemu). **Dilarang** mengirim NPM, email, atau `id_user` pengklaim.

### 6.6 `GET klaim/saya.php` 🔐
Klaim yang diajukan pengguna. Urut `dibuat_pada DESC, id_klaim DESC` (tanpa pengurutan khusus status). Tanpa paginasi (maks 100).
```json
{ "id_klaim": 2, "id_laporan": 9, "nama_barang": "Charger Laptop", "status_klaim": "ditolak",
  "alasan_penolakan": "Ciri yang disebut tidak cocok.", "dibuat_pada": "2026-12-12 08:30:00",
  "diputuskan_pada": "2026-12-12 10:05:00", "kontak_status": "tidak_berlaku", "no_wa_penemu": null }
```
`kontak_status` dan `no_wa_penemu` mengikuti aturan di 6.5 (`no_wa_penemu` = nomor pelapor temuan). Tidak mengirim identitas penemu selain itu.

### 6.7 `POST klaim/putuskan.php` 🔐 penemu
| Field | Aturan |
|---|---|
| `id_klaim` | wajib |
| `keputusan` | `diterima` \| `ditolak`; nilai lain → 422 `errors.keputusan` |
| `alasan_penolakan` | wajib bila `ditolak`, 10–300 karakter (→ 422 `errors.alasan_penolakan`); diabaikan bila `diterima` |

- Klaim tidak ada → 404 · bukan pemilik laporan → 403 `FORBIDDEN` (404 bila laporan disembunyikan/diarsipkan dan peminta bukan admin; admin bukan pemilik tetap 403) · klaim sudah bukan `menunggu` → 409 `LAPORAN_NOT_AVAILABLE` · laporan sedang disembunyikan admin → 409 `LAPORAN_NOT_AVAILABLE` (konten yang dimoderasi dikunci sampai dipulihkan).
- `ditolak` → `alasan_penolakan` disimpan, laporan kembali `tersedia`. `diterima` → laporan tetap `dalam_proses_klaim` sampai penemu menandai `dikembalikan` (6.3).
- Mengisi `diputuskan_pada = NOW()`. **200** → `data: { "id_klaim": 2, "status_klaim": "ditolak" }`.
- **Urutan kunci** (hindari deadlock dengan `klaim/create.php` dan `laporan/update_status.php`, yang mengunci laporan dulu): baca `id_laporan` dari klaim (SELECT biasa) → `SELECT ... FOR UPDATE` baris laporan → kunci dan cek ulang baris klaim → ubah. Semua dalam satu transaksi.
- **Keterbatasan yang diketahui:** keputusan `diterima` tidak bisa dibatalkan; satu-satunya kelanjutan adalah menandai `dikembalikan`. Bila salah terima, laporan tidak punya jalan keluar selain dihapus admin atau diselesaikan. Sengaja tidak ditambah fiturnya di lingkup tugas ini.

### 6.8 `GET klaim/bukti.php?id_klaim=` 🔐
Menyajikan foto bukti klaim. Hanya penemu (pemilik laporan), pengklaim, dan admin; selain itu 403 `FORBIDDEN`; klaim tidak ada atau berkas tidak ada → 404. Berhak mengakses sepanjang klaim ada, apa pun status klaim atau laporannya (diarsipkan/disembunyikan).
- Respons **bukan JSON** pada sukses: isi gambar dengan `Content-Type` dari MIME asli berkas (`finfo`, bukan ekstensi), `X-Content-Type-Options: nosniff`, `Cache-Control: private`.
- BE memvalidasi `bukti_url` dari database terhadap pola `^uploads/klaim/[a-f0-9]+\.(jpg|png|webp)$` sebelum membaca berkas. `uploads/klaim/` tetap tertutup `.htaccess`.
- Dipakai langsung sebagai `src` gambar, jadi cookie sesi harus ikut (satu origin).

### 6.9 `POST penyalahgunaan/create.php` 🔐
| Field | Aturan |
|---|---|
| `id_laporan_target` | wajib; laporan harus tampil publik (selain itu 404) |
| `alasan` | 10–500 karakter (→ 422 `errors.alasan`) |

BE mengisi sendiri `id_pelapor` (sesi) dan `id_user_target` (pemilik laporan). Laporan sendiri atau milik admin → 403 `FORBIDDEN` · sudah punya pelaporan `menunggu` pada laporan yang sama → 409 `DUPLICATE_REPORT` · maks **10 pelaporan / pengguna / 24 jam** → 429 `RATE_LIMITED`. **201** → `data: { "id_pelaporan" }`.

Selama ada pelaporan `menunggu`, pemilik **tidak bisa mengubah atau menghapus** laporan itu (6.2, 6.4 → 409; `bisa_diubah`/`bisa_dihapus` = `false`; `laporan/saya.php` mengirim `sedang_dilaporkan = true`). Menandai selesai (6.3) tetap boleh.

`laporan/detail.php` menambah `bisa_dilaporkan` (login ∧ bukan pemilik ∧ pemilik bukan admin ∧ tampil publik ∧ belum punya pelaporan `menunggu`) dan `sudah_melaporkan`.

### 6.10 `GET admin/penyalahgunaan_list.php` 🛡
Query: `status` (`menunggu`|`ditindaklanjuti`|`ditutup`, kosong = semua; lainnya → 422), `page`, `limit` (default 20, maks 50). Berpaginasi. Urut: `menunggu` dahulu, lalu `dibuat_pada DESC, id_pelaporan DESC`.
```json
{ "id_pelaporan": 1, "status": "menunggu", "alasan": "...", "dibuat_pada": "...", "ditangani_pada": null,
  "catatan_admin": null, "pelapor_nama": "Adhan", "id_laporan_target": 5, "nama_barang": "Jaket Denim",
  "is_disembunyikan": false, "nama_user_target": "Rani", "status_akun_target": "aktif",
  "tindakan": null, "dipulihkan_pada": null, "bisa_dipulihkan": false }
```
Bila laporan target sudah dihapus: `id_laporan_target`, `nama_barang` = `null`, `is_disembunyikan` = `false`. Tidak mengirim `id_user_target` atau data pribadi lain.

### 6.11 `POST admin/penyalahgunaan_tangani.php` 🛡
| Field | Aturan |
|---|---|
| `id_pelaporan` | wajib; tidak ada → 404; status bukan `menunggu` → 409 `REPORT_NOT_AVAILABLE` |
| `terbukti` | `ya` \| `tidak` |
| `yang_dilanggar` | wajib bila `ya`: `konten` \| `akun` |
| `catatan_admin` | opsional, maks 300 |

`konten` → `laporan_barang.is_disembunyikan = 1` · `akun` → `user.status_akun = 'ditangguhkan'` · keduanya mengisi `tindakan`, status `ditindaklanjuti`. `tidak` → `ditutup`. Selalu mengisi `id_admin`, `ditangani_pada`. Target sudah dihapus → 409 `REPORT_NOT_AVAILABLE` (hanya bisa ditutup untuk `konten`); target akun admin → 403. Kolom `status` laporan barang tidak diubah. **200** → `data: { "id_pelaporan", "status" }`.

### 6.12 `GET admin/arsip_list.php` 🛡
Query: `q` (nama barang), `page`, `limit` (default 12, maks 50). Item = item list ditambah `tanggal_arsip`, `pelapor_nama`. Urut `tanggal_arsip DESC, id_laporan DESC`. Semua arsip tampil, termasuk yang disembunyikan atau milik akun ditangguhkan.

### 6.13 `POST admin/penyalahgunaan_pulihkan.php` 🛡
`id_pelaporan`: harus `ditindaklanjuti` dan belum dipulihkan (selain itu 409 `REPORT_NOT_AVAILABLE`). `konten` → `is_disembunyikan = 0`; `akun` → `status_akun = 'aktif'`. Semua pelaporan `ditindaklanjuti` dengan target dan `tindakan` yang sama dan belum dipulihkan diisi `dipulihkan_pada`. **200** → `data: { "id_pelaporan", "jumlah_dipulihkan" }`.

Urutan kunci 6.11/6.13: baris laporan → baris user → baris pelaporan.

### 6.14 Dampak penangguhan akun
- Akun ditangguhkan diperlakukan sebagai tamu; login → 403 `ACCOUNT_SUSPENDED`.
- Laporannya tidak tampil publik (daftar, detail, temuan terkait, tautan temuan, klaim baru → 404). Data tidak diubah.
- Nomor WhatsApp pemilik/pengklaim yang ditangguhkan tidak dikirim (`kontak_status = disembunyikan`).
- Klaim `menunggu` dari pengklaim yang ditangguhkan: penemu hanya bisa **menolak**. `klaim/masuk.php` menambah `bisa_diterima`; menerima → 409 `LAPORAN_NOT_AVAILABLE`.

---

## 7. Keamanan (wajib kedua sisi)

**BE**
- Semua query pakai **PDO prepared statement**. Tidak ada string SQL yang disambung dengan input.
- `password_hash(PASSWORD_DEFAULT)` / `password_verify`.
- Otorisasi dicek **di setiap endpoint** (pemilik/admin), bukan hanya disembunyikan di UI.
- Folder `uploads/klaim/` dan `api/_lib/` di-deny lewat `.htaccess` (`Require all denied`).
- `display_errors = Off` di produksi; error dicatat ke log, respons tetap `SERVER_ERROR` generik.

**FE**
- Data dari API **tidak pernah** dimasukkan lewat `innerHTML`. Gunakan `textContent` / helper `el()`.
- Validasi FE hanyalah kenyamanan. BE tetap memvalidasi ulang semuanya.
- Parameter `next` pada redirect login hanya menerima nama file `.html` lokal (cegah open redirect).

---

## 8. Perubahan skema dan ERD

**Keputusan:** nama tabel dan kolom mengikuti skema database (`database/schema.sql`). ERD di draw.io disesuaikan mengikuti skema.

Perubahan yang sudah masuk skema:

| # | Perubahan | Alasan |
|---|---|---|
| 1 | Kolom `user.nim` → **`npm`** | Kampus memakai istilah NPM |
| 2 | Tambah `user.no_wa` (boleh kosong) | Kontak serah terima (Keputusan #1) |
| 3 | Tambah `laporan_barang.id_laporan_terkait` (boleh kosong, FK ke `laporan_barang`, `ON DELETE SET NULL`) | Laporan temuan yang menjawab laporan hilang (Keputusan #2) |
| 4 | `laporan_barang.status` = ENUM sesuai bagian 3 | Mencegah typo status |
| 5 | Index list publik, UNIQUE `user(email)`, UNIQUE `user(npm)` | Performa dan keunikan |
| 6 | UNIQUE parsial: satu klaim `menunggu` per `(id_laporan, id_pengklaim)` | Cegah klaim ganda |

Database yang sudah dibuat dari skema lama diperbarui lewat file di `database/migrations/` (jalankan sekali, berurutan). Database baru cukup mengimpor `schema.sql`.

Selisih ERD (draw.io) terhadap skema yang perlu disesuaikan:

| ERD lama | Skema database |
|---|---|
| `User.nim`, `password_hash` | `npm`, `password` |
| PengajuanKlaim | tabel `klaim` |
| `bukti_klaim`, `diajukan_pada`, `diperiksa_pada` | `bukti_url`, `dibuat_pada`, `diputuskan_pada` |
| LaporanBarang.`foto` | `foto_url` |
| LaporanPenyalahgunaan | tabel `pelaporan_penyalahgunaan` |
| (belum ada) | `user.no_wa`, `laporan_barang.id_laporan_terkait`, tabel `percobaan_login`, kolom `klaim.aktif_key` |

---

## 9. Keputusan kelompok (disepakati)

| # | Keputusan | Rancangan akhir | Dikerjakan di |
|---|---|---|---|
| 1 | Kontak penemu ↔ pengklaim | WhatsApp. `user.no_wa` **wajib saat daftar**, bisa diubah di halaman Profil. Nomor tampil ke kedua pihak hanya setelah klaim `diterima`, dan berhenti tampil setelah laporan diarsipkan | Bagian 0 (daftar, profil), Bagian B (tampilan) |
| 2 | Aksi penemu pada laporan hilang | Tombol **"Saya menemukan barang ini"** di halaman **detail** laporan hilang (kartu hanya untuk navigasi, sama seperti klaim yang juga ada di detail). Form temuan **ditautkan** lewat `id_laporan_terkait`. Pemilik laporan hilang melihat daftar "Barang temuan terkait" dan jumlahnya. Laporan temuan bertaut **tetap tampil** di daftar temuan publik | Bagian 0 |
| 3 | Batas klaim | Maks **3 klaim per pengguna per laporan temuan** (semua status dihitung). Lewat batas → 403 `CLAIM_LIMIT_REACHED`; `bisa_klaim = false`; `sisa_kesempatan_klaim` menunjukkan sisa | Bagian 0 |
| 4 | Label laporan hilang | `aktif` (bukan `tersedia`). Desainer menyesuaikan label di Figma | – |
| 5 | Filter tanggal | Rentang: `tanggal_dari` dan `tanggal_sampai` (opsional, inklusif) | Bagian 0 |
| 6 | Halaman di luar Figma | Tampilannya diatur tim FE | Bagian 0, A, B, C |

Keputusan tambahan:

| Topik | Rancangan |
|---|---|
| Pemulihan moderasi | Admin dapat **memulihkan** konten yang disembunyikan atau akun yang ditangguhkan. Memulihkan salah satu laporan penyalahgunaan memulihkan targetnya dan menandai semua laporan penyalahgunaan terkait sebagai dipulihkan (Bagian C) |
| Penangguhan akun | Laporan milik akun yang ditangguhkan otomatis tidak tampil di publik (kondisi query, data tidak diubah satu per satu). Tampil lagi saat akun diaktifkan (Bagian C) |
| Admin | Dibuat manual lewat seed SQL; tidak ada endpoint pendaftaran admin |
