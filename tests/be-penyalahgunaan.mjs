// Tes BE: penyalahgunaan, admin, pemulihan, arsip, penangguhan akun (KESEPAKATAN-FE-BE.md 6.9-6.14)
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

const lapor = (c, idLap, alasan = 'Isi laporan ini tidak pantas.') => c.post('penyalahgunaan/create.php', { id_laporan_target: String(idLap), alasan });
const admin = new Client();
const tangani = (id, terbukti, yang, extra = {}) => admin.post('admin/penyalahgunaan_tangani.php', { id_pelaporan: String(id), terbukti, ...(yang ? { yang_dilanggar: yang } : {}), ...extra });
const pulihkan = (id) => admin.post('admin/penyalahgunaan_pulihkan.php', { id_pelaporan: String(id) });
const detail = (c, id) => c.get('laporan/detail.php', { id_laporan: String(id) });
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const guest = new Client();
  await admin.post('auth/login.php', { identifier: 'admin@lostfound.test', password: 'admin12345' });
  const P = await newUser('Pemilik'), Q = await newUser('Pelapor Q'), S = await newUser('Pelapor S');

  console.log('== 1. Hak akses');
  for (const path of ['admin/penyalahgunaan_list.php', 'admin/arsip_list.php']) {
    ok((await guest.get(path)).status === 401, path + ' tamu 401');
    ok((await Q.get(path)).status === 403, path + ' mahasiswa 403');
    ok((await admin.get(path)).status === 200, path + ' admin 200');
  }
  for (const path of ['admin/penyalahgunaan_tangani.php', 'admin/penyalahgunaan_pulihkan.php']) {
    ok((await guest.post(path, {})).status === 401, path + ' tamu 401');
    ok((await Q.post(path, { id_pelaporan: '1' })).status === 403, path + ' mahasiswa 403');
    const t = admin.csrf; admin.csrf = 'salah';
    ok((await admin.post(path, { id_pelaporan: '1' })).json.code === 'CSRF_INVALID', path + ' CSRF');
    admin.csrf = t;
  }
  ok((await guest.post('penyalahgunaan/create.php', {})).status === 401, 'create tamu 401');

  console.log('== 2. Create');
  const L = await buatTemuan(P, 'Barang Dilaporkan');
  let r = await lapor(Q, L, 'pendek'); ok(r.status === 422 && r.json.errors.alasan, 'alasan pendek 422');
  r = await lapor(Q, L, 'x'.repeat(501)); ok(r.status === 422, 'alasan panjang 422');
  r = await lapor(Q, 99999); ok(r.status === 404, 'target tidak ada 404');
  r = await lapor(P, L); ok(r.status === 403, 'laporan sendiri 403');
  const LA = await buatTemuan(admin, 'Punya Admin');
  r = await lapor(Q, LA); ok(r.status === 403, 'laporan admin 403');
  r = await detail(Q, L); ok(r.json.data.bisa_dilaporkan === true && r.json.data.sudah_melaporkan === false, 'detail bisa_dilaporkan');
  r = await lapor(Q, L); ok(r.status === 201, 'create 201', JSON.stringify(r.json));
  const R1 = r.json.data.id_pelaporan;
  r = await lapor(Q, L); ok(r.status === 409 && r.json.code === 'DUPLICATE_REPORT', 'duplikat 409');
  r = await detail(Q, L); ok(r.json.data.bisa_dilaporkan === false && r.json.data.sudah_melaporkan === true, 'detail sudah_melaporkan');

  console.log('== 3. Kunci ubah/hapus selama menunggu');
  r = await detail(P, L); ok(r.json.data.bisa_diubah === false, 'detail bisa_diubah false');
  r = await P.get('laporan/saya.php'); let it = r.json.data.find((x) => x.id_laporan === L);
  ok(it.sedang_dilaporkan === true && !it.bisa_diubah && !it.bisa_dihapus && it.status_aksi === 'dikembalikan', 'saya: terkunci, masih bisa selesai', JSON.stringify(it));
  ok((await P.post('laporan/update.php', { id_laporan: String(L), ...isi() })).status === 409, 'update 409');
  ok((await P.post('laporan/delete.php', { id_laporan: String(L) })).status === 409, 'delete 409');
  r = await tangani(R1, 'tidak'); ok(r.status === 200 && r.json.data.status === 'ditutup', 'tutup');
  ok((await P.post('laporan/update.php', { id_laporan: String(L), ...isi() })).status === 200, 'update boleh setelah ditutup');
  ok((await tangani(R1, 'tidak')).status === 409, 'tangani dua kali 409');
  ok((await pulihkan(R1)).status === 409, 'pulihkan yang ditutup 409');
  ok((await tangani(99999, 'tidak')).status === 404, 'tangani tidak ada 404');
  r = await tangani(R1, 'mungkin'); ok(r.status === 422 && r.json.errors.terbukti, 'terbukti invalid');
  r = await tangani(R1, 'ya'); ok(r.status === 422 && r.json.errors.yang_dilanggar, 'yang_dilanggar wajib');
  r = await tangani(R1, 'tidak', null, { catatan_admin: 'x'.repeat(301) }); ok(r.status === 422, 'catatan panjang');

  console.log('== 4. Konten dan pulihkan');
  const A = (await lapor(Q, L)).json.data.id_pelaporan, B = (await lapor(S, L)).json.data.id_pelaporan;
  r = await tangani(A, 'ya', 'konten', { catatan_admin: 'Melanggar' }); ok(r.status === 200, 'konten ok', JSON.stringify(r.json));
  ok((await detail(guest, L)).status === 404, 'konten tersembunyi 404');
  ok((await detail(admin, L)).status === 200, 'admin tetap bisa');
  ok((await detail(admin, L)).json.data.bisa_klaim === false, 'admin tidak bisa klaim yang tersembunyi');
  ok((await tangani(B, 'ya', 'konten')).status === 200, 'pelaporan kedua juga');
  r = await pulihkan(A); ok(r.status === 200 && r.json.data.jumlah_dipulihkan === 2, 'pulihkan menandai semua', JSON.stringify(r.json));
  ok((await detail(guest, L)).status === 200, 'tampil lagi');
  ok((await pulihkan(B)).status === 409, 'sudah dipulihkan 409');
  ok(sql(`SELECT status FROM laporan_barang WHERE id_laporan=${L}`) === 'tersedia', 'status asli tidak berubah');

  console.log('== 5. Penangguhan akun di setiap titik publik');
  const hilangQ = (await Q.post('laporan/create.php', { jenis_laporan: 'hilang', ...isi({ nama_barang: 'Hilang Q' }) })).json.data.id_laporan;
  const taut = (await P.post('laporan/create.php', { jenis_laporan: 'temuan', id_laporan_terkait: String(hilangQ), ...isi({ nama_barang: 'Temuan Taut' }) })).json.data.id_laporan;
  const hilangP = (await P.post('laporan/create.php', { jenis_laporan: 'hilang', ...isi({ nama_barang: 'Hilang P' }) })).json.data.id_laporan;
  const T2 = await buatTemuan(P, 'Temuan Diterima');
  const K = await klaim(Q, T2); await put(P, K, 'diterima');
  const ada = async () => (await guest.get('laporan/list.php', { q: 'Temuan Taut' })).json.data.length;
  ok(await ada() === 1, 'awal: tampil di list');
  const RA = (await lapor(S, L)).json.data.id_pelaporan;
  r = await tangani(RA, 'ya', 'akun'); ok(r.status === 200, 'akun ditangguhkan', JSON.stringify(r.json));
  ok(await ada() === 0, 'list');
  ok((await detail(guest, taut)).status === 404, 'detail');
  ok((await detail(Q, hilangQ)).json.data.temuan_terkait.length === 0, 'temuan_terkait');
  ok((await Q.get('laporan/saya.php')).json.data.find((x) => x.id_laporan === hilangQ).jumlah_temuan_terkait === 0, 'saya.jumlah_temuan_terkait');
  r = await S.post('laporan/create.php', { jenis_laporan: 'temuan', id_laporan_terkait: String(hilangP), ...isi() });
  ok(r.status === 422 && r.json.errors.id_laporan_terkait, 'tautan ke laporan akun ditangguhkan');
  r = await S.post('klaim/create.php', { id_laporan: String(L), deskripsi_klaim: 'Ada goresan di sudut kanan bawah barang', bukti_klaim: fileBlob() });
  ok(r.status === 404, 'klaim create 404', String(r.status));
  ok((await lapor(Q, taut)).status === 404, 'lapor laporan akun ditangguhkan 404');
  let k = (await saya(Q)).find((x) => x.id_klaim === K);
  ok(k.kontak_status === 'disembunyikan' && k.no_wa_penemu === null, 'nomor penemu ditahan', JSON.stringify(k));
  ok((await P.get('laporan/saya.php')).status === 401, 'sesi ditangguhkan jadi tamu');
  r = await new Client().post('auth/login.php', { identifier: P.email, password: 'pass12345' }); ok(r.json.code === 'ACCOUNT_SUSPENDED', 'login ditolak');
  ok((await detail(admin, taut)).status === 200, 'admin tetap lihat detail');
  r = await pulihkan(RA); ok(r.status === 200, 'aktifkan akun');
  ok(await ada() === 1, 'tampil lagi');
  await P.post('auth/login.php', { identifier: P.email, password: 'pass12345' });
  k = (await saya(Q)).find((x) => x.id_klaim === K); ok(k.kontak_status === 'tersedia', 'nomor tampil lagi');

  console.log('== 6. Pengklaim ditangguhkan');
  const N = await newUser('Nakal'), U = await newUser('Saksi');
  const T3 = await buatTemuan(P, 'Temuan Tiga'); const K3 = await klaim(N, T3);
  const LN = await buatTemuan(N, 'Milik Nakal');
  const RN = (await lapor(U, LN)).json.data.id_pelaporan; await tangani(RN, 'ya', 'akun');
  k = (await masuk(P)).find((x) => x.id_klaim === K3);
  ok(k.bisa_diputuskan === true && k.bisa_diterima === false, 'hanya bisa ditolak', JSON.stringify(k));
  ok((await put(P, K3, 'diterima')).status === 409, 'terima 409');
  ok(sql(`SELECT status_klaim FROM klaim WHERE id_klaim=${K3}`) === 'menunggu', 'klaim tetap menunggu');
  ok((await put(P, K3, 'ditolak', ALASAN)).status === 200, 'tolak boleh');
  ok(sql(`SELECT status FROM laporan_barang WHERE id_laporan=${T3}`) === 'tersedia', 'barang kembali tersedia');

  console.log('== 7. Daftar admin dan arsip');
  r = await admin.get('admin/penyalahgunaan_list.php', { limit: '2' });
  ok(r.json.data.length === 2 && r.json.meta.total >= 5, 'paginasi');
  const keys = Object.keys(r.json.data[0]);
  ok(!['id_user_target', 'id_pelapor', 'email', 'npm'].some((x) => keys.includes(x)), 'tanpa data pribadi', keys.join());
  ok((await admin.get('admin/penyalahgunaan_list.php', { status: 'x' })).status === 422, 'status invalid');
  r = await admin.get('admin/penyalahgunaan_list.php', { status: 'ditutup' }); ok(r.json.data.every((x) => x.status === 'ditutup') && r.json.data.length >= 1, 'filter status');
  await P.post('laporan/update_status.php', { id_laporan: String(hilangP), status: 'ditemukan' });
  r = await admin.get('admin/arsip_list.php', { q: 'Hilang P' }); ok(r.json.data.length === 1 && r.json.data[0].tanggal_arsip && r.json.data[0].pelapor_nama === 'Pemilik', 'arsip');
  sql(`UPDATE user SET status_akun='ditangguhkan' WHERE id_user=${P.id}`);
  r = await admin.get('admin/arsip_list.php', { q: 'Hilang P' }); ok(r.json.data.length === 1, 'arsip tetap tampil walau akun ditangguhkan');
  sql(`UPDATE user SET status_akun='aktif' WHERE id_user=${P.id}`);

  console.log('== 8. Target admin, target terhapus, batas, kunci');
  sql(`INSERT INTO pelaporan_penyalahgunaan (id_pelapor,id_laporan_target,id_user_target,alasan) VALUES (${Q.id},${LA},2,'uji target admin')`);
  let id = Number(sql('SELECT MAX(id_pelaporan) FROM pelaporan_penyalahgunaan'));
  ok((await tangani(id, 'ya', 'akun')).status === 403, 'admin tidak bisa ditangguhkan');
  ok(sql('SELECT status_akun FROM user WHERE id_user=2') === 'aktif', 'admin tetap aktif');
  sql(`INSERT INTO pelaporan_penyalahgunaan (id_pelapor,id_laporan_target,id_user_target,alasan) VALUES (${Q.id},NULL,${S.id},'target sudah dihapus')`);
  id = Number(sql('SELECT MAX(id_pelaporan) FROM pelaporan_penyalahgunaan'));
  ok((await tangani(id, 'ya', 'konten')).status === 409, 'target terhapus 409');
  ok((await tangani(id, 'tidak')).status === 200, 'bisa ditutup');
  const M = await newUser('Rajin');
  for (let i = 0; i < 10; i++) sql(`INSERT INTO pelaporan_penyalahgunaan (id_pelapor,alasan,status) VALUES (${M.id},'isi batas','ditutup')`);
  ok((await lapor(M, L)).status === 429, 'batas 10/hari');

  // Baris laporan ditahan sesi SQL lain: create, update, dan tangani harus menunggu.
  const LK = await buatTemuan(S, 'Barang Kunci');
  const menunggu = async (fn) => {
    const lock = spawn('mariadb', ['-uroot', 'lostfound', '-e', `START TRANSACTION; SELECT id_laporan FROM laporan_barang WHERE id_laporan=${LK} FOR UPDATE; SELECT SLEEP(1.5); COMMIT;`]);
    await tunggu(300); const t = Date.now(); const res = await fn(); const ms = Date.now() - t;
    await new Promise((d) => (lock.exitCode !== null ? d() : lock.on('exit', d)));
    return { res, ms };
  };
  let w = await menunggu(() => lapor(U, LK)); ok(w.ms > 800 && w.res.status === 201, 'create menunggu kunci', String(w.ms));
  id = w.res.json.data.id_pelaporan;
  w = await menunggu(() => tangani(id, 'tidak')); ok(w.ms > 800, 'tangani menunggu kunci', String(w.ms));

  // Dua create bersamaan dari dua sesi pelapor yang sama.
  const U2 = await sesiLain(U);
  const dua = await Promise.all([lapor(U, LK), lapor(U2, LK)]);
  ok(dua.map((x) => x.status).sort().join() === '201,409', 'create ganda', dua.map((x) => x.status).join());

  console.log(`HASIL PENYALAHGUNAAN (BE): ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); process.exit(1); });
