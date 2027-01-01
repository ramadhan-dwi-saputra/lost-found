// Membandingkan bentuk respons mock (FE) dengan BE nyata. Tambahkan endpoint baru ke sini tiap fitur.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const BASE = 'http://127.0.0.1:8081/api/';
const mockSrc = readFileSync((process.env.LF_REPO || '.') + '/frontend/assets/js/mock.js', 'utf8');
const mem = {}; global.window = { APP_CONFIG: {} };
global.sessionStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
window.LF = { ApiError: class extends Error { constructor(st, b) { super(b.message); this.status = st; this.code = b.code; this.errors = b.errors || {}; } } };
(0, eval)(mockSrc); const mock = window.LF.mock;
const keys = (o) => Object.keys(o).sort().join(',');
let bad = 0; const cmp = (nama, a, b) => { const ok = keys(a) === keys(b); if (!ok) { bad++; console.log('  BEDA', nama, '\n   mock:', keys(a), '\n   be  :', keys(b)); } else console.log('  sama', nama); };
async function be(method, path, cookie, csrf, body) {
  const h = { Accept: 'application/json' }; if (cookie) h.Cookie = cookie; let payload;
  if (body) { payload = new FormData(); for (const [k, v] of Object.entries(body)) payload.append(k, v); if (csrf) h['X-CSRF-Token'] = csrf; }
  const res = await fetch(BASE + path, { method, headers: h, body: payload });
  const ck = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).find((c) => c.startsWith('PHPSESSID'));
  return { json: await res.json(), cookie: ck };
}
(async () => {
  let r = await be('POST', 'auth/login.php', null, null, { identifier: 'adhan@mail.com', password: 'password123' });
  const cookie = r.cookie, csrf = r.json.data.csrf_token;
  const sql = (q) => execSync(`mariadb -uroot -N lostfound -e "${q}"`).toString();
  sql("UPDATE laporan_barang SET is_disembunyikan=0 WHERE id_laporan=6");
  const real = (await be('GET', 'laporan/saya.php', cookie)).json.data;
  sessionStorage.setItem('lf_mock_user', '1');
  const mk = (await mock.handle('GET', 'laporan/saya.php', {}, {})).data;
  cmp('laporan/saya item', mk[0], real[0]);
  const rd = (await be('GET', 'laporan/detail.php?id_laporan=6', cookie)).json.data;
  const md = (await mock.handle('GET', 'laporan/detail.php', { id_laporan: 6 }, {})).data;
  cmp('laporan/detail (pemilik)', md, rd);
  const ru = (await be('POST', 'laporan/update.php', cookie, csrf, { id_laporan: 6, nama_barang: 'Payung Lipat', id_kategori: 7, deskripsi: 'Payung lipat warna hitam.', lokasi: 'Kantin', tanggal_kejadian: '2026-11-03' })).json;
  const mu = await mock.handle('POST', 'laporan/update.php', {}, { id_laporan: 6, nama_barang: 'Payung Lipat', id_kategori: 7, deskripsi: 'Payung lipat warna hitam.', lokasi: 'Kantin', tanggal_kejadian: '2026-11-03' });
  cmp('laporan/update (data)', mu.data, ru.data);
  const rs = (await be('POST', 'laporan/update_status.php', cookie, csrf, { id_laporan: 2, status: 'ditemukan' })).json;
  const ms = await mock.handle('POST', 'laporan/update_status.php', {}, { id_laporan: 2, status: 'ditemukan' });
  cmp('laporan/update_status (data)', ms.data, rs.data);
  const e1 = (await be('POST', 'laporan/update_status.php', cookie, csrf, { id_laporan: 2, status: 'ditemukan' })).json;
  let e2; try { await mock.handle('POST', 'laporan/update_status.php', {}, { id_laporan: 2, status: 'ditemukan' }); } catch (e) { e2 = e; }
  console.log('  kode galat ulang: be=' + e1.code + ' mock=' + (e2?.code ?? '?')); if (e1.code !== (e2?.code)) bad++;
  const rdl = (await be('POST', 'laporan/delete.php', cookie, csrf, { id_laporan: 6 })).json;
  const mdl = await mock.handle('POST', 'laporan/delete.php', {}, { id_laporan: 6 });
  console.log('  delete: be data=' + JSON.stringify(rdl.data) + ' mock data=' + JSON.stringify(mdl.data)); if (rdl.data !== mdl.data) bad++;

  // ---- Klaim (Bagian B): bentuk item masuk/saya dan data putuskan
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const png = () => new File([PNG], 'x.png', { type: 'image/png' });
  const tm = (await be('POST', 'laporan/create.php', cookie, csrf, { jenis_laporan: 'temuan', nama_barang: 'Barang Kontrak', id_kategori: 3, deskripsi: 'Deskripsi barang kontrak cukup panjang.', lokasi: 'Kantin', tanggal_kejadian: '2026-12-10' })).json;
  const idTemuan = tm.data.id_laporan;
  const lr = await be('POST', 'auth/login.php', null, null, { identifier: 'rani@mail.com', password: 'password123' });
  const kr = (await be('POST', 'klaim/create.php', lr.cookie, lr.json.data.csrf_token, { id_laporan: idTemuan, deskripsi_klaim: 'Ada goresan di sudut kanan bawah barang', bukti_klaim: png() })).json;
  const idKlaim = kr.data.id_klaim;
  const rmasuk = (await be('GET', 'klaim/masuk.php', cookie)).json.data.find((x) => x.id_klaim === idKlaim);
  const mmasuk = (await mock.handle('GET', 'klaim/masuk.php', {}, {})).data[0];
  cmp('klaim/masuk item', mmasuk, rmasuk);
  const rsaya = (await be('GET', 'klaim/saya.php', lr.cookie)).json.data.find((x) => x.id_klaim === idKlaim);
  sessionStorage.setItem('lf_mock_user', '1');
  const msaya = (await mock.handle('GET', 'klaim/saya.php', {}, {})).data[0];
  cmp('klaim/saya item', msaya, rsaya);
  const enumsOk = (a, b, k) => a[k] === b[k];
  if (!enumsOk(rmasuk, { kontak_status: 'tidak_berlaku' }, 'kontak_status') || rmasuk.no_wa_pengklaim !== null || rmasuk.bisa_diputuskan !== true) { bad++; console.log('  BEDA nilai awal klaim menunggu di BE'); }
  // putuskan: siapkan klaim menunggu di mock (Adhan -> laporan 1 milik Rani), lalu Rani menolak
  const mk1 = await mock.handle('POST', 'klaim/create.php', {}, { id_laporan: 1, deskripsi_klaim: 'x', bukti_klaim: { type: 'image/png', size: 10 } });
  sessionStorage.setItem('lf_mock_user', '3');
  const alasan = 'Ciri yang disebutkan tidak cocok dengan barang.';
  const rp = (await be('POST', 'klaim/putuskan.php', cookie, csrf, { id_klaim: idKlaim, keputusan: 'ditolak', alasan_penolakan: alasan })).json;
  const mp = await mock.handle('POST', 'klaim/putuskan.php', {}, { id_klaim: mk1.data.id_klaim, keputusan: 'ditolak', alasan_penolakan: alasan });
  cmp('klaim/putuskan (data)', mp.data, rp.data);
  const rp2 = (await be('POST', 'klaim/putuskan.php', cookie, csrf, { id_klaim: idKlaim, keputusan: 'diterima' })).json;
  let mp2; try { await mock.handle('POST', 'klaim/putuskan.php', {}, { id_klaim: mk1.data.id_klaim, keputusan: 'diterima' }); } catch (e) { mp2 = e; }
  console.log('  kode galat putuskan ulang: be=' + rp2.code + ' mock=' + (mp2?.code ?? '?')); if (rp2.code !== mp2?.code) bad++;
  const rv = (await be('POST', 'klaim/putuskan.php', cookie, csrf, { id_klaim: idKlaim, keputusan: 'mungkin' })).json;
  let mv; try { await mock.handle('POST', 'klaim/putuskan.php', {}, { id_klaim: mk1.data.id_klaim, keputusan: 'mungkin' }); } catch (e) { mv = e; }
  console.log('  kode galat validasi: be=' + rv.code + ' mock=' + (mv?.code ?? '?') + ' field be=' + Object.keys(rv.errors || {}) + ' mock=' + Object.keys(mv?.errors || {}));
  if (rv.code !== mv?.code || Object.keys(rv.errors || {}).join() !== Object.keys(mv?.errors || {}).join()) bad++;
  // ---- Penyalahgunaan dan admin (Bagian C)
  const la = await be('POST', 'auth/login.php', null, null, { identifier: 'admin@lostfound.test', password: 'admin12345' });
  const adm = [la.cookie, la.json.data.csrf_token];
  const alasanP = 'Deskripsi menyesatkan pembaca.';
  const bc = (await be('POST', 'penyalahgunaan/create.php', cookie, csrf, { id_laporan_target: 1, alasan: alasanP })).json;
  sessionStorage.setItem('lf_mock_user', '1');
  const mc = await mock.handle('POST', 'penyalahgunaan/create.php', {}, { id_laporan_target: 1, alasan: alasanP });
  cmp('penyalahgunaan/create (data)', mc.data, bc.data);
  sessionStorage.setItem('lf_mock_user', '2');
  const bl = (await be('GET', 'admin/penyalahgunaan_list.php', adm[0])).json;
  const ml = await mock.handle('GET', 'admin/penyalahgunaan_list.php', {}, {});
  cmp('admin/list item', ml.data[0], bl.data[0]); cmp('admin/list meta', ml.meta, bl.meta);
  const bt = (await be('POST', 'admin/penyalahgunaan_tangani.php', ...adm, { id_pelaporan: bc.data.id_pelaporan, terbukti: 'ya', yang_dilanggar: 'konten' })).json;
  const mt = await mock.handle('POST', 'admin/penyalahgunaan_tangani.php', {}, { id_pelaporan: mc.data.id_pelaporan, terbukti: 'ya', yang_dilanggar: 'konten' });
  cmp('admin/tangani (data)', mt.data, bt.data);
  const bp = (await be('POST', 'admin/penyalahgunaan_pulihkan.php', ...adm, { id_pelaporan: bc.data.id_pelaporan })).json;
  const mpl = await mock.handle('POST', 'admin/penyalahgunaan_pulihkan.php', {}, { id_pelaporan: mc.data.id_pelaporan });
  cmp('admin/pulihkan (data)', mpl.data, bp.data);
  sql("UPDATE laporan_barang SET is_diarsipkan=1, tanggal_arsip=NOW() WHERE id_laporan=4");
  const ba = (await be('GET', 'admin/arsip_list.php', adm[0])).json;
  const ma = await mock.handle('GET', 'admin/arsip_list.php', {}, {});
  cmp('admin/arsip item', ma.data[0], ba.data[0]);

  console.log(bad ? 'ADA PERBEDAAN' : 'KONTRAK SELARAS'); process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
