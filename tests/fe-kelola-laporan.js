const { JSDOM, VirtualConsole } = require('jsdom'); const path = require('path');
const FE = '/tmp/fe-mock'; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
const dlgOf = (d) => d.querySelector('dialog[open]');
const items = (d) => [...d.querySelectorAll('.my-item')];
const itemOf = (d, nama) => items(d).find((x) => t(x.querySelector('h3')) === nama);
const btnOf = (root, text) => [...root.querySelectorAll('button, a.btn')].find((b) => t(b) === text);
(async () => {
  console.log('== Menu akun (dropdown)');
  let r = await open('index.html', 1);
  let menu = r.d.querySelector('#user-menu'), toggle = r.d.querySelector('button.nav-user');
  ok(!!toggle && t(toggle) === 'Adhan' && menu.hidden && toggle.getAttribute('aria-expanded') === 'false', 'tertutup awalnya, tombol bernama pengguna');
  click(toggle); await sleep(30);
  ok(!menu.hidden && toggle.getAttribute('aria-expanded') === 'true', 'klik membuka menu');
  const labels = [...menu.querySelectorAll('a, button')].map(t);
  ok(JSON.stringify(labels) === JSON.stringify(['Laporan Saya', 'Klaim Masuk', 'Klaim Saya', 'Profil', 'Keluar']), 'isi menu: Laporan Saya, Klaim Masuk, Klaim Saya, Profil, Keluar', JSON.stringify(labels));
  ok(!menu.querySelector('a[href*="admin"]'), 'belum ada tautan Panel Admin (menyusul di Bagian C)');
  ok(['laporan-saya.html', 'klaim-masuk.html', 'klaim-saya.html', 'profil.html'].every((h) => menu.querySelector('a[href="' + h + '"]')), 'tautan menuju halaman akun yang benar');
  menu.dispatchEvent(new r.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await sleep(30);
  ok(menu.hidden && toggle.getAttribute('aria-expanded') === 'false', 'Escape menutup menu');
  click(toggle); await sleep(30); click(r.d.body); await sleep(30);
  ok(menu.hidden, 'klik di luar menutup menu');
  r = await open('index.html', 2);
  ok(![...r.d.querySelectorAll('#user-menu a')].some((a) => /laporan-saya|klaim/.test(a.getAttribute('href'))) && !!r.d.querySelector('#user-menu a[href="profil.html"]'), 'admin: tidak ada Laporan Saya maupun Klaim');
  r = await open('index.html'); ok(!r.d.querySelector('#user-menu') && !!r.d.querySelector('.nav-actions a.btn'), 'tamu: tombol Login, tanpa menu');

  console.log('== Laporan Saya (Adhan)');
  r = await open('laporan-saya.html', 1);
  ok(r.d.querySelectorAll('#account-tabs a').length === 4 && r.d.querySelector('#account-tabs a[aria-current="page"]').getAttribute('href') === 'laporan-saya.html', 'tab akun: 4 tab, Laporan Saya aktif');
  const heads = [...r.d.querySelectorAll('.my-section h2')].map(t);
  ok(JSON.stringify(heads) === JSON.stringify(['Laporan aktif (3)', 'Arsip (1)']), 'bagian aktif dan arsip', JSON.stringify(heads));
  let it = itemOf(r.d, 'Payung Lipat');
  ok(!!it && /1 temuan terkait/.test(t(it.querySelector('a.badge'))) && it.querySelector('a.badge').getAttribute('href') === 'detail.html?id=6', 'lencana "1 temuan terkait" menaut ke detail');
  ok(!!btnOf(it, 'Ubah') && !!btnOf(it, 'Tandai Sudah Ditemukan') && !!btnOf(it, 'Hapus') && !btnOf(it, 'Tandai Sudah Dikembalikan'), 'laporan hilang aktif: Ubah, Tandai Sudah Ditemukan, Hapus');
  ok(btnOf(it, 'Ubah').getAttribute('href') === 'buat-laporan.html?edit=6', 'tautan Ubah memakai ?edit=ID');
  it = itemOf(r.d, 'Kacamata Hitam');
  ok(!!it && /disembunyikan oleh admin/.test(t(it.querySelector('.lock-note'))) && /tidak dapat diubah, dihapus, atau ditandai selesai/.test(t(it.querySelector('.lock-note'))), 'disembunyikan: pesan penjelasan terkunci');
  ok(!btnOf(it, 'Ubah') && !btnOf(it, 'Hapus') && !it.querySelector('.btn-primary') && !!btnOf(it, 'Lihat'), 'disembunyikan: hanya tombol Lihat');
  ok(/Disembunyikan admin/.test(t(it.querySelector('.badges'))), 'lencana "Disembunyikan admin"');
  it = itemOf(r.d, 'Kartu Parkir');
  ok(!!it && /Diarsipkan/.test(t(it.querySelector('.badges'))) && /sudah selesai dan diarsipkan/.test(t(it.querySelector('.lock-note'))) && !btnOf(it, 'Hapus'), 'arsip: lencana + pesan, tanpa Hapus');

  console.log('== Tandai selesai (dengan konfirmasi)');
  it = itemOf(r.d, 'Kunci Motor Honda Vario');
  click(btnOf(it, 'Tandai Sudah Ditemukan')); await sleep(50);
  let dlg = dlgOf(r.d);
  ok(!!dlg && /Tandai barang sudah ditemukan/.test(t(dlg.querySelector('h2'))) && /tidak dapat dibatalkan/.test(t(dlg)), 'dialog konfirmasi tampil');
  click(btnOf(dlg, 'Batal')); await sleep(400);
  ok(!dlgOf(r.d) && /Laporan aktif \(3\)/.test(t(r.d.querySelector('.my-section h2'))), 'Batal: tidak ada perubahan');
  click(btnOf(itemOf(r.d, 'Kunci Motor Honda Vario'), 'Tandai Sudah Ditemukan')); await sleep(50);
  click(btnOf(dlgOf(r.d), 'Ya, tandai ditemukan')); await sleep(1200);
  const heads2 = [...r.d.querySelectorAll('.my-section h2')].map(t);
  ok(JSON.stringify(heads2) === JSON.stringify(['Laporan aktif (2)', 'Arsip (2)']), 'setelah konfirmasi: laporan pindah ke Arsip', JSON.stringify(heads2));
  it = itemOf(r.d, 'Kunci Motor Honda Vario'); ok(!!it && !btnOf(it, 'Hapus') && /Ditemukan/.test(t(it.querySelector('.badges'))), 'item arsip: status Ditemukan, terkunci');
  ok(/diarsipkan/.test(t(r.d.querySelector('.toast'))), 'toast sukses');

  console.log('== Hapus laporan');
  click(btnOf(itemOf(r.d, 'Payung Lipat'), 'Hapus')); await sleep(50);
  dlg = dlgOf(r.d);
  ok(!!dlg && /dihapus permanen/.test(t(dlg)) && /tautannya yang dilepas/.test(t(dlg)) && dlg.querySelector('.btn-danger'), 'konfirmasi hapus memperingatkan temuan terkait');
  click(btnOf(dlg, 'Ya, hapus')); await sleep(1200);
  ok(!itemOf(r.d, 'Payung Lipat'), 'laporan hilang dari daftar');
  const dt9 = await r.w.LF.api.get('laporan/detail.php', { id_laporan: 9 });
  ok(dt9.data.laporan_terkait === null, 'temuan terkait tetap ada, tautan dilepas');

  console.log('== Laporan Saya: status lain (Rani)');
  r = await open('laporan-saya.html', 3);
  it = itemOf(r.d, 'Tumbler Stanley');
  ok(!!it && !!btnOf(it, 'Tandai Sudah Dikembalikan') && /Klaim sudah diterima/.test(t(it.querySelector('.lock-note'))) && !btnOf(it, 'Ubah') && !btnOf(it, 'Hapus'), 'dalam proses klaim tanpa klaim menunggu: hanya Tandai Dikembalikan');
  it = itemOf(r.d, 'Dompet Kulit Cokelat'); ok(!!btnOf(it, 'Tandai Sudah Dikembalikan') && !!btnOf(it, 'Ubah') && !btnOf(it, 'Tandai Sudah Ditemukan'), 'temuan tersedia: Ubah, Dikembalikan, Hapus');
  r.w.sessionStorage.setItem('lf_mock_user', '1');
  const kl = await r.w.LF.api.post('klaim/create.php', { id_laporan: '1', deskripsi_klaim: 'Ada goresan di sudut kanan bawah dompet', bukti_klaim: new r.w.File(['x'], 'b.png', { type: 'image/png' }) });
  r.w.sessionStorage.setItem('lf_mock_user', '3');
  const sy = (await r.w.LF.api.get('laporan/saya.php')).data.find((x) => x.id_laporan === 1);
  ok(kl.success && sy.jumlah_klaim_menunggu === 1 && sy.status_aksi === null && !sy.bisa_diubah && !sy.bisa_dihapus, 'ada klaim menunggu: aksi terkunci', JSON.stringify(sy));
  r = await open('laporan.html?jenis=hilang'); ok(![...r.d.querySelectorAll('#grid .card h3')].some((h) => /Kacamata/.test(t(h))), 'mock publik: laporan disembunyikan tidak tampil');
  r = await open('detail.html?id=10'); ok(/tidak ditemukan/i.test(t(r.d.querySelector('#detail-root'))), 'tamu tidak bisa membuka detail laporan yang disembunyikan');

  console.log('== Mode ubah laporan');
  r = await open('buat-laporan.html?edit=2', 1); let f = r.d.getElementById('report-form'); let e = f.elements;
  ok(t(r.d.getElementById('page-title')) === 'Ubah Laporan' && t(r.d.getElementById('submit')) === 'Simpan Perubahan', 'judul dan tombol mode ubah');
  ok(r.d.getElementById('grp-jenis').hidden && !e.id_laporan.disabled && e.id_laporan.value === '2' && e.id_laporan_terkait.disabled, 'jenis disembunyikan, id_laporan terkirim, tanpa id_laporan_terkait');
  ok(e.nama_barang.value === 'Kunci Motor Honda Vario' && e.lokasi.value === 'J1320' && e.tanggal_kejadian.value === '2026-12-08' && e.id_kategori.value === '2' && /gantungan kunci/.test(e.deskripsi.value), 'form terisi data laporan', e.nama_barang.value + '|' + e.id_kategori.value);
  ok(/hilang/i.test(t(r.d.getElementById('lbl-tanggal'))), 'label tanggal mengikuti jenis (hilang)');
  e.nama_barang.value = 'ab'; click(f.querySelector('#submit')); await sleep(80);
  ok(/minimal 3/.test(t(e.nama_barang.closest('.field').querySelector('.field-error'))), 'validasi FE: nama terlalu pendek');
  e.nama_barang.value = 'Kunci Motor Vario 160'; e.lokasi.value = 'Parkiran'; click(f.querySelector('#submit')); await sleep(1000);
  const dd = await r.w.LF.api.get('laporan/detail.php', { id_laporan: 2 });
  ok(dd.data.nama_barang === 'Kunci Motor Vario 160' && dd.data.lokasi === 'Parkiran' && dd.data.jenis_laporan === 'hilang', 'simpan: data berubah, jenis tetap');
  r = await open('buat-laporan.html?edit=10', 1); ok(!r.d.getElementById('report-form') && /tidak dapat diubah/.test(t(r.d.querySelector('.form-narrow'))) && !!r.d.querySelector('.form-narrow a[href="laporan-saya.html"]'), 'laporan disembunyikan: tidak bisa dibuka untuk diubah');
  r = await open('buat-laporan.html?edit=1', 1); ok(!r.d.getElementById('report-form') && /Hanya pemilik/.test(t(r.d.querySelector('.form-narrow'))), 'bukan pemilik: ditolak');
  r = await open('buat-laporan.html?edit=999', 1); ok(!r.d.getElementById('report-form') && /tidak ditemukan/i.test(t(r.d.querySelector('.form-narrow'))), 'id tidak ada: pesan tidak ditemukan');
  r = await open('buat-laporan.html', 1); ok(t(r.d.getElementById('page-title')) === 'Buat Laporan' && !r.d.getElementById('grp-jenis').hidden && r.d.querySelector('input[name=id_laporan]').disabled, 'mode buat tidak terpengaruh');

  console.log('== Detail untuk pemilik + tab Profil');
  r = await open('detail.html?id=2', 1);
  ok(btnOf(r.d.querySelector('#detail-root'), 'Ubah Laporan')?.getAttribute('href') === 'buat-laporan.html?edit=2' && !!btnOf(r.d.querySelector('#detail-root'), 'Kelola di Laporan Saya'), 'detail pemilik: tombol Ubah Laporan dan Kelola');
  r = await open('detail.html?id=10', 1); ok(!btnOf(r.d.querySelector('#detail-root'), 'Ubah Laporan') && !!btnOf(r.d.querySelector('#detail-root'), 'Kelola di Laporan Saya'), 'detail laporan tersembunyi (pemilik): tanpa Ubah');
  r = await open('detail.html?id=2', 3); ok(!btnOf(r.d.querySelector('#detail-root'), 'Ubah Laporan'), 'bukan pemilik: tanpa tombol Ubah');
  r = await open('profil.html', 1); ok(r.d.querySelectorAll('#account-tabs a').length === 4 && r.d.querySelector('#account-tabs a[aria-current="page"]').getAttribute('href') === 'profil.html', 'profil: tab akun, Profil aktif');
  r = await open('profil.html', 2); ok(r.d.getElementById('account-tabs').hidden, 'profil admin: tab akun disembunyikan');

  console.log('\nHASIL KELOLA LAPORAN (FE): ' + pass + ' lulus, ' + fail + ' gagal');
  console.log('error JS tak terduga:', errs);
  process.exit(fail || errs.length ? 1 : 0);
})().catch((err) => { console.error('ERROR TES', err); process.exit(2); });
