/* Backend palsu untuk pengembangan FE tanpa PHP. Aktif jika APP_CONFIG.USE_MOCK = true.
   Meniru kontrak di KESEPAKATAN-FE-BE.md (format respons, kode error, flag bisa_klaim, dst). */
(function () {
  const LF = (window.LF = window.LF || {});
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const ok = (data, message, meta) => ({ success: true, message: message || 'OK', data, ...(meta ? { meta } : {}) });
  const fail = (status, code, message, errors) => { throw new LF.ApiError(status, { success: false, code, message, errors }); };

  const kategori = ['Dompet dan tas', 'Kunci', 'Elektronik', 'Pakaian', 'Dokumen dan kartu', 'Botol dan alat makan', 'Lainnya']
    .map((n, i) => ({ id_kategori: i + 1, nama_kategori: n }));
  const kat = (id) => kategori.find((k) => k.id_kategori === Number(id));

  const users = [
    { id_user: 1, nama: 'Adhan', npm: '50423001', email: 'adhan@mail.com', no_wa: '6281200000001', password: 'password123', role: 'mahasiswa' },
    { id_user: 2, nama: 'Admin', npm: null, email: 'admin@lostfound.test', no_wa: null, password: 'admin12345', role: 'admin' },
    { id_user: 3, nama: 'Rani', npm: '50423002', email: 'rani@mail.com', no_wa: '6281200000003', password: 'password123', role: 'mahasiswa' },
  ];
  const mk = (id, jenis, nama, lokasi, tgl, status, idk, uid, desk) => ({
    id_laporan: id, id_user: uid, jenis_laporan: jenis, nama_barang: nama, lokasi, tanggal_kejadian: tgl, status,
    id_kategori: idk, id_laporan_terkait: null, deskripsi: desk, foto_url: null, dibuat_pada: tgl + ' 09:00:00',
    is_disembunyikan: false, is_diarsipkan: false,
  });
  const laporan = [
    mk(1, 'temuan', 'Dompet Kulit Cokelat', 'J1519', '2026-12-10', 'tersedia', 1, 3, 'Dompet kulit warna cokelat tua, ditemukan di meja dosen. Isi dompet belum diperiksa oleh penemu.'),
    mk(2, 'hilang', 'Kunci Motor Honda Vario', 'J1320', '2026-12-08', 'aktif', 2, 1, 'Kunci motor dengan gantungan kunci karakter kucing. Hilang sekitar waktu istirahat siang.'),
    mk(3, 'temuan', 'Tumbler Stanley', 'J1220', '2026-11-20', 'dalam_proses_klaim', 6, 3, 'Tumbler warna hijau tua ditemukan di koridor lantai 2.'),
    mk(4, 'temuan', 'Kartu Mahasiswa', 'J1419', '2026-11-09', 'tersedia', 5, 3, 'Kartu mahasiswa ditemukan di dekat tangga. Nama pemilik sengaja tidak ditulis di sini.'),
    mk(5, 'temuan', 'Jaket Denim', 'J1101', '2026-11-05', 'tersedia', 4, 3, 'Jaket denim biru ukuran M tertinggal di kursi kelas.'),
    mk(6, 'hilang', 'Payung Lipat', 'Kantin', '2026-11-03', 'aktif', 7, 1, 'Payung lipat warna hitam, hilang di kantin.'),
    mk(7, 'temuan', 'Earphone Pink', 'Perpustakaan', '2026-10-30', 'tersedia', 3, 3, 'Earphone kabel warna pink dalam kotak kecil.'),
    mk(8, 'hilang', 'Flashdisk Merah', 'Lab 3', '2026-10-28', 'aktif', 3, 3, 'Flashdisk merah 32GB berisi tugas akhir.'),
    mk(9, 'temuan', 'Payung Hitam Lipat', 'Kantin', '2026-11-04', 'tersedia', 7, 3, 'Payung lipat hitam ditemukan di dekat kantin. Menjawab laporan hilang Payung Lipat.'),
  ];
  laporan[8].id_laporan_terkait = 6;
  // Contoh status terkunci milik Adhan: disembunyikan admin, dan sudah diarsipkan (ditandai dikembalikan).
  laporan.push(mk(10, 'hilang', 'Kacamata Hitam', 'Aula', '2026-12-01', 'aktif', 7, 1, 'Kacamata hitam bingkai tebal, hilang setelah acara seminar.'));
  laporan[9].is_disembunyikan = true;
  laporan.push(mk(11, 'temuan', 'Kartu Parkir', 'Gerbang Utama', '2026-11-12', 'dikembalikan', 5, 1, 'Kartu parkir ditemukan di dekat portal dan sudah diserahkan ke pemiliknya.'));
  laporan[10].is_diarsipkan = true;
  laporan[10].tanggal_arsip = '2026-11-13 15:00:00';
  // Riwayat klaim. Adhan: 3x ditolak di laporan 4, 1x di laporan 5, 1x diterima di laporan 3 (milik Rani).
  // Rani: 1x diterima di laporan 11 (milik Adhan, sudah diarsipkan).
  const BUKTI_MOCK = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220"><rect width="320" height="220" fill="#ccfbf1"/><text x="160" y="116" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#0f766e">Foto bukti (mock)</text></svg>');
  const ALASAN_MOCK = 'Ciri yang disebutkan tidak cocok dengan barang.';
  const kl = (id, idLap, idUser, status, dibuat, putus) => ({
    id_klaim: id, id_laporan: idLap, id_pengklaim: idUser, status_klaim: status,
    deskripsi_klaim: 'Ada goresan kecil di sudut barang dan ada stiker di bagian dalam.', bukti_url: BUKTI_MOCK,
    alasan_penolakan: status === 'ditolak' ? ALASAN_MOCK : null, dibuat_pada: dibuat, diputuskan_pada: putus || null,
  });
  const klaim = [
    kl(1, 4, 1, 'ditolak', '2026-11-12 10:00:00', '2026-11-12 12:00:00'),
    kl(2, 4, 1, 'ditolak', '2026-11-14 10:00:00', '2026-11-14 12:00:00'),
    kl(3, 4, 1, 'ditolak', '2026-11-16 10:00:00', '2026-11-16 12:00:00'),
    kl(4, 5, 1, 'ditolak', '2026-11-10 10:00:00', '2026-11-10 12:00:00'),
    kl(5, 3, 1, 'diterima', '2026-11-22 09:00:00', '2026-11-23 09:00:00'),
    kl(6, 11, 3, 'diterima', '2026-11-13 09:00:00', '2026-11-13 15:00:00'),
  ];
  const MAX_KLAIM = 3;
  users.forEach((x) => { x.status_akun = 'aktif'; });
  const pelaporan = [
    { id_pelaporan: 1, id_pelapor: 1, id_laporan_target: 5, id_user_target: 3, alasan: 'Foto dan deskripsi tidak sesuai dengan barang.',
      status: 'menunggu', catatan_admin: null, dibuat_pada: '2026-12-11 10:00:00', ditangani_pada: null, tindakan: null, dipulihkan_pada: null },
  ];
  const aktif = (id) => { const u = users.find((x) => x.id_user === id); return !!u && u.status_akun === 'aktif'; };
  const tampil = (l) => !l.is_disembunyikan && !l.is_diarsipkan && aktif(l.id_user);
  const dilaporkan = (l) => pelaporan.some((p) => p.id_laporan_target === l.id_laporan && p.status === 'menunggu');
  const needAdmin = () => { const u = needLogin(); if (u.role !== 'admin') fail(403, 'FORBIDDEN', 'Khusus admin.'); return u; };
  const halaman = (rows, p, def) => {
    const page = Math.max(1, Number(p.page) || 1), n = Number(p.limit), limit = n >= 1 ? Math.min(50, n) : def;
    return [rows.slice((page - 1) * limit, page * limit), { page, limit, total: rows.length, total_pages: Math.max(1, Math.ceil(rows.length / limit)) }];
  };
  let seqLaporan = laporan.length, seqKlaim = klaim.length, seqUser = users.length;
  // Aturan klaim (sama dengan KESEPAKATAN-FE-BE.md 6.5-6.8; kontak dihitung seperti BE)
  const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
  const kontakDari = (k, l, lawan) => {
    if (k.status_klaim !== 'diterima') return ['tidak_berlaku', null];
    if (l.is_diarsipkan) return ['diarsipkan', null];
    if (l.is_disembunyikan || lawan.status_akun !== 'aktif') return ['disembunyikan', null];
    if (!lawan.no_wa) return ['belum_diisi', null];
    return ['tersedia', lawan.no_wa];
  };
  const byId = (id) => users.find((x) => x.id_user === id);
  const laporanDari = (k) => laporan.find((l) => l.id_laporan === k.id_laporan);
  const waNorm = (raw) => {
    let d = String(raw || '').replace(/[\s\-().]/g, '');
    if (d.startsWith('+')) d = d.slice(1);
    if (!/^\d+$/.test(d)) return null;
    if (d.startsWith('0')) d = '62' + d.slice(1); else if (!d.startsWith('62')) return null;
    return /^628\d{8,11}$/.test(d) ? d : null;
  };
  const WA_MSG = 'Nomor WhatsApp tidak valid. Contoh: 081234567890.';

  // sessionStorage bisa tidak tersedia (mis. beberapa mode file://); fallback ke memori.
  const mem = {};
  const store = {
    get: (k) => { try { return sessionStorage.getItem(k); } catch (e) { return mem[k] || null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (e) { mem[k] = String(v); } },
    del: (k) => { try { sessionStorage.removeItem(k); } catch (e) { delete mem[k]; } },
  };
  const sessUser = () => {
    const id = Number(store.get('lf_mock_user'));
    return users.find((u) => u.id_user === id && u.status_akun === 'aktif') || null;
  };
  const pub = (u) => ({ id_user: u.id_user, nama: u.nama, role: u.role });
  const needLogin = () => { const u = sessUser(); if (!u) fail(401, 'UNAUTHENTICATED', 'Silakan masuk terlebih dahulu.'); return u; };
  const item = (l) => ({
    id_laporan: l.id_laporan, jenis_laporan: l.jenis_laporan, nama_barang: l.nama_barang, lokasi: l.lokasi,
    tanggal_kejadian: l.tanggal_kejadian, status: l.status, foto_url: l.foto_url,
    id_kategori: l.id_kategori, nama_kategori: kat(l.id_kategori).nama_kategori,
  });
  // Aturan kelola laporan (sama dengan KESEPAKATAN-FE-BE bagian 6.1)
  const canEdit = (l) => !l.is_diarsipkan && !l.is_disembunyikan && !dilaporkan(l) && ['aktif', 'tersedia'].includes(l.status);
  const menunggu = (l) => klaim.filter((k) => k.id_laporan === l.id_laporan && k.status_klaim === 'menunggu').length;
  const statusAksi = (l) => {
    if (l.is_diarsipkan || l.is_disembunyikan) return null;
    if (l.jenis_laporan === 'hilang') return l.status === 'aktif' ? 'ditemukan' : null;
    return l.status === 'tersedia' || (l.status === 'dalam_proses_klaim' && menunggu(l) === 0) ? 'dikembalikan' : null;
  };
  const ownReport = (id) => {
    const u = needLogin(), l = laporan.find((x) => x.id_laporan === Number(id));
    if (!l || ((l.is_disembunyikan || l.is_diarsipkan) && l.id_user !== u.id_user && u.role !== 'admin')) fail(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
    if (l.id_user !== u.id_user) fail(403, 'FORBIDDEN', 'Anda bukan pemilik laporan ini.');
    return l;
  };
  const imgErr = (f) => (f && f.size > 2 * 1024 * 1024 ? 'Ukuran file maksimal 2 MB.' : null);

  const routes = {
    'GET auth/me.php': () => { const u = sessUser(); return ok({ user: u ? pub(u) : null, csrf_token: u ? 'mock-csrf' : null }); },
    'POST auth/login.php': (p, b) => {
      const id = String(b.identifier || '').trim().toLowerCase();
      const u = users.find((x) => (x.email.toLowerCase() === id || x.npm === id) && x.password === b.password);
      if (!u) fail(401, 'INVALID_CREDENTIALS', 'NPM/email atau kata sandi salah.');
      if (u.status_akun !== 'aktif') fail(403, 'ACCOUNT_SUSPENDED', 'Akun Anda sedang ditangguhkan. Hubungi admin.');
      store.set('lf_mock_user', u.id_user);
      return ok({ user: pub(u), csrf_token: 'mock-csrf' }, 'Berhasil masuk.');
    },
    'POST auth/logout.php': () => { store.del('lf_mock_user'); return ok(null, 'Berhasil keluar.'); },
    'POST auth/register.php': (p, b) => {
      const errors = {};
      if (users.some((u) => u.npm === b.npm)) errors.npm = 'NPM sudah terdaftar.';
      if (users.some((u) => u.email.toLowerCase() === String(b.email).toLowerCase())) errors.email = 'Email sudah terdaftar.';
      const wa = waNorm(b.no_wa);
      if (!wa) errors.no_wa = WA_MSG;
      if (Object.keys(errors).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', errors);
      users.push({ id_user: ++seqUser, nama: b.nama, npm: b.npm, email: b.email, no_wa: wa, password: b.password, role: 'mahasiswa', status_akun: 'aktif' });
      return ok({ id_user: seqUser }, 'Akun berhasil dibuat.');
    },
    'GET auth/profil.php': () => { const u = needLogin(); return ok({ nama: u.nama, npm: u.npm, email: u.email, no_wa: u.no_wa, role: u.role }); },
    'POST auth/profil_update.php': (p, b) => {
      const u = needLogin(), wa = waNorm(b.no_wa);
      if (!wa) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', { no_wa: WA_MSG });
      u.no_wa = wa;
      return ok({ no_wa: wa }, 'Profil berhasil diperbarui.');
    },
    'GET kategori/list.php': () => ok(kategori),
    'GET laporan/list.php': (p) => {
      const page = Math.max(1, Number(p.page) || 1), limit = Math.min(50, Math.max(1, Number(p.limit) || 12));
      const q = String(p.q || '').toLowerCase(), lok = String(p.lokasi || '').toLowerCase();
      const dari = String(p.tanggal_dari || ''), sampai = String(p.tanggal_sampai || ''), errs = {};
      const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v));
      if (dari && !isDate(dari)) errs.tanggal_dari = 'Format tanggal awal harus YYYY-MM-DD.';
      if (sampai && !isDate(sampai)) errs.tanggal_sampai = 'Format tanggal akhir harus YYYY-MM-DD.';
      if (!Object.keys(errs).length && dari && sampai && dari > sampai) errs.tanggal_sampai = 'Tanggal akhir tidak boleh sebelum tanggal awal.';
      if (Object.keys(errs).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', errs);
      let rows = laporan.filter((l) => tampil(l) &&
        (!p.jenis || l.jenis_laporan === p.jenis) && (!p.id_kategori || l.id_kategori === Number(p.id_kategori)) &&
        (!q || l.nama_barang.toLowerCase().includes(q)) && (!lok || l.lokasi.toLowerCase().includes(lok)) &&
        (!dari || l.tanggal_kejadian >= dari) && (!sampai || l.tanggal_kejadian <= sampai));
      rows = rows.slice().sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada) || b.id_laporan - a.id_laporan);
      const total = rows.length;
      return ok(rows.slice((page - 1) * limit, page * limit).map(item), 'OK',
        { page, limit, total, total_pages: Math.max(1, Math.ceil(total / limit)) });
    },
    'GET laporan/detail.php': (p) => {
      const l = laporan.find((x) => x.id_laporan === Number(p.id_laporan));
      if (!l) fail(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
      const u = sessUser();
      const isPemilik = !!u && u.id_user === l.id_user;
      if (!tampil(l) && !isPemilik && !(u && u.role === 'admin')) fail(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
      const sudah = !!u && klaim.some((k) => k.id_laporan === l.id_laporan && k.id_pengklaim === u.id_user && k.status_klaim === 'menunggu');
      const jumlah = u ? klaim.filter((k) => k.id_laporan === l.id_laporan && k.id_pengklaim === u.id_user).length : 0;
      const sisa = u && !isPemilik && l.jenis_laporan === 'temuan' ? Math.max(0, MAX_KLAIM - jumlah) : null;
      const terkait = l.jenis_laporan === 'temuan' && l.id_laporan_terkait ? laporan.find((x) => x.id_laporan === l.id_laporan_terkait && tampil(x)) : null;
      const sudahLapor = !!u && pelaporan.some((x) => x.id_pelapor === u.id_user && x.id_laporan_target === l.id_laporan && x.status === 'menunggu');
      return ok({ ...item(l), deskripsi: l.deskripsi, dibuat_pada: l.dibuat_pada, pelapor_nama: users.find((x) => x.id_user === l.id_user).nama,
        is_pemilik: isPemilik, sudah_mengajukan_klaim: sudah, sisa_kesempatan_klaim: sisa,
        bisa_klaim: !!u && tampil(l) && !isPemilik && l.jenis_laporan === 'temuan' && l.status === 'tersedia' && !sudah && sisa > 0,
        bisa_menemukan: !!u && !isPemilik && l.jenis_laporan === 'hilang' && l.status === 'aktif' && tampil(l),
        bisa_dilaporkan: !!u && !isPemilik && byId(l.id_user).role !== 'admin' && tampil(l) && !sudahLapor, sudah_melaporkan: sudahLapor,
        bisa_diubah: isPemilik && canEdit(l),
        laporan_terkait: terkait ? { id_laporan: terkait.id_laporan, nama_barang: terkait.nama_barang } : null,
        temuan_terkait: l.jenis_laporan === 'hilang' ? laporan.filter((x) => x.id_laporan_terkait === l.id_laporan && tampil(x)).map(item) : [] });
    },
    'POST laporan/create.php': (p, b) => {
      const u = needLogin(), e = {};
      if (!['hilang', 'temuan'].includes(b.jenis_laporan)) e.jenis_laporan = 'Pilih jenis laporan.';
      if (!kat(b.id_kategori)) e.id_kategori = 'Kategori tidak valid.';
      if (imgErr(b.foto)) e.foto = imgErr(b.foto);
      let idTerkait = null;
      if (b.id_laporan_terkait) {
        const t = laporan.find((x) => x.id_laporan === Number(b.id_laporan_terkait));
        if (b.jenis_laporan !== 'temuan') e.id_laporan_terkait = 'Hanya laporan temuan yang dapat ditautkan ke laporan hilang.';
        else if (!t || t.jenis_laporan !== 'hilang' || t.status !== 'aktif' || !tampil(t)) e.id_laporan_terkait = 'Laporan hilang yang dituju tidak ditemukan atau sudah tidak aktif.';
        else if (t.id_user === u.id_user) e.id_laporan_terkait = 'Anda tidak dapat menautkan ke laporan hilang milik sendiri.';
        else idTerkait = t.id_laporan;
      }
      if (Object.keys(e).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', e);
      const l = mk(++seqLaporan, b.jenis_laporan, b.nama_barang, b.lokasi, b.tanggal_kejadian,
        b.jenis_laporan === 'hilang' ? 'aktif' : 'tersedia', Number(b.id_kategori), u.id_user, b.deskripsi);
      l.id_laporan_terkait = idTerkait;
      l.dibuat_pada = new Date().toISOString().slice(0, 10) + ' 23:59:59';
      laporan.push(l);
      return ok({ id_laporan: l.id_laporan }, 'Laporan berhasil dibuat.');
    },
    'GET laporan/saya.php': () => {
      const u = needLogin();
      const rows = laporan.filter((l) => l.id_user === u.id_user)
        .sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada) || b.id_laporan - a.id_laporan);
      return ok(rows.map((l) => ({ ...item(l), dibuat_pada: l.dibuat_pada, is_disembunyikan: l.is_disembunyikan, is_diarsipkan: l.is_diarsipkan,
        jumlah_klaim_menunggu: menunggu(l),
        jumlah_temuan_terkait: l.jenis_laporan === 'hilang' ? laporan.filter((x) => x.id_laporan_terkait === l.id_laporan && tampil(x)).length : 0,
        bisa_diubah: canEdit(l), bisa_dihapus: canEdit(l), sedang_dilaporkan: dilaporkan(l), status_aksi: statusAksi(l) })));
    },
    // Catatan mock: perubahan hanya hidup selama halaman tidak dimuat ulang; foto baru tidak disimpan.
    'POST laporan/update.php': (p, b) => {
      const l = ownReport(b.id_laporan), e = {};
      if (!canEdit(l)) fail(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sudah tidak dapat diubah.');
      const len = (v) => String(v || '').trim().length;
      if (len(b.nama_barang) < 3 || len(b.nama_barang) > 100) e.nama_barang = 'Nama barang harus 3–100 karakter.';
      if (!kat(b.id_kategori)) e.id_kategori = 'Kategori tidak valid.';
      if (len(b.deskripsi) < 10 || len(b.deskripsi) > 1000) e.deskripsi = 'Deskripsi harus 10–1000 karakter.';
      if (len(b.lokasi) < 3 || len(b.lokasi) > 100) e.lokasi = 'Lokasi harus 3–100 karakter.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.tanggal_kejadian || ''))) e.tanggal_kejadian = 'Format tanggal harus YYYY-MM-DD.';
      if (imgErr(b.foto)) e.foto = imgErr(b.foto);
      if (Object.keys(e).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', e);
      Object.assign(l, { nama_barang: String(b.nama_barang).trim(), id_kategori: Number(b.id_kategori), deskripsi: String(b.deskripsi).trim(),
        lokasi: String(b.lokasi).trim(), tanggal_kejadian: b.tanggal_kejadian });
      return ok({ id_laporan: l.id_laporan }, 'Laporan berhasil diperbarui.');
    },
    'POST laporan/update_status.php': (p, b) => {
      if (!['dikembalikan', 'ditemukan'].includes(b.status)) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', { status: 'Status harus dikembalikan atau ditemukan.' });
      const l = ownReport(b.id_laporan);
      if (statusAksi(l) !== b.status) fail(409, 'LAPORAN_NOT_AVAILABLE', 'Status laporan ini tidak dapat diubah ke pilihan tersebut.');
      l.status = b.status; l.is_diarsipkan = true; l.tanggal_arsip = now();
      return ok({ id_laporan: l.id_laporan, status: l.status }, 'Status laporan diperbarui dan laporan diarsipkan.');
    },
    'POST laporan/delete.php': (p, b) => {
      const l = ownReport(b.id_laporan);
      if (!canEdit(l)) fail(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sudah tidak dapat dihapus.');
      laporan.filter((x) => x.id_laporan_terkait === l.id_laporan).forEach((x) => { x.id_laporan_terkait = null; });
      for (let i = klaim.length - 1; i >= 0; i--) if (klaim[i].id_laporan === l.id_laporan) klaim.splice(i, 1);
      laporan.splice(laporan.indexOf(l), 1);
      return ok(null, 'Laporan berhasil dihapus.');
    },
    'GET klaim/masuk.php': () => {
      const u = needLogin();
      const rows = klaim.filter((k) => { const l = laporanDari(k); return l && l.id_user === u.id_user && l.jenis_laporan === 'temuan'; })
        .sort((a, b) => (b.status_klaim === 'menunggu') - (a.status_klaim === 'menunggu') || b.dibuat_pada.localeCompare(a.dibuat_pada) || b.id_klaim - a.id_klaim)
        .slice(0, 100);
      return ok(rows.map((k) => {
        const l = laporanDari(k), peng = byId(k.id_pengklaim), [ks, wa] = kontakDari(k, l, peng);
        return { id_klaim: k.id_klaim, id_laporan: l.id_laporan, nama_barang: l.nama_barang, nama_pengklaim: peng.nama,
          deskripsi_klaim: k.deskripsi_klaim, bukti_url: k.bukti_url, status_klaim: k.status_klaim, alasan_penolakan: k.alasan_penolakan,
          dibuat_pada: k.dibuat_pada, diputuskan_pada: k.diputuskan_pada,
          bisa_diputuskan: k.status_klaim === 'menunggu' && !l.is_disembunyikan,
          bisa_diterima: k.status_klaim === 'menunggu' && !l.is_disembunyikan && peng.status_akun === 'aktif', kontak_status: ks, no_wa_pengklaim: wa };
      }), 'Daftar klaim masuk.');
    },
    'GET klaim/saya.php': () => {
      const u = needLogin();
      const rows = klaim.filter((k) => k.id_pengklaim === u.id_user)
        .sort((a, b) => b.dibuat_pada.localeCompare(a.dibuat_pada) || b.id_klaim - a.id_klaim).slice(0, 100);
      return ok(rows.map((k) => {
        const l = laporanDari(k), [ks, wa] = kontakDari(k, l, byId(l.id_user));
        return { id_klaim: k.id_klaim, id_laporan: l.id_laporan, nama_barang: l.nama_barang, status_klaim: k.status_klaim,
          alasan_penolakan: k.alasan_penolakan, dibuat_pada: k.dibuat_pada, diputuskan_pada: k.diputuskan_pada,
          kontak_status: ks, no_wa_penemu: wa };
      }), 'Daftar klaim saya.');
    },
    'POST klaim/putuskan.php': (p, b) => {
      const u = needLogin(), e = {};
      const id = Number(b.id_klaim), alasan = String(b.alasan_penolakan || '').trim();
      if (!(id > 0)) e.id_klaim = 'Klaim tidak valid.';
      if (!['diterima', 'ditolak'].includes(b.keputusan)) e.keputusan = 'Keputusan harus diterima atau ditolak.';
      else if (b.keputusan === 'ditolak' && (alasan.length < 10 || alasan.length > 300)) e.alasan_penolakan = 'Alasan penolakan harus 10–300 karakter.';
      if (Object.keys(e).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', e);
      const k = klaim.find((x) => x.id_klaim === id);
      if (!k) fail(404, 'NOT_FOUND', 'Klaim tidak ditemukan.');
      const l = laporanDari(k);
      if (l.id_user !== u.id_user) {
        if (u.role !== 'admin' && (l.is_disembunyikan || l.is_diarsipkan)) fail(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
        fail(403, 'FORBIDDEN', 'Anda bukan pemilik laporan ini.');
      }
      if (l.is_disembunyikan) fail(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sedang disembunyikan admin, klaim belum dapat diputuskan.');
      if (k.status_klaim !== 'menunggu' || l.status !== 'dalam_proses_klaim') fail(409, 'LAPORAN_NOT_AVAILABLE', 'Klaim ini sudah diputuskan atau tidak lagi dapat diputuskan.');
      if (b.keputusan === 'diterima' && !aktif(k.id_pengklaim)) fail(409, 'LAPORAN_NOT_AVAILABLE', 'Akun pengklaim ditangguhkan. Klaim ini hanya bisa ditolak.');
      k.status_klaim = b.keputusan; k.diputuskan_pada = now();
      k.alasan_penolakan = b.keputusan === 'ditolak' ? alasan : null;
      if (b.keputusan === 'ditolak') l.status = 'tersedia';
      return ok({ id_klaim: k.id_klaim, status_klaim: k.status_klaim }, b.keputusan === 'diterima' ? 'Klaim diterima.' : 'Klaim ditolak.');
    },
    'POST klaim/create.php': (p, b) => {
      const u = needLogin();
      const l = laporan.find((x) => x.id_laporan === Number(b.id_laporan));
      if (!l || !tampil(l)) fail(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
      if (l.id_user === u.id_user) fail(403, 'FORBIDDEN', 'Anda tidak dapat mengklaim laporan sendiri.');
      if (l.status !== 'tersedia') fail(409, 'LAPORAN_NOT_AVAILABLE', 'Laporan ini sedang dalam proses klaim atau sudah ditutup.');
      if (klaim.filter((k) => k.id_laporan === l.id_laporan && k.id_pengklaim === u.id_user).length >= MAX_KLAIM) fail(403, 'CLAIM_LIMIT_REACHED', 'Batas klaim tercapai: Anda sudah mengajukan klaim ' + MAX_KLAIM + ' kali pada laporan ini.');
      if (imgErr(b.bukti_klaim)) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', { bukti_klaim: imgErr(b.bukti_klaim) });
      klaim.push({ id_klaim: ++seqKlaim, id_laporan: l.id_laporan, id_pengklaim: u.id_user, status_klaim: 'menunggu',
        deskripsi_klaim: String(b.deskripsi_klaim || ''), bukti_url: BUKTI_MOCK, alasan_penolakan: null, dibuat_pada: now(), diputuskan_pada: null });
      l.status = 'dalam_proses_klaim';
      return ok({ id_klaim: seqKlaim, status_klaim: 'menunggu' }, 'Klaim berhasil diajukan.');
    },
    'POST penyalahgunaan/create.php': (p, b) => {
      const u = needLogin(), alasan = String(b.alasan || '').trim(), id = Number(b.id_laporan_target), e = {};
      if (!(id > 0)) e.id_laporan_target = 'Laporan tidak valid.';
      if (alasan.length < 10 || alasan.length > 500) e.alasan = 'Alasan harus 10–500 karakter.';
      if (Object.keys(e).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', e);
      const l = laporan.find((x) => x.id_laporan === id);
      if (!l || !tampil(l)) fail(404, 'NOT_FOUND', 'Laporan tidak ditemukan.');
      if (l.id_user === u.id_user) fail(403, 'FORBIDDEN', 'Anda tidak dapat melaporkan laporan sendiri.');
      if (byId(l.id_user).role === 'admin') fail(403, 'FORBIDDEN', 'Laporan milik admin tidak dapat dilaporkan.');
      if (pelaporan.some((x) => x.id_pelapor === u.id_user && x.id_laporan_target === id && x.status === 'menunggu')) fail(409, 'DUPLICATE_REPORT', 'Anda sudah melaporkan laporan ini dan masih menunggu admin.');
      const n = pelaporan.length + 1;
      pelaporan.push({ id_pelaporan: n, id_pelapor: u.id_user, id_laporan_target: id, id_user_target: l.id_user, alasan,
        status: 'menunggu', catatan_admin: null, dibuat_pada: now(), ditangani_pada: null, tindakan: null, dipulihkan_pada: null });
      return ok({ id_pelaporan: n }, 'Laporan penyalahgunaan terkirim.');
    },
    'GET admin/penyalahgunaan_list.php': (p) => {
      needAdmin();
      if (p.status && !['menunggu', 'ditindaklanjuti', 'ditutup'].includes(p.status)) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', { status: 'Status tidak dikenal.' });
      const rows = pelaporan.filter((x) => !p.status || x.status === p.status)
        .sort((a, b) => (b.status === 'menunggu') - (a.status === 'menunggu') || b.dibuat_pada.localeCompare(a.dibuat_pada) || b.id_pelaporan - a.id_pelaporan);
      const [bagian, meta] = halaman(rows, p, 20);
      return ok(bagian.map((x) => {
        const l = laporan.find((y) => y.id_laporan === x.id_laporan_target), t = byId(x.id_user_target);
        return { id_pelaporan: x.id_pelaporan, status: x.status, alasan: x.alasan, dibuat_pada: x.dibuat_pada, ditangani_pada: x.ditangani_pada,
          catatan_admin: x.catatan_admin, pelapor_nama: byId(x.id_pelapor).nama, id_laporan_target: l ? l.id_laporan : null,
          nama_barang: l ? l.nama_barang : null, is_disembunyikan: !!l && l.is_disembunyikan, nama_user_target: t.nama, status_akun_target: t.status_akun,
          tindakan: x.tindakan, dipulihkan_pada: x.dipulihkan_pada,
          bisa_dipulihkan: x.status === 'ditindaklanjuti' && !x.dipulihkan_pada && (x.tindakan === 'akun' || !!l) };
      }), 'OK', meta);
    },
    'POST admin/penyalahgunaan_tangani.php': (p, b) => {
      needAdmin();
      const e = {}, catatan = String(b.catatan_admin || '').trim();
      if (!['ya', 'tidak'].includes(b.terbukti)) e.terbukti = 'Pilih terbukti atau tidak.';
      else if (b.terbukti === 'ya' && !['konten', 'akun'].includes(b.yang_dilanggar)) e.yang_dilanggar = 'Pilih konten atau akun.';
      if (catatan.length > 300) e.catatan_admin = 'Catatan maksimal 300 karakter.';
      if (Object.keys(e).length) fail(422, 'VALIDATION_ERROR', 'Data yang dikirim tidak valid.', e);
      const x = pelaporan.find((y) => y.id_pelaporan === Number(b.id_pelaporan));
      if (!x) fail(404, 'NOT_FOUND', 'Pelaporan tidak ditemukan.');
      if (x.status !== 'menunggu') fail(409, 'REPORT_NOT_AVAILABLE', 'Pelaporan ini sudah ditangani.');
      if (b.terbukti === 'ya') {
        if (b.yang_dilanggar === 'konten') {
          const l = laporan.find((y) => y.id_laporan === x.id_laporan_target);
          if (!l) fail(409, 'REPORT_NOT_AVAILABLE', 'Target pelaporan sudah dihapus.');
          l.is_disembunyikan = true;
        } else {
          const t = byId(x.id_user_target);
          if (t.role === 'admin') fail(403, 'FORBIDDEN', 'Akun admin tidak dapat ditangguhkan.');
          t.status_akun = 'ditangguhkan';
        }
        x.tindakan = b.yang_dilanggar;
      }
      x.status = b.terbukti === 'ya' ? 'ditindaklanjuti' : 'ditutup';
      x.catatan_admin = catatan || null; x.ditangani_pada = now();
      return ok({ id_pelaporan: x.id_pelaporan, status: x.status }, 'Pelaporan ditangani.');
    },
    'POST admin/penyalahgunaan_pulihkan.php': (p, b) => {
      needAdmin();
      const x = pelaporan.find((y) => y.id_pelaporan === Number(b.id_pelaporan));
      if (!x) fail(404, 'NOT_FOUND', 'Pelaporan tidak ditemukan.');
      if (x.status !== 'ditindaklanjuti' || x.dipulihkan_pada) fail(409, 'REPORT_NOT_AVAILABLE', 'Pelaporan ini tidak bisa dipulihkan.');
      const kolom = x.tindakan === 'akun' ? 'id_user_target' : 'id_laporan_target';
      if (x.tindakan === 'akun') byId(x.id_user_target).status_akun = 'aktif';
      else {
        const l = laporan.find((y) => y.id_laporan === x.id_laporan_target);
        if (!l) fail(409, 'REPORT_NOT_AVAILABLE', 'Pelaporan ini tidak bisa dipulihkan.');
        l.is_disembunyikan = false;
      }
      const kena = pelaporan.filter((y) => y[kolom] === x[kolom] && y.tindakan === x.tindakan && y.status === 'ditindaklanjuti' && !y.dipulihkan_pada);
      kena.forEach((y) => { y.dipulihkan_pada = now(); });
      return ok({ id_pelaporan: x.id_pelaporan, jumlah_dipulihkan: kena.length }, 'Moderasi dipulihkan.');
    },
    'GET admin/arsip_list.php': (p) => {
      needAdmin();
      const q = String(p.q || '').toLowerCase();
      const rows = laporan.filter((l) => l.is_diarsipkan && (!q || l.nama_barang.toLowerCase().includes(q)))
        .sort((a, b) => String(b.tanggal_arsip).localeCompare(String(a.tanggal_arsip)) || b.id_laporan - a.id_laporan);
      const [bagian, meta] = halaman(rows, p, 12);
      return ok(bagian.map((l) => ({ ...item(l), tanggal_arsip: l.tanggal_arsip || null, pelapor_nama: byId(l.id_user).nama })), 'OK', meta);
    },
  };

  LF.mock = {
    async handle(method, path, params, body) {
      await wait(300);
      const fn = routes[method + ' ' + path];
      if (!fn) fail(404, 'NOT_FOUND', 'Endpoint mock belum tersedia: ' + path);
      return fn(params, body);
    },
  };
})();
