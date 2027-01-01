// Tes BE: klaim/masuk, klaim/saya, klaim/putuskan, klaim/bukti (KESEPAKATAN-FE-BE.md 6.5-6.8)
import { execSync, spawn } from 'node:child_process';
import { existsSync, writeFileSync, unlinkSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8081/api/';
const ROOT = '/tmp/be/';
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
    for (const c of (res.headers.getSetCookie?.() || [])) { const kv = c.split(';')[0]; if (kv.startsWith('PHPSESSID')) this.cookie = kv; }
    let json = null; try { json = await res.json(); } catch {}
    if (json?.data?.csrf_token) this.csrf = json.data.csrf_token;
    return { status: res.status, json };
  }
  get(p, params) { return this.req('GET', p, { params }); }
  post(p, body) { return this.req('POST', p, { body }); }
  async raw(path) {
    const res = await fetch(BASE + path, { headers: this.cookie ? { Cookie: this.cookie } : {} });
    return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
  }
}
let seq = 0;
async function newUser(nama) {
  const n = ++seq, c = new Client();
  const email = `k${n}@mail.com`, npm = '5051' + String(1000 + n);
  const r = await c.post('auth/register.php', { nama, npm, email, password: 'pass12345', no_wa: '08133' + String(100000 + n) });
  if (r.status !== 201) throw new Error('register gagal ' + JSON.stringify(r.json));
  await c.post('auth/login.php', { identifier: email, password: 'pass12345' });
  c.id = Number(sql(`SELECT id_user FROM user WHERE email='${email}'`));
  c.email = email; c.npm = npm;
  c.wa = sql(`SELECT no_wa FROM user WHERE id_user=${c.id}`);
  return c;
}
const isi = (extra = {}) => ({ nama_barang: 'Barang Uji', id_kategori: '3', deskripsi: 'Deskripsi barang uji cukup panjang.', lokasi: 'Kantin', tanggal_kejadian: '2026-12-10', ...extra });
async function buatTemuan(c, nama) {
  const r = await c.post('laporan/create.php', { jenis_laporan: 'temuan', ...isi({ nama_barang: nama }) });
  if (r.status !== 201) throw new Error('create gagal ' + JSON.stringify(r.json));
  return r.json.data.id_laporan;
}
const fileBlob = (buf = PNG, name = 'x.png', type = 'image/png') => new File([buf], name, { type });
async function klaim(c, idLap) {
  const r = await c.post('klaim/create.php', { id_laporan: String(idLap), deskripsi_klaim: 'Ada goresan di sudut kanan bawah barang', bukti_klaim: fileBlob() });
  if (r.status !== 201) throw new Error('klaim gagal ' + JSON.stringify(r.json));
  return r.json.data.id_klaim;
}
const put = (c, id, keputusan, alasan) => c.post('klaim/putuskan.php', { id_klaim: String(id), keputusan, ...(alasan !== undefined ? { alasan_penolakan: alasan } : {}) });
const klaimSql = (idLap, idUser, status, dibuat) => {
  sql(`INSERT INTO klaim (id_laporan,id_pengklaim,deskripsi_klaim,bukti_url,status_klaim,dibuat_pada) VALUES (${idLap},${idUser},'deskripsi klaim uji yang cukup panjang','uploads/klaim/uji.png','${status}','${dibuat}')`);
  return Number(sql('SELECT MAX(id_klaim) FROM klaim'));
};
// Dua request dari satu sesi PHP diserialisasi oleh kunci sesi; tes balapan perlu sesi login terpisah.
async function sesiLain(c) { const d = new Client(); await d.post('auth/login.php', { identifier: c.email, password: 'pass12345' }); d.id = c.id; return d; }
const ALASAN = 'Ciri yang disebutkan tidak cocok dengan barang.';
const masuk = async (c) => (await c.get('klaim/masuk.php')).json.data;
const saya = async (c) => (await c.get('klaim/saya.php')).json.data;
const FORBIDDEN_KEYS = ['npm', 'email', 'id_user', 'id_pengklaim', 'password'];

(async () => {
  const guest = new Client();
  const adm = new Client(); await adm.post('auth/login.php', { identifier: 'admin@lostfound.test', password: 'admin12345' });

  console.log('== 1. Akses dan bentuk respons');
  let r = await guest.get('klaim/masuk.php'); ok(r.status === 401, 'masuk tanpa login -> 401');
  r = await guest.get('klaim/saya.php'); ok(r.status === 401, 'saya tanpa login -> 401');
  r = await guest.post('klaim/putuskan.php', { id_klaim: '1', keputusan: 'ditolak', alasan_penolakan: ALASAN }); ok(r.status === 401, 'putuskan tanpa login -> 401');
  r = await guest.raw('klaim/bukti.php?id_klaim=1'); ok(r.status === 401, 'bukti tanpa login -> 401');
  r = await guest.req('POST', 'klaim/masuk.php', { body: {} }); ok(r.status === 405, 'masuk dengan POST -> 405');
  r = await guest.req('GET', 'klaim/putuskan.php'); ok(r.status === 405, 'putuskan dengan GET -> 405');

  const P = await newUser('Penemu P'), Q = await newUser('Pengklaim Q'), X = await newUser('Orang X');
  const T1 = await buatTemuan(P, 'Temuan Satu');
  const K1 = await klaim(Q, T1);
  let m = await masuk(P);
  ok(m.length === 1, 'masuk: 1 klaim', JSON.stringify(m));
  const it = m[0];
  ok(Object.keys(it).sort().join() === ['alasan_penolakan', 'bisa_diputuskan', 'bisa_diterima', 'bukti_url', 'dibuat_pada', 'deskripsi_klaim', 'diputuskan_pada', 'id_klaim', 'id_laporan', 'kontak_status', 'nama_barang', 'nama_pengklaim', 'no_wa_pengklaim', 'status_klaim'].sort().join(), 'masuk: kunci item sesuai kontrak', Object.keys(it).join());
  ok(it.id_klaim === K1 && it.id_laporan === T1 && it.nama_barang === 'Temuan Satu' && it.nama_pengklaim === 'Pengklaim Q', 'masuk: nilai dasar');
  ok(it.bukti_url === 'klaim/bukti.php?id_klaim=' + K1, 'masuk: bukti_url = URL endpoint', it.bukti_url);
  ok(it.status_klaim === 'menunggu' && it.bisa_diputuskan === true && it.kontak_status === 'tidak_berlaku' && it.no_wa_pengklaim === null && it.alasan_penolakan === null && it.diputuskan_pada === null && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(it.dibuat_pada), 'masuk: klaim menunggu', JSON.stringify(it));
  const bocor = JSON.stringify(m);
  ok(!FORBIDDEN_KEYS.some((k) => k in it) && !bocor.includes(Q.email) && !bocor.includes(Q.npm), 'masuk: tidak membocorkan NPM/email/id_user pengklaim');
  let sy = await saya(Q);
  ok(sy.length === 1 && Object.keys(sy[0]).sort().join() === ['alasan_penolakan', 'dibuat_pada', 'diputuskan_pada', 'id_klaim', 'id_laporan', 'kontak_status', 'nama_barang', 'no_wa_penemu', 'status_klaim'].sort().join(), 'saya: kunci item sesuai kontrak', Object.keys(sy[0] || {}).join());
  ok(sy[0].id_klaim === K1 && sy[0].status_klaim === 'menunggu' && sy[0].kontak_status === 'tidak_berlaku' && sy[0].no_wa_penemu === null && sy[0].nama_barang === 'Temuan Satu', 'saya: nilai dasar');
  const bocor2 = JSON.stringify(sy);
  ok(!bocor2.includes(P.email) && !bocor2.includes(P.npm) && !bocor2.includes('id_user'), 'saya: tidak membocorkan identitas penemu');
  ok((await masuk(Q)).length === 0 && (await saya(P)).length === 0, 'masuk hanya milik pemilik laporan; saya hanya milik pengklaim');
  ok((await masuk(adm)).length === 0 && (await saya(adm)).length === 0, 'admin: daftar kosong, tidak error');
  ok((await masuk(X)).length === 0 && (await saya(X)).length === 0, 'orang lain: kosong');

  console.log('== 2. Pengurutan');
  const P2 = await newUser('Penemu P2'), Q2 = await newUser('Pengklaim Q2');
  const Ta = await buatTemuan(P2, 'Urut A'), Tb = await buatTemuan(P2, 'Urut B'), Tc = await buatTemuan(P2, 'Urut C');
  const ka = klaimSql(Ta, Q2.id, 'ditolak', '2026-12-03 10:00:00');
  const kb = klaimSql(Tb, Q2.id, 'menunggu', '2026-12-01 10:00:00');
  const kc = klaimSql(Tc, Q2.id, 'ditolak', '2026-12-05 10:00:00');
  m = await masuk(P2);
  ok(JSON.stringify(m.map((x) => x.id_klaim)) === JSON.stringify([kb, kc, ka]), 'masuk: menunggu dahulu, lalu dibuat_pada DESC', JSON.stringify(m.map((x) => x.id_klaim)));
  sy = await saya(Q2);
  ok(JSON.stringify(sy.map((x) => x.id_klaim)) === JSON.stringify([kc, ka, kb]), 'saya: dibuat_pada DESC saja (menunggu tidak didahulukan)', JSON.stringify(sy.map((x) => x.id_klaim)));
  const kd = klaimSql(Ta, Q2.id, 'ditolak', '2026-12-03 10:00:00'); // waktu sama: id_klaim DESC
  sy = await saya(Q2);
  ok(sy.findIndex((x) => x.id_klaim === kd) < sy.findIndex((x) => x.id_klaim === ka), 'saya: waktu sama diurut id_klaim DESC');

  console.log('== 3. putuskan: validasi dan hak akses');
  const bukanCsrf = await fetch(BASE + 'klaim/putuskan.php', { method: 'POST', headers: { Cookie: P.cookie }, body: (() => { const f = new FormData(); f.append('id_klaim', String(K1)); f.append('keputusan', 'diterima'); return f; })() });
  ok(bukanCsrf.status === 403 && (await bukanCsrf.json()).code === 'CSRF_INVALID', 'tanpa token CSRF -> 403 CSRF_INVALID');
  r = await put(P, 0, 'diterima'); ok(r.status === 422 && r.json.errors?.id_klaim, 'id_klaim 0 -> 422', JSON.stringify(r.json));
  r = await put(P, K1, 'mungkin'); ok(r.status === 422 && r.json.errors?.keputusan, 'keputusan tidak dikenal -> 422 errors.keputusan');
  r = await put(P, K1, 'ditolak'); ok(r.status === 422 && r.json.errors?.alasan_penolakan, 'ditolak tanpa alasan -> 422');
  r = await put(P, K1, 'ditolak', 'terlalu pendek'.slice(0, 9)); ok(r.status === 422 && r.json.errors?.alasan_penolakan, 'alasan 9 karakter -> 422');
  r = await put(P, K1, 'ditolak', 'x'.repeat(301)); ok(r.status === 422 && r.json.errors?.alasan_penolakan, 'alasan 301 karakter -> 422');
  r = await put(P, 999999, 'diterima'); ok(r.status === 404, 'klaim tidak ada -> 404');
  r = await put(Q, K1, 'diterima'); ok(r.status === 403, 'pengklaim tidak boleh memutuskan -> 403');
  r = await put(X, K1, 'diterima'); ok(r.status === 403, 'orang lain -> 403');
  r = await put(adm, K1, 'diterima'); ok(r.status === 403, 'admin bukan pemilik -> 403');
  ok(sql(`SELECT status_klaim FROM klaim WHERE id_klaim=${K1}`) === 'menunggu' && sql(`SELECT status FROM laporan_barang WHERE id_laporan=${T1}`) === 'dalam_proses_klaim', 'penolakan hak akses tidak mengubah data');
  sql(`UPDATE laporan_barang SET is_disembunyikan=1 WHERE id_laporan=${T1}`);
  r = await put(X, K1, 'diterima'); ok(r.status === 404, 'orang lain pada laporan tersembunyi -> 404 (tidak membocorkan)');
  sql(`UPDATE laporan_barang SET is_disembunyikan=0 WHERE id_laporan=${T1}`);

  console.log('== 4. putuskan: ditolak');
  r = await put(P, K1, 'ditolak', ALASAN);
  ok(r.status === 200 && r.json.data.id_klaim === K1 && r.json.data.status_klaim === 'ditolak', 'ditolak -> 200 + data', JSON.stringify(r.json));
  ok(sql(`SELECT CONCAT(status_klaim,'|',alasan_penolakan,'|',IF(diputuskan_pada IS NULL,'null','set')) FROM klaim WHERE id_klaim=${K1}`) === `ditolak|${ALASAN}|set`, 'klaim: status, alasan, diputuskan_pada terisi');
  ok(sql(`SELECT status FROM laporan_barang WHERE id_laporan=${T1}`) === 'tersedia', 'laporan kembali tersedia');
  r = await put(P, K1, 'diterima'); ok(r.status === 409 && r.json.code === 'LAPORAN_NOT_AVAILABLE', 'putuskan ulang -> 409');
  sy = await saya(Q); m = await masuk(P);
  ok(sy[0].status_klaim === 'ditolak' && sy[0].alasan_penolakan === ALASAN && sy[0].diputuskan_pada && sy[0].kontak_status === 'tidak_berlaku' && sy[0].no_wa_penemu === null, 'saya: alasan penolakan terlihat, tanpa kontak', JSON.stringify(sy[0]));
  ok(m[0].bisa_diputuskan === false && m[0].no_wa_pengklaim === null, 'masuk: ditolak tidak bisa diputuskan, tanpa kontak');
  const K1b = await klaim(Q, T1); ok(K1b > K1, 'setelah ditolak, pengklaim bisa mengajukan lagi');
  r = await put(P, K1b, 'ditolak', ALASAN);
  const K1c = await klaim(Q, T1);
  r = await put(P, K1c, 'ditolak', ALASAN);
  r = await Q.post('klaim/create.php', { id_laporan: String(T1), deskripsi_klaim: 'Ada goresan di sudut kanan bawah barang', bukti_klaim: fileBlob() });
  ok(r.status === 403 && r.json.code === 'CLAIM_LIMIT_REACHED', 'klaim ke-4 pada laporan yang sama -> 403 (batas 3 tetap berlaku)');

  console.log('== 5. putuskan: diterima, aturan kontak, arsip');
  const T2 = await buatTemuan(P, 'Temuan Dua');
  const K2 = await klaim(Q, T2);
  r = await put(P, K2, 'diterima', 'alasan ini harus diabaikan');
  ok(r.status === 200 && r.json.data.status_klaim === 'diterima', 'diterima -> 200');
  ok(sql(`SELECT CONCAT(status_klaim,'|',IFNULL(alasan_penolakan,'null'),'|',IF(diputuskan_pada IS NULL,'null','set')) FROM klaim WHERE id_klaim=${K2}`) === 'diterima|null|set', 'diterima: alasan diabaikan, diputuskan_pada terisi');
  ok(sql(`SELECT status FROM laporan_barang WHERE id_laporan=${T2}`) === 'dalam_proses_klaim', 'laporan tetap dalam_proses_klaim');
  r = await put(P, K2, 'ditolak', ALASAN); ok(r.status === 409, 'sudah diterima lalu ditolak -> 409');
  m = await masuk(P); const mk2 = m.find((x) => x.id_klaim === K2);
  ok(mk2.kontak_status === 'tersedia' && mk2.no_wa_pengklaim === Q.wa && mk2.bisa_diputuskan === false, 'masuk: nomor pengklaim tersedia setelah diterima', JSON.stringify(mk2));
  sy = await saya(Q); const sk2 = sy.find((x) => x.id_klaim === K2);
  ok(sk2.kontak_status === 'tersedia' && sk2.no_wa_penemu === P.wa && sk2.diputuskan_pada, 'saya: nomor penemu tersedia setelah diterima', JSON.stringify(sk2));
  ok(!JSON.stringify(sy).includes(P.email) && !JSON.stringify(m).includes(Q.email), 'kontak tidak ikut membocorkan email');
  sql(`UPDATE user SET no_wa=NULL WHERE id_user=${Q.id}`);
  m = await masuk(P);
  ok(m.find((x) => x.id_klaim === K2).kontak_status === 'belum_diisi' && m.find((x) => x.id_klaim === K2).no_wa_pengklaim === null, 'pengklaim belum mengisi nomor -> belum_diisi, null');
  sql(`UPDATE user SET no_wa=NULL WHERE id_user=${P.id}`);
  sy = await saya(Q); ok(sy.find((x) => x.id_klaim === K2).kontak_status === 'belum_diisi', 'penemu belum mengisi nomor -> belum_diisi (di saya)');
  sql(`UPDATE user SET no_wa='${Q.wa}' WHERE id_user=${Q.id}`); sql(`UPDATE user SET no_wa='${P.wa}' WHERE id_user=${P.id}`);
  r = await P.post('laporan/update_status.php', { id_laporan: String(T2), status: 'dikembalikan' });
  ok(r.status === 200, 'penemu menandai dikembalikan setelah klaim diterima -> 200 (arsip otomatis)', JSON.stringify(r.json));
  m = await masuk(P); sy = await saya(Q);
  const ma = m.find((x) => x.id_klaim === K2), sa = sy.find((x) => x.id_klaim === K2);
  ok(ma && sa, 'klaim pada laporan yang sudah diarsipkan tetap tampil sebagai riwayat');
  ok(ma.kontak_status === 'diarsipkan' && ma.no_wa_pengklaim === null && sa.kontak_status === 'diarsipkan' && sa.no_wa_penemu === null, 'setelah diarsipkan nomor berhenti tampil', JSON.stringify([ma, sa]));

  console.log('== 6. Laporan disembunyikan admin');
  const P3 = await newUser('Penemu P3'), Q3 = await newUser('Pengklaim Q3');
  const T3 = await buatTemuan(P3, 'Temuan Tiga'); const K3 = await klaim(Q3, T3);
  sql(`UPDATE laporan_barang SET is_disembunyikan=1 WHERE id_laporan=${T3}`);
  m = await masuk(P3);
  ok(m.length === 1 && m[0].status_klaim === 'menunggu' && m[0].bisa_diputuskan === false, 'masuk: menunggu pada laporan tersembunyi -> bisa_diputuskan false', JSON.stringify(m[0]));
  r = await put(P3, K3, 'diterima'); ok(r.status === 409 && r.json.code === 'LAPORAN_NOT_AVAILABLE', 'putuskan diterima pada laporan tersembunyi -> 409');
  r = await put(P3, K3, 'ditolak', ALASAN); ok(r.status === 409, 'putuskan ditolak pada laporan tersembunyi -> 409');
  ok(sql(`SELECT CONCAT(status_klaim,'|',IFNULL(diputuskan_pada,'null')) FROM klaim WHERE id_klaim=${K3}`) === 'menunggu|null' && sql(`SELECT status FROM laporan_barang WHERE id_laporan=${T3}`) === 'dalam_proses_klaim', '409 tidak mengubah data');
  sql(`UPDATE laporan_barang SET is_disembunyikan=0 WHERE id_laporan=${T3}`);
  r = await put(P3, K3, 'diterima'); ok(r.status === 200, 'setelah dipulihkan, klaim bisa diputuskan');
  sql(`UPDATE laporan_barang SET is_disembunyikan=1 WHERE id_laporan=${T3}`);
  m = await masuk(P3); sy = await saya(Q3);
  ok(m[0].kontak_status === 'disembunyikan' && m[0].no_wa_pengklaim === null && sy[0].kontak_status === 'disembunyikan' && sy[0].no_wa_penemu === null, 'diterima tetapi laporan tersembunyi -> nomor disembunyikan', JSON.stringify([m[0], sy[0]]));
  sql(`UPDATE laporan_barang SET is_diarsipkan=1, tanggal_arsip=NOW() WHERE id_laporan=${T3}`);
  m = await masuk(P3); ok(m[0].kontak_status === 'diarsipkan', 'diarsipkan didahulukan dari disembunyikan');

  console.log('== 7. bukti');
  const buktiUrl = sql(`SELECT bukti_url FROM klaim WHERE id_klaim=${K1}`);
  r = await P.raw('klaim/bukti.php?id_klaim=' + K1);
  ok(r.status === 200 && r.headers.get('content-type') === 'image/png' && r.buf.equals(PNG), 'penemu: 200, image/png, byte sama dengan unggahan', r.status + ' ' + r.headers.get('content-type'));
  ok(r.headers.get('x-content-type-options') === 'nosniff' && /private/.test(r.headers.get('cache-control') || ''), 'header nosniff dan Cache-Control private');
  r = await Q.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 200 && r.buf.equals(PNG), 'pengklaim: 200');
  r = await adm.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 200, 'admin: 200');
  r = await X.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 403, 'orang lain: 403');
  ok(r.buf.length < 400 && !r.buf.equals(PNG), 'orang lain tidak menerima byte gambar');
  r = await P.raw('klaim/bukti.php?id_klaim=999999'); ok(r.status === 404, 'klaim tidak ada -> 404');
  r = await P.raw('klaim/bukti.php?id_klaim=abc'); ok(r.status === 404, 'id bukan angka -> 404');
  r = await P.raw('klaim/bukti.php'); ok(r.status === 404, 'tanpa id -> 404');
  // MIME dari isi berkas, bukan ekstensi
  writeFileSync(ROOT + 'uploads/klaim/abc123.jpg', PNG); sql(`UPDATE klaim SET bukti_url='uploads/klaim/abc123.jpg' WHERE id_klaim=${K1}`);
  r = await P.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 200 && r.headers.get('content-type') === 'image/png', 'Content-Type dari isi berkas (png berekstensi .jpg)', r.headers.get('content-type'));
  writeFileSync(ROOT + 'uploads/klaim/abc124.png', '<?php echo 1; ?> bukan gambar'); sql(`UPDATE klaim SET bukti_url='uploads/klaim/abc124.png' WHERE id_klaim=${K1}`);
  r = await P.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 404 && !r.buf.toString().includes('bukan gambar'), 'berkas non-gambar tidak disajikan');
  for (const bad of ['uploads/laporan/abc123.jpg', 'uploads/klaim/../../api/_lib/config.php', 'uploads/klaim/ABC.png', '../uploads/klaim/abc123.jpg', 'uploads/klaim/abc123.gif']) {
    sql(`UPDATE klaim SET bukti_url='${bad.replace(/\n/g, '')}' WHERE id_klaim=${K1}`);
    r = await P.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 404, 'bukti_url tidak sesuai pola -> 404: ' + bad, String(r.status));
  }
  sql(`UPDATE klaim SET bukti_url='uploads/klaim/tidakada.png' WHERE id_klaim=${K1}`);
  r = await P.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 404, 'berkas hilang dari disk -> 404');
  for (const f of ['abc123.jpg', 'abc124.png']) try { unlinkSync(ROOT + 'uploads/klaim/' + f); } catch {}
  sql(`UPDATE klaim SET bukti_url='${buktiUrl}' WHERE id_klaim=${K1}`);
  r = await P.raw('klaim/bukti.php?id_klaim=' + K1); ok(r.status === 200, 'dipulihkan: 200 lagi');
  const T7 = await buatTemuan(P3, 'Temuan Tujuh'); const K7 = await klaim(Q3, T7);
  sql(`UPDATE laporan_barang SET is_disembunyikan=1, is_diarsipkan=1 WHERE id_laporan=${T7}`);
  ok((await P3.raw('klaim/bukti.php?id_klaim=' + K7)).status === 200 && (await Q3.raw('klaim/bukti.php?id_klaim=' + K7)).status === 200, 'bukti tetap bisa dilihat pihak berhak walau laporan tersembunyi/diarsipkan');

  console.log('== 8. Kunci baris dan konsistensi');
  const tahan = async (id, ms, fn) => {
    const holder = spawn('mariadb', ['-uroot', 'lostfound', '-e', `BEGIN; SELECT id_laporan FROM laporan_barang WHERE id_laporan=${id} FOR UPDATE; SELECT SLEEP(${ms / 1000}); COMMIT;`]);
    const selesai = new Promise((res) => holder.on('close', res));
    await new Promise((res) => setTimeout(res, 400));
    const t0 = Date.now(); const out = await fn(); const dt = Date.now() - t0;
    await selesai;
    return { out, dt };
  };
  const P8 = await newUser('Penemu P8'), Q8 = await newUser('Pengklaim Q8');
  const T8 = await buatTemuan(P8, 'Kunci Putuskan'); const K8 = await klaim(Q8, T8);
  let h = await tahan(T8, 2000, () => put(P8, K8, 'diterima'));
  ok(h.out.status === 200 && h.dt >= 1200, 'putuskan menunggu kunci laporan (' + h.dt + ' ms)', JSON.stringify(h.out.json));
  const T9 = await buatTemuan(P8, 'Kunci Ganda'); const K9 = await klaim(Q8, T9);
  const P8b = await sesiLain(P8);
  h = await tahan(T9, 1500, () => Promise.all([put(P8, K9, 'diterima'), put(P8b, K9, 'ditolak', ALASAN)]));
  const sts = h.out.map((x) => x.status).sort().join();
  const stK = sql(`SELECT status_klaim FROM klaim WHERE id_klaim=${K9}`), stL = sql(`SELECT status FROM laporan_barang WHERE id_laporan=${T9}`);
  ok(sts === '200,409' && ((stK === 'diterima' && stL === 'dalam_proses_klaim') || (stK === 'ditolak' && stL === 'tersedia')), 'dua putuskan bersamaan: satu 200, satu 409, hasil konsisten', JSON.stringify([sts, stK, stL]));
  const T10 = await buatTemuan(P8, 'Kunci Hapus'); const K10 = await klaim(Q8, T10);
  h = await tahan(T10, 1500, async () => {
    const [rp, rd] = await Promise.all([put(P8, K10, 'ditolak', ALASAN), P8b.post('laporan/delete.php', { id_laporan: String(T10) })]);
    return { rp, rd };
  });
  const ada = Number(sql(`SELECT COUNT(*) FROM laporan_barang WHERE id_laporan=${T10}`)), adaK = Number(sql(`SELECT COUNT(*) FROM klaim WHERE id_klaim=${K10}`));
  ok((h.out.rp.status === 200 && h.out.rd.status === 200 && ada === 0 && adaK === 0) || (h.out.rp.status === 200 && h.out.rd.status !== 200 && ada === 1) || (h.out.rp.status !== 200 && ada === 0 && adaK === 0),
    'putuskan vs hapus bersamaan: tidak ada keadaan setengah jadi', JSON.stringify([h.out.rp.status, h.out.rd.status, ada, adaK]));

  console.log('\nHASIL KLAIM (BE): ' + pass + ' lulus, ' + fail + ' gagal');
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error('ERROR TES:', e); process.exit(2); });
