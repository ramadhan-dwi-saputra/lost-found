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

- Semua key JSON dan atribut `name` form = **snake_case Bahasa Indonesia, sama persis dengan kolom ERD**.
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
| 404 | `NOT_FOUND` | Data tidak ada, **atau** laporan disembunyikan/diarsipkan dan peminta bukan pemilik/admin |
| 405 | `METHOD_NOT_ALLOWED` | Metode HTTP tidak sesuai endpoint (mis. GET ke endpoint POST) |
| 409 | `LAPORAN_NOT_AVAILABLE` | Laporan sudah tidak bisa diklaim / diubah (status berubah) |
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

Label tampilan di FE: `aktif`→"Aktif", `tersedia`→"Tersedia", `dalam_proses_klaim`→"Dalam Proses Klaim", `dikembalikan`→"Dikembalikan", `ditemukan`→"Ditemukan", `ditutup`→"Ditutup".

### Mesin status laporan (BE yang memegang, FE hanya menampilkan)

```
TEMUAN : tersedia ──(klaim diajukan)──▶ dalam_proses_klaim ──(klaim ditolak)──▶ tersedia
                                              │
                                              └──(penemu menandai serah terima)──▶ dikembalikan ──▶ [arsip otomatis]
HILANG : aktif ──(pemilik menandai)──▶ ditemukan ──▶ [arsip otomatis]
Moderasi admin : status apa pun ──▶ ditutup / is_disembunyikan = 1
```
- Arsip otomatis = `is_diarsipkan = 1` + `tanggal_arsip = NOW()`; data tidak dihapus.
- Laporan berstatus `dalam_proses_klaim` **tidak boleh** diubah datanya atau dihapus (409).

---

## 4. Daftar endpoint

`🌐` publik · `🔐` wajib login · `🛡` wajib admin. **Fase 1** = dipakai halaman yang sudah dibuat FE sekarang.

| Fase | Aksi | Method | Path | Akses |
|---|---|---|---|---|
| 1 | Daftar | POST | `auth/register.php` | 🌐 |
| 1 | Login | POST | `auth/login.php` | 🌐 |
| 1 | Logout | POST | `auth/logout.php` | 🔐 |
| 1 | Cek sesi | GET | `auth/me.php` | 🌐 |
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

---

## 5. Detail endpoint Fase 1

### 5.1 `POST auth/register.php`

| Field | Wajib | Aturan |
|---|---|---|
| `nama` | ✔ | 3–100 karakter |
| `npm` | ✔ | hanya angka, 8–12 digit, unik |
| `email` | ✔ | format email valid, maks 100, unik (case-insensitive) |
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
| `tanggal` | `YYYY-MM-DD` | `tanggal_kejadian` sama persis `[USULAN: ganti jadi rentang tanggal_dari/tanggal_sampai]` |
| `page` | int ≥ 1 | default 1 |
| `limit` | int 1–50 | default 12 |

Aturan BE: hanya `is_disembunyikan = 0 AND is_diarsipkan = 0`. Urut `dibuat_pada DESC, id_laporan DESC`.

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
  "sudah_mengajukan_klaim": false }
```
- `bisa_klaim` dihitung BE: login ∧ bukan pemilik ∧ `jenis_laporan = temuan` ∧ `status = tersedia` ∧ belum punya klaim aktif. **FE tidak menghitung ulang**, hanya mengikuti flag ini.
- Untuk tamu: `is_pemilik=false`, `bisa_klaim=false`, `sudah_mengajukan_klaim=false`.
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

- Status awal: `hilang` → `aktif`, `temuan` → `tersedia`. Langsung tayang (sesuai activity diagram: tanpa verifikasi admin).
- Validasi file di BE: cek `finfo` (MIME asli), bukan ekstensi; nama file diacak; simpan di `uploads/laporan/`.
- Batas: maks **5 laporan / user / 24 jam** → 429 `RATE_LIMITED`.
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
3. Belum ada klaim `menunggu` dari user yang sama → selain itu 409 `DUPLICATE_CLAIM`.
4. Simpan klaim `menunggu`, ubah laporan ke `dalam_proses_klaim` (klaim lain otomatis terkunci).
5. Bukti disimpan di `uploads/klaim/` (tidak bisa diakses langsung).

**201** → `data: { "id_klaim": 3, "status_klaim": "menunggu" }`.

---

## 6. Endpoint Fase 2 (garis besar, usulan; dirinci di branch fase 2 dan dibahas setelah fase 1 disepakati)

- `laporan/saya.php` → list milik sendiri, termasuk yang `is_disembunyikan` (beri flag), + `jumlah_klaim_menunggu`.
- `laporan/update.php` → field sama dengan create + `id_laporan`; 409 bila `dalam_proses_klaim`.
- `laporan/update_status.php` → `id_laporan`, `status`. Transisi yang boleh: temuan `dikembalikan`, hilang `ditemukan`. Setelah itu BE mengarsipkan otomatis.
- `klaim/putuskan.php` → `id_klaim`, `keputusan` (`diterima`|`ditolak`), `alasan_penolakan` (wajib bila ditolak, 10–300). Ditolak → laporan kembali `tersedia`. Diterima → laporan tetap `dalam_proses_klaim` sampai penemu menandai `dikembalikan`.
- `klaim/bukti.php` → BE cek hak akses lalu `readfile()` dengan `Content-Type` yang benar.
- `penyalahgunaan/create.php` → `id_laporan_target` **atau** `id_user_target`, `alasan` (10–500).
- `admin/penyalahgunaan_tangani.php` → `id_pelaporan`, `terbukti` (`ya`|`tidak`), bila ya: `yang_dilanggar` (`konten`|`akun`), `catatan_admin`. Konten → `is_disembunyikan=1`; akun → `status_akun='ditangguhkan'`; status penyalahgunaan `ditindaklanjuti`. Tidak terbukti → `ditutup`.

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

## 8. Usulan perubahan ERD

| # | Perubahan | Alasan |
|---|---|---|
| 1 | Kolom `user.nim` → **`npm`** | Kampus memakai istilah NPM; label UI sudah "NPM". Kalau tidak diganti, BE tetap memetakan field API `npm` ke kolom `nim` |
| 2 | Tambah `user.no_wa` `[USULAN]` | Lihat Keputusan #1 di bawah |
| 3 | `laporan_barang.status` = ENUM sesuai bagian 3 | Mencegah typo status |
| 4 | Index: `laporan_barang(is_disembunyikan, is_diarsipkan, jenis_laporan, dibuat_pada)`, UNIQUE `user(email)`, UNIQUE `user(npm)` | Performa list + keunikan |
| 5 | UNIQUE parsial: satu klaim `menunggu` per `(id_laporan, id_pengklaim)` | Cegah klaim ganda (selain cek di kode) |

---

## 9. Keputusan yang harus disepakati kelompok

1. **Cara kontak penemu ↔ pengklaim.** Activity diagram menyebut serah terima "di luar website", tetapi ERD tidak punya data kontak sama sekali. Usulan: tambah `no_wa` di user (wajib saat daftar), ditampilkan ke pihak lawan **hanya setelah klaim `diterima`**.
2. **Laporan barang hilang: apa tindakan penemu?** Use case hanya punya klaim untuk barang temuan. Usulan: tombol "Saya menemukan barang ini" → membuka form laporan temuan yang ditautkan, atau menampilkan kontak pemilik.
3. **Batas klaim ditolak.** Boleh mengajukan ulang? Usulan: maks 3 klaim per user per laporan.
4. **Status laporan hilang di Figma** tertulis "Tersedia", sedangkan activity diagram menulis "Aktif". Kontrak ini memakai `aktif`; desainer perlu menyesuaikan label.
5. **Filter tanggal**: satu tanggal persis atau rentang?
6. **Halaman yang belum ada di Figma.** Sudah dibuat FE di fase 1: Buat Laporan dan Modal Klaim (di halaman detail). Direncanakan di fase 2: Laporan Saya, Klaim Masuk, Klaim Saya, Lapor Penyalahgunaan, Panel Admin. Desainer perlu menyetujui tampilannya.
