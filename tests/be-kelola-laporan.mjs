import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
const BASE = 'http://127.0.0.1:8081/api/';
const sql = (q) => execSync(`mariadb -uroot -N lostfound -e "${q.replace(/"/g, '\\"')}"`).toString().trim();
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) pass++; else { fail++; console.log('  GAGAL:', name, extra); } };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

class Client {
  constructor() { this.cookie = ''; this.csrf = null; }
  async req(method, path, { params, body } = {}) {
    let url = BASE + path;
    if (params) url += '?' + new URLSearchParams(params).toString();
    const headers = { Accept: 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    let payload;
    if (body) {
      if (this.csrf && method !== 'GET') headers['X-CSRF-Token'] = this.csrf;
      payload = new FormData();
      for (const [k, v] of Object.entries(body)) payload.append(k, v);
    }
    const res = await fetch(url, { method, headers, body: payload });
    const sc = res.headers.getSetCookie?.() || [];
    for (const c of sc) { const kv = c.split(';')[0]; if (kv.startsWith('PHPSESSID')) this.cookie = kv; }
    let json = null; try { json = await res.json(); } catch {}
    if (json?.data?.csrf_token) this.csrf = json.data.csrf_token;
    return { status: res.status, json };
  }
  get(p, params) { return this.req('GET', p, { params }); }
  post(p, body) { return this.req('POST', p, { body }); }
  async login(identifier, password) { const r = await this.post('auth/login.php', { identifier, password }); return r; }
}
const ROOT = '/tmp/be/';
const exists = (url) => existsSync(ROOT + url);
let seq = 0;
async function newUser(nama) {
  const n = ++seq, c = new Client();
  const r = await c.post('auth/register.php', { nama, npm: '5049' + String(1000 + n), email: `a${n}@mail.com`, password: 'pass12345', no_wa: '08123' + String(100000 + n) });
  if (r.status !== 201) throw new Error('register gagal ' + JSON.stringify(r.json));
  await c.login(`a${n}@mail.com`, 'pass12345');
  c.id = Number(sql(`SELECT id_user FROM user WHERE email='a${n}@mail.com'`));
  return c;
}
const isi = (extra = {}) => ({ nama_barang: 'Barang Uji', id_kategori: '3', deskripsi: 'Deskripsi barang uji cukup panjang.', lokasi: 'Kantin', tanggal_kejadian: '2026-12-10', ...extra });
async function buat(c, jenis, extra = {}) {
  const r = await c.post('laporan/create.php', { jenis_laporan: jenis, ...isi(extra) });
  if (r.status !== 201) throw new Error('create gagal ' + JSON.stringify(r.json));
  return r.json.data.id_laporan;
}
const fileBlob = (buf = PNG, name = 'x.png', type = 'image/png') => new File([buf], name, { type });
const klaimSql = (idLap, idUser, status) => sql(`INSERT INTO klaim (id_laporan,id_pengklaim,deskripsi_klaim,bukti_url,status_klaim) VALUES (${idLap},${idUser},'deskripsi klaim uji yang cukup panjang','uploads/klaim/uji.png','${status}')`);

(async () => {
  const A = await newUser('Pemilik A'), B = await newUser('Orang B'), guest = new Client();
  const adm = new Client(); await adm.login('admin@lostfound.test', 'admin12345');

  console.log('== 1. laporan/saya');
  let r = await guest.get('laporan/saya.php'); ok(r.status === 401, 'saya tanpa login -> 401');
  const idH = await buat(A, 'hilang', { nama_barang: 'Hilang Milik A' });
  const idT = await buat(A, 'temuan', { nama_barang: 'Temuan Milik A' });
  const idTB = await buat(B, 'temuan', { nama_barang: 'Temuan Milik B', id_laporan_terkait: String(idH) });
  r = await A.get('laporan/saya.php');
  ok(r.status === 200 && r.json.data.length === 2 && r.json.data.every(x => ['Hilang Milik A', 'Temuan Milik A'].includes(x.nama_barang)), 'hanya laporan milik sendiri', JSON.stringify(r.json.data?.map(x => x.nama_barang)));
  ok(r.json.data[0].id_laporan === idT && r.json.data[1].id_laporan === idH, 'urut terbaru dulu');
  let h = r.json.data.find(x => x.id_laporan === idH), t = r.json.data.find(x => x.id_laporan === idT);
  ok(h.jumlah_temuan_terkait === 1 && t.jumlah_temuan_terkait === 0, 'jumlah_temuan_terkait: hilang=1, temuan=0');
  ok(h.bisa_diubah && h.bisa_dihapus && h.status_aksi === 'ditemukan' && t.status_aksi === 'dikembalikan', 'flag + status_aksi awal', JSON.stringify([h, t]));
  ok(h.jumlah_klaim_menunggu === 0 && h.is_diarsipkan === false && h.is_disembunyikan === false && h.nama_kategori && h.dibuat_pada, 'field lengkap');
  r = await adm.get('laporan/saya.php'); ok(r.status === 200 && r.json.data.length === 0, 'admin: daftar kosong, tidak error');
  sql(`UPDATE laporan_barang SET is_disembunyikan=1 WHERE id_laporan=${idTB}`);
  r = await A.get('laporan/saya.php'); ok(r.json.data.find(x => x.id_laporan === idH).jumlah_temuan_terkait === 0, 'temuan terkait yang disembunyikan tidak dihitung');
  sql(`UPDATE laporan_barang SET is_disembunyikan=0 WHERE id_laporan=${idTB}`);

  console.log('== 2. detail.bisa_diubah');
  r = await A.get('laporan/detail.php', { id_laporan: idT }); ok(r.json.data.bisa_diubah === true, 'pemilik: bisa_diubah true');
  r = await B.get('laporan/detail.php', { id_laporan: idT }); ok(r.json.data.bisa_diubah === false, 'bukan pemilik: false');
  r = await guest.get('laporan/detail.php', { id_laporan: idT }); ok(r.json.data.bisa_diubah === false, 'tamu: false');

  console.log('== 3. laporan/update');
  const u = (c, id, extra = {}) => c.post('laporan/update.php', { id_laporan: String(id), ...isi({ nama_barang: 'Nama Baru A' }), ...extra });
  r = await u(guest, idT); ok(r.status === 401, 'update tanpa login -> 401');
  const tok = A.csrf; A.csrf = null; r = await u(A, idT); ok(r.status === 403, 'update tanpa CSRF -> 403'); A.csrf = tok;
  r = await u(B, idT); ok(r.status === 403 && r.json.code === 'FORBIDDEN', 'bukan pemilik -> 403');
  r = await u(A, 999999); ok(r.status === 404, 'id tidak ada -> 404');
  r = await u(A, idT, { nama_barang: 'ab', deskripsi: 'pendek' }); ok(r.status === 422 && r.json.errors.nama_barang && r.json.errors.deskripsi, 'validasi 422 (nama, deskripsi)');
  ok(sql(`SELECT nama_barang FROM laporan_barang WHERE id_laporan=${idT}`) === 'Temuan Milik A', 'data tidak berubah saat validasi gagal');
  r = await u(A, idT, { jenis_laporan: 'hilang', id_laporan_terkait: String(idH), lokasi: 'Perpustakaan', id_kategori: '2' });
  ok(r.status === 200 && r.json.data.id_laporan === idT, 'update sukses', JSON.stringify(r.json));
  ok(sql(`SELECT CONCAT(nama_barang,'|',lokasi,'|',id_kategori,'|',jenis_laporan,'|',IFNULL(id_laporan_terkait,'null')) FROM laporan_barang WHERE id_laporan=${idT}`) === 'Nama Baru A|Perpustakaan|2|temuan|null', 'field berubah; jenis dan tautan dari client diabaikan');
  // foto
  r = await u(A, idT, { foto: fileBlob() }); ok(r.status === 200, 'update + foto baru');
  const foto1 = sql(`SELECT foto_url FROM laporan_barang WHERE id_laporan=${idT}`);
  ok(foto1.startsWith('uploads/laporan/') && exists(foto1), 'foto tersimpan di disk');
  r = await u(A, idT); ok(r.status === 200 && sql(`SELECT foto_url FROM laporan_barang WHERE id_laporan=${idT}`) === foto1 && exists(foto1), 'tanpa foto: foto lama dipertahankan');
  r = await u(A, idT, { foto: fileBlob(Buffer.from('bukan gambar'), 'x.png', 'image/png') });
  ok(r.status === 422 && r.json.errors?.foto && sql(`SELECT foto_url FROM laporan_barang WHERE id_laporan=${idT}`) === foto1 && exists(foto1), 'foto invalid: 422, foto lama utuh');
  r = await u(A, idT, { foto: fileBlob() });
  const foto2 = sql(`SELECT foto_url FROM laporan_barang WHERE id_laporan=${idT}`);
  ok(r.status === 200 && foto2 !== foto1 && exists(foto2) && !exists(foto1), 'ganti foto: file lama terhapus, baru ada');
  // terkunci
  sql(`UPDATE laporan_barang SET status='dalam_proses_klaim' WHERE id_laporan=${idT}`);
  r = await u(A, idT); ok(r.status === 409 && r.json.code === 'LAPORAN_NOT_AVAILABLE', 'dalam_proses_klaim -> 409');
  sql(`UPDATE laporan_barang SET status='tersedia', is_disembunyikan=1 WHERE id_laporan=${idT}`);
  r = await u(A, idT); ok(r.status === 409, 'disembunyikan admin -> 409 untuk pemilik');
  r = await u(B, idT); ok(r.status === 404, 'disembunyikan: bukan pemilik -> 404 (tidak bocor)');
  r = await A.get('laporan/saya.php'); let x = r.json.data.find(y => y.id_laporan === idT);
  ok(x.is_disembunyikan === true && x.bisa_diubah === false && x.bisa_dihapus === false && x.status_aksi === null, 'saya: disembunyikan -> semua aksi terkunci, flag tampil');
  r = await A.get('laporan/detail.php', { id_laporan: idT }); ok(r.json.data?.bisa_diubah === false || r.status === 404, 'detail: bisa_diubah false/404 saat disembunyikan');
  sql(`UPDATE laporan_barang SET is_disembunyikan=0, is_diarsipkan=1 WHERE id_laporan=${idT}`);
  r = await u(A, idT); ok(r.status === 409, 'diarsipkan -> 409');
  sql(`UPDATE laporan_barang SET is_diarsipkan=0 WHERE id_laporan=${idT}`);

  console.log('== 4. laporan/update_status');
  const us = (c, id, status) => c.post('laporan/update_status.php', { id_laporan: String(id), status });
  r = await us(guest, idH, 'ditemukan'); ok(r.status === 401, 'tanpa login -> 401');
  r = await us(A, idH, 'selesai'); ok(r.status === 422 && r.json.errors?.status, 'status tidak dikenal -> 422');
  r = await us(B, idH, 'ditemukan'); ok(r.status === 403, 'bukan pemilik -> 403');
  r = await us(A, idH, 'dikembalikan'); ok(r.status === 409, 'hilang tidak bisa "dikembalikan" -> 409');
  r = await us(A, idT, 'ditemukan'); ok(r.status === 409, 'temuan tidak bisa "ditemukan" -> 409');
  r = await us(A, idH, 'ditemukan');
  ok(r.status === 200 && r.json.data.status === 'ditemukan', 'hilang aktif -> ditemukan', JSON.stringify(r.json));
  ok(sql(`SELECT CONCAT(status,'|',is_diarsipkan,'|',tanggal_arsip IS NOT NULL) FROM laporan_barang WHERE id_laporan=${idH}`) === 'ditemukan|1|1', 'otomatis diarsipkan + tanggal_arsip terisi');
  r = await guest.get('laporan/detail.php', { id_laporan: idH }); ok(r.status === 404, 'laporan arsip tidak tampil publik');
  r = await A.get('laporan/saya.php'); x = r.json.data.find(y => y.id_laporan === idH);
  ok(x && x.is_diarsipkan === true && x.status_aksi === null && x.bisa_diubah === false, 'arsip tetap ada di Laporan Saya, terkunci');
  r = await us(A, idH, 'ditemukan'); ok(r.status === 409, 'ulang pada laporan terarsip -> 409');
  // temuan
  const T2 = await buat(A, 'temuan', { nama_barang: 'Temuan Dua' });
  r = await us(A, T2, 'dikembalikan'); ok(r.status === 200, 'temuan tersedia -> dikembalikan');
  const T3 = await buat(A, 'temuan', { nama_barang: 'Temuan Tiga' });
  sql(`UPDATE laporan_barang SET status='dalam_proses_klaim' WHERE id_laporan=${T3}`); klaimSql(T3, B.id, 'menunggu');
  r = await us(A, T3, 'dikembalikan'); ok(r.status === 409, 'ada klaim menunggu -> 409');
  r = await A.get('laporan/saya.php'); x = r.json.data.find(y => y.id_laporan === T3);
  ok(x.jumlah_klaim_menunggu === 1 && x.status_aksi === null && x.bisa_diubah === false, 'saya: klaim menunggu terhitung, aksi terkunci');
  sql(`UPDATE klaim SET status_klaim='diterima' WHERE id_laporan=${T3}`);
  r = await A.get('laporan/saya.php'); ok(r.json.data.find(y => y.id_laporan === T3).status_aksi === 'dikembalikan', 'klaim diterima: status_aksi=dikembalikan');
  r = await us(A, T3, 'dikembalikan'); ok(r.status === 200 && sql(`SELECT is_diarsipkan FROM laporan_barang WHERE id_laporan=${T3}`) === '1', 'klaim diterima -> dikembalikan + arsip');

  console.log('== 5. laporan/delete');
  const del = (c, id) => c.post('laporan/delete.php', { id_laporan: String(id) });
  const H2 = await buat(A, 'hilang', { nama_barang: 'Hilang Dua' });
  const TB2 = await buat(B, 'temuan', { nama_barang: 'Temuan Jawaban', id_laporan_terkait: String(H2) });
  r = await del(guest, H2); ok(r.status === 401, 'tanpa login -> 401');
  r = await del(B, H2); ok(r.status === 403, 'bukan pemilik -> 403');
  r = await del(A, 999999); ok(r.status === 404, 'tidak ada -> 404');
  r = await del(A, T3); ok(r.status === 409, 'terarsip -> 409');
  sql(`UPDATE laporan_barang SET is_disembunyikan=1 WHERE id_laporan=${H2}`);
  r = await del(A, H2); ok(r.status === 409 && sql(`SELECT COUNT(*) FROM laporan_barang WHERE id_laporan=${H2}`) === '1', 'disembunyikan -> 409, data tetap ada');
  sql(`UPDATE laporan_barang SET is_disembunyikan=0 WHERE id_laporan=${H2}`);
  r = await del(A, H2);
  ok(r.status === 200 && sql(`SELECT COUNT(*) FROM laporan_barang WHERE id_laporan=${H2}`) === '0', 'hapus hilang -> 200');
  ok(sql(`SELECT IFNULL(id_laporan_terkait,'null') FROM laporan_barang WHERE id_laporan=${TB2}`) === 'null', 'temuan terkait tetap ada, hanya tautan dilepas');
  r = await guest.get('laporan/detail.php', { id_laporan: TB2 }); ok(r.status === 200 && r.json.data.laporan_terkait === null, 'temuan itu tetap tampil publik tanpa tautan');
  // temuan dengan foto + klaim ditolak + bukti
  const T4 = await buat(A, 'temuan', { nama_barang: 'Temuan Empat', foto: fileBlob() });
  const f4 = sql(`SELECT foto_url FROM laporan_barang WHERE id_laporan=${T4}`);
  const k = await B.post('klaim/create.php', { id_laporan: String(T4), deskripsi_klaim: 'Ada goresan di sudut kanan bawah barang', bukti_klaim: fileBlob() });
  ok(k.status === 201, 'setup: klaim dengan bukti');
  const bukti = sql(`SELECT bukti_url FROM klaim WHERE id_laporan=${T4}`);
  sql(`UPDATE klaim SET status_klaim='ditolak', alasan_penolakan='tidak cocok sama sekali' WHERE id_laporan=${T4}; UPDATE laporan_barang SET status='tersedia' WHERE id_laporan=${T4}`);
  ok(exists(f4) && exists(bukti), 'setup: foto dan bukti ada di disk');
  r = await del(A, T4);
  ok(r.status === 200 && !exists(f4) && !exists(bukti) && sql(`SELECT COUNT(*) FROM klaim WHERE id_laporan=${T4}`) === '0', 'hapus: foto, bukti klaim, dan baris klaim ikut hilang');
  const T5 = await buat(A, 'temuan', { nama_barang: 'Temuan Lima' });
  sql(`UPDATE laporan_barang SET status='dalam_proses_klaim' WHERE id_laporan=${T5}`);
  r = await del(A, T5); ok(r.status === 409, 'dalam_proses_klaim -> 409');

  console.log('== 6. Batas 5/24 jam dihitung pada laporan yang masih ada');
  const C = await newUser('Pelapor C'); const ids = [];
  for (let i = 0; i < 5; i++) ids.push(await buat(C, 'hilang', { nama_barang: 'Barang C' + i }));
  r = await C.post('laporan/create.php', { jenis_laporan: 'hilang', ...isi() }); ok(r.status === 429, 'laporan ke-6 -> 429');
  await del(C, ids[0]);
  r = await C.post('laporan/create.php', { jenis_laporan: 'hilang', ...isi() }); ok(r.status === 201, 'setelah hapus 1, bisa buat lagi');

  console.log('== 7. Kunci baris: endpoint menunggu transaksi lain yang memegang laporan');
  const tahan = async (id, ms, fn) => {
    // sesi SQL terpisah memegang FOR UPDATE selama ms, lalu endpoint dipanggil saat kunci masih terpegang
    const holder = spawn('mariadb', ['-uroot', 'lostfound', '-e', `BEGIN; SELECT id_laporan FROM laporan_barang WHERE id_laporan=${id} FOR UPDATE; SELECT SLEEP(${ms / 1000}); COMMIT;`]);
    const selesai = new Promise((res) => holder.on('close', res));
    await new Promise((res) => setTimeout(res, 400));
    const t0 = Date.now(); const out = await fn(); const dt = Date.now() - t0;
    await selesai;
    return { out, dt };
  };
  const D = await newUser('Pemilik D');
  const L1 = await buat(D, 'temuan', { nama_barang: 'Kunci Status' });
  let h7 = await tahan(L1, 2000, () => us(D, L1, 'dikembalikan'));
  ok(h7.out.status === 200 && h7.dt >= 1200, 'update_status menunggu kunci (' + h7.dt + ' ms)');
  const L2 = await buat(D, 'temuan', { nama_barang: 'Kunci Ubah' });
  h7 = await tahan(L2, 2000, () => u(D, L2));
  ok(h7.out.status === 200 && h7.dt >= 1200, 'update menunggu kunci (' + h7.dt + ' ms)');
  const L3 = await buat(D, 'temuan', { nama_barang: 'Kunci Hapus' });
  h7 = await tahan(L3, 2000, () => del(D, L3));
  ok(h7.out.status === 200 && h7.dt >= 1200, 'delete menunggu kunci (' + h7.dt + ' ms)');
  // klaim masuk saat pemilik sedang menyimpan: hasil akhir harus konsisten
  const L4 = await buat(D, 'temuan', { nama_barang: 'Kunci Klaim' });
  const K4 = await newUser('Pengklaim K4');
  h7 = await tahan(L4, 1500, async () => {
    const [rs, rk] = await Promise.all([
      us(D, L4, 'dikembalikan'),
      K4.post('klaim/create.php', { id_laporan: String(L4), deskripsi_klaim: 'Ada goresan di sudut kanan bawah barang', bukti_klaim: fileBlob() }),
    ]);
    return { rs, rk };
  });
  const st4 = sql(`SELECT CONCAT(status,'|',is_diarsipkan) FROM laporan_barang WHERE id_laporan=${L4}`), nk4 = Number(sql(`SELECT COUNT(*) FROM klaim WHERE id_laporan=${L4}`));
  const { rs, rk } = h7.out;
  ok((rs.status === 200 && rk.status !== 201 && st4 === 'dikembalikan|1' && nk4 === 0) || (rs.status === 409 && rk.status === 201 && st4 === 'dalam_proses_klaim|0' && nk4 === 1),
    'klaim vs ubah-status bersamaan: hasil konsisten', JSON.stringify([rs.status, rk.status, st4, nk4]));

  console.log('\nHASIL KELOLA LAPORAN (BE): ' + pass + ' lulus, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ERROR TES:', e); process.exit(2); });
