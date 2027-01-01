const { JSDOM, VirtualConsole } = require('jsdom');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = []; let pass = 0, fail = 0;
const ok = (c, n, x = '') => { if (c) pass++; else { fail++; console.log('  GAGAL:', n, x); } };
async function open(page, uid) {
  const vc = new VirtualConsole(); vc.on('jsdomError', (e) => { if (!/fonts|navigation|Not implemented/i.test(e.message)) errs.push(page + ': ' + e.message); });
  const dom = await JSDOM.fromURL('http://127.0.0.1:8082/' + page, { runScripts: 'dangerously', resources: 'usable', pretendToBeVisual: true, virtualConsole: vc,
    beforeParse(w) {
      w.scrollTo = () => {}; const m = uid ? { lf_mock_user: String(uid) } : {};
      Object.defineProperty(w, 'sessionStorage', { value: { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } } });
      const D = w.HTMLDialogElement.prototype; D.showModal = function () { this.setAttribute('open', ''); }; D.close = function () { this.removeAttribute('open'); };
    } });
  await sleep(1500); return { w: dom.window, d: dom.window.document };
}
const t = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : null);
const click = (el) => el.dispatchEvent(new (el.ownerDocument.defaultView.MouseEvent)('click', { bubbles: true }));
const items = (d) => [...d.querySelectorAll('.my-item')];
const names = (d) => items(d).map((x) => t(x.querySelector('h3')));
const btnOf = (root, text) => [...root.querySelectorAll('button, a.btn')].find((b) => t(b) === text);
const badgeOf = (it) => t(it.querySelector('.badges .badge'));
const refresh = async (r) => { r.w.dispatchEvent(new r.w.Event('focus')); await sleep(700); };
const as = (r, uid) => r.w.sessionStorage.setItem('lf_mock_user', String(uid));
const klaimBaru = async (r, uid, idLap, deskripsi) => {
  const asli = r.w.sessionStorage.getItem('lf_mock_user'); as(r, uid);
  const res = await r.w.LF.api.post('klaim/create.php', { id_laporan: String(idLap), deskripsi_klaim: deskripsi || 'Ada goresan kecil di sudut kanan bawah barang', bukti_klaim: new r.w.File(['x'], 'b.png', { type: 'image/png' }) });
  as(r, asli); return res;
};

const toasts = (d) => t(d.getElementById('toasts'));
const rows = (d, s) => [...d.querySelectorAll(s + ' .row')];
const submit = (w, form) => form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));

(async () => {
  console.log('== Akses panel admin');
  let r = await open('admin.html', 1);
  ok(/Akses ditolak/.test(t(r.d.getElementById('admin-root'))), 'mahasiswa ditolak');
  r = await open('admin.html', 2);
  ok(rows(r.d, '#abuse-list').length === 1, 'admin: 1 pelaporan menunggu');
  ok(!!r.d.querySelector('#user-menu a[href="admin.html"]') && !!r.d.querySelector('.nav-links a[href="admin.html"]'), 'tautan Panel Admin di menu dan navbar');
  ok(r.w.LF.homeFor({ role: 'admin' }) === 'admin.html' && r.w.LF.homeFor({ role: 'mahasiswa' }) === 'index.html', 'homeFor');

  console.log('== Tangani lalu pulihkan');
  click(btnOf(r.d.querySelector('#abuse-list'), 'Tangani'));
  const f = r.d.getElementById('handle-form');
  submit(r.w, f); await sleep(200);
  ok(/Pilih hasil/.test(t(f)), 'validasi: hasil wajib');
  f.querySelector('[name="terbukti"][value="ya"]').click();
  ok(r.d.getElementById('grp-dilanggar').hidden === false, 'pilihan pelanggaran muncul');
  f.querySelector('[name="yang_dilanggar"][value="konten"]').click();
  submit(r.w, f); await sleep(1200);
  ok(rows(r.d, '#abuse-list').length === 0, 'hilang dari Menunggu');
  click(r.d.querySelector('[data-status="ditindaklanjuti"]')); await sleep(700);
  ok(/Konten disembunyikan/.test(t(r.d.getElementById('abuse-list'))), 'lencana konten disembunyikan');
  click(btnOf(r.d.querySelector('#abuse-list'), 'Pulihkan')); await sleep(100);
  click(btnOf(r.d.querySelector('dialog[open]:not(#handle-dialog)'), 'Ya, pulihkan')); await sleep(1200);
  ok(!btnOf(r.d.querySelector('#abuse-list'), 'Pulihkan') && /Dipulihkan/.test(t(r.d.getElementById('abuse-list'))), 'sudah dipulihkan');

  console.log('== Arsip');
  click(r.d.getElementById('tab-arsip')); await sleep(700);
  ok(rows(r.d, '#arsip-list').length === 1 && /Kartu Parkir/.test(t(r.d.getElementById('arsip-list'))), 'arsip tampil');
  const q = r.d.getElementById('arsip-search'); q.elements.q.value = 'tidak ada'; submit(r.w, q); await sleep(700);
  ok(/Arsip kosong/.test(t(r.d.getElementById('arsip-list'))), 'pencarian kosong');

  console.log('== Dialog lapor di detail');
  r = await open('detail.html?id=5', 1);
  ok(!r.d.getElementById('report-open') && /sudah melaporkan/.test(t(r.d.getElementById('detail-root'))), 'sudah melaporkan');
  r = await open('detail.html?id=1', 1);
  click(r.d.getElementById('report-open'));
  const rf = r.d.getElementById('report-form');
  rf.elements.alasan.value = 'pendek'; submit(r.w, rf); await sleep(200);
  ok(/minimal 10/.test(t(rf)), 'validasi alasan');
  rf.elements.alasan.value = 'Deskripsi menyesatkan pembaca.'; submit(r.w, rf); await sleep(1500);
  ok(!r.d.getElementById('report-open') && /sudah melaporkan/.test(t(r.d.getElementById('detail-root'))), 'terkirim');
  r = await open('detail.html?id=2', 1); ok(!r.d.getElementById('report-open'), 'pemilik tanpa tombol lapor');
  r = await open('detail.html?id=1'); ok(!r.d.getElementById('report-open'), 'tamu tanpa tombol lapor');

  console.log('== Dampak di halaman mahasiswa (satu jendela)');
  r = await open('klaim-masuk.html', 3);
  await klaimBaru(r, 1, 9);
  const api = async (uid, path, body) => { const asli = r.w.sessionStorage.getItem('lf_mock_user'); as(r, uid); const x = await r.w.LF.api.post(path, body); as(r, asli); return x; };
  const lap = await api(1, 'laporan/create.php', { jenis_laporan: 'hilang', nama_barang: 'Punya Adhan', id_kategori: 7, deskripsi: 'Deskripsi barang yang hilang.', lokasi: 'Kantin', tanggal_kejadian: '2026-12-10' });
  const p = await api(3, 'penyalahgunaan/create.php', { id_laporan_target: lap.data.id_laporan, alasan: 'Akun ini menyalahgunakan sistem.' });
  await api(2, 'admin/penyalahgunaan_tangani.php', { id_pelaporan: p.data.id_pelaporan, terbukti: 'ya', yang_dilanggar: 'akun' });
  await refresh(r);
  const it = items(r.d).find((x) => /Payung Hitam/.test(t(x)));
  ok(!!it && !btnOf(it, 'Terima') && !!btnOf(it, 'Tolak') && /hanya bisa ditolak/.test(t(it)), 'pengklaim ditangguhkan: hanya Tolak');

  console.log('== Laporan terkunci selama dilaporkan');
  r = await open('laporan-saya.html', 3);
  await api(1, 'penyalahgunaan/create.php', { id_laporan_target: 1, alasan: 'Deskripsi menyesatkan pembaca.' });
  await refresh(r);
  const lk = items(r.d).find((x) => /Dompet Kulit/.test(t(x)));
  ok(!!lk && /sedang diperiksa admin/.test(t(lk)) && !btnOf(lk, 'Ubah') && !btnOf(lk, 'Hapus'), 'terkunci dengan penjelasan', t(lk));

  console.log(`HASIL ADMIN (FE): ${pass} lulus, ${fail} gagal`);
  console.log('error JS tak terduga:', JSON.stringify(errs));
  process.exit(fail || errs.length ? 1 : 0);
})().catch((e) => { console.log('ERROR', e); process.exit(1); });
