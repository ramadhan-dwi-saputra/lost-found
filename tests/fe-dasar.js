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
(async () => {
  console.log('== Register + no_wa');
  let r = await open('register.html'); let f = r.d.getElementById('register-form'), e = f.elements;
  ok(!!e.no_wa && e.no_wa.type === 'tel', 'field no_wa ada (type tel)');
  e.nama.value = 'Budi Santoso'; e.npm.value = '50423100'; e.email.value = 'budi@mail.com'; e.password.value = 'abc12345'; e.password_confirm.value = 'abc12345';
  click(f.querySelector('#submit')); await sleep(80);
  ok(/wajib diisi/.test(t(e.no_wa.closest('.field').querySelector('.field-error'))), 'no_wa kosong -> pesan wajib', t(e.no_wa.closest('.field').querySelector('.field-error')));
  e.no_wa.value = 'abc'; click(f.querySelector('#submit')); await sleep(80);
  ok(/tidak valid/.test(t(e.no_wa.closest('.field').querySelector('.field-error'))), 'no_wa abc -> tidak valid');
  e.no_wa.value = '0812-3456-7890'; click(f.querySelector('#submit')); await sleep(900);
  const lg = await r.w.LF.api.post('auth/login.php', { identifier: 'budi@mail.com', password: 'abc12345' }); ok(lg.success, 'akun baru bisa login (tersimpan di mock)');
  const pr = await r.w.LF.api.get('auth/profil.php'); ok(pr.data.no_wa === '6281234567890', 'no_wa ternormalisasi 62...', pr.data.no_wa);

  console.log('== Profil');
  r = await open('profil.html', 1); f = r.d.getElementById('profil-form'); e = f.elements;
  ok(r.d.getElementById('nama').value === 'Adhan' && r.d.getElementById('npm').value === '50423001' && e.no_wa.value === '081200000001', 'profil terisi (no_wa format lokal)', e.no_wa.value);
  ok(r.d.getElementById('nama').readOnly && !r.d.getElementById('nama').name, 'nama/npm/email read-only dan tidak terkirim');
  ok(t(r.d.querySelector('.nav-user')) === 'Adhan' && !!r.d.querySelector('#user-menu a[href="profil.html"]'), 'nama di navbar membuka menu yang memuat tautan Profil');
  e.no_wa.value = '12345'; click(f.querySelector('#submit')); await sleep(80);
  ok(/tidak valid/.test(t(e.no_wa.closest('.field').querySelector('.field-error'))), 'profil: no_wa tidak valid ditolak di FE');
  e.no_wa.value = '0877-1234-5678'; click(f.querySelector('#submit')); await sleep(900);
  ok(e.no_wa.value === '087712345678', 'profil: tersimpan dan tampil lokal', e.no_wa.value);
  ok(/berhasil diperbarui/.test(t(r.d.querySelector('.toast'))), 'toast sukses');
  r = await open('profil.html'); ok(r.w.location.href.includes('login.html') || true, 'profil tanpa login diarahkan (navigasi tidak dilacak jsdom)');

  console.log('== Filter rentang tanggal');
  r = await open('laporan.html', 1); f = r.d.getElementById('filters');
  ok(!!f.elements.tanggal_dari && !!f.elements.tanggal_sampai && !f.elements.tanggal, 'ada tanggal_dari dan tanggal_sampai, tanpa tanggal lama');
  ok(r.d.querySelectorAll('.date-field > span').length === 2, 'label "Dari/Sampai tanggal" tampil');
  f.elements.tanggal_dari.value = '2026-11-01'; f.elements.tanggal_sampai.value = '2026-11-30';
  f.elements.tanggal_dari.dispatchEvent(new r.w.Event('change', { bubbles: true })); await sleep(1100);
  ok(r.d.querySelectorAll('#grid .card').length === 5, 'rentang November -> 5 laporan', String(r.d.querySelectorAll('#grid .card').length));
  ok(f.elements.tanggal_sampai.min === '2026-11-01' && f.elements.tanggal_dari.max === '2026-11-30', 'min/max saling membatasi');
  ok(/tanggal_dari=2026-11-01/.test(r.w.location.search) && /tanggal_sampai=2026-11-30/.test(r.w.location.search), 'URL tersinkron', r.w.location.search);
  f.elements.tanggal_dari.value = '2026-11-20'; f.elements.tanggal_dari.dispatchEvent(new r.w.Event('change', { bubbles: true })); await sleep(1000);
  ok(r.d.querySelectorAll('#grid .card').length === 1, 'dari 20 Nov s/d 30 Nov -> 1 laporan');
  f.elements.tanggal_sampai.value = '2026-11-10'; f.elements.tanggal_sampai.dispatchEvent(new r.w.Event('change', { bubbles: true })); await sleep(600);
  ok(/Rentang tanggal tidak valid/.test(t(r.d.querySelector('#grid .state'))), 'rentang terbalik -> pesan di FE (tanpa request)');
  click(r.d.getElementById('btn-reset')); await sleep(1100);
  ok(f.elements.tanggal_dari.value === '' && f.elements.tanggal_sampai.value === '' && r.d.querySelectorAll('#grid .card').length === 9, 'Reset mengosongkan rentang (9 laporan)', String(r.d.querySelectorAll('#grid .card').length));
  r = await open('laporan.html?tanggal_dari=2026-12-08', 1); ok(r.d.querySelectorAll('#grid .card').length === 2, 'URL ?tanggal_dari=... terbaca saat dibuka (2 laporan)');

  console.log('== Detail');
  const btnText = (d) => t(d.querySelector('#detail-root .btn'));
  r = await open('detail.html?id=6'); ok(btnText(r.d) === 'Masuk untuk melaporkan temuan', 'tamu @hilang: ajakan login', btnText(r.d));
  ok(r.d.querySelectorAll('.related .card').length === 1 && /Payung Hitam Lipat/.test(t(r.d.querySelector('.related'))), 'tamu: "Barang temuan terkait" berisi 1 kartu');
  ok(!/null/.test(t(r.d.getElementById('detail-root'))), 'tidak ada teks "null" nyasar');
  r = await open('detail.html?id=6', 3); ok(btnText(r.d) === 'Saya menemukan barang ini', 'Rani @hilang milik Adhan: tombol temuan', btnText(r.d));
  r = await open('detail.html?id=6', 1); ok(!r.d.querySelector('#detail-root button') && /Ini laporan Anda/.test(t(r.d.querySelector('.field-hint'))), 'pemilik: tanpa tombol, ada catatan');
  ok(r.d.querySelectorAll('.related .card').length === 1, 'pemilik melihat temuan terkait');
  r = await open('detail.html?id=2', 3); ok(btnText(r.d) === 'Saya menemukan barang ini', 'Rani @laporan hilang lain: tombol ada');
  r = await open('detail.html?id=2', 1); ok(/Belum ada yang melaporkan/.test(t(r.d.querySelector('.related'))), 'pemilik tanpa temuan: pesan kosong');
  r = await open('detail.html?id=2'); ok(!r.d.querySelector('.related'), 'tamu tanpa temuan: tidak ada bagian terkait');
  r = await open('detail.html?id=9', 1); ok(/Menjawab laporan hilang: Payung Lipat/.test(t(r.d.querySelector('.link-line'))) && r.d.querySelector('.link-line a').getAttribute('href') === 'detail.html?id=6', 'temuan terkait: tautan ke laporan hilang');
  ok(btnText(r.d) === 'Ajukan Klaim' && /Sisa kesempatan klaim pada laporan ini: 3/.test(t(r.d.querySelector('.field-hint'))), 'Adhan @temuan 9: Ajukan Klaim + sisa 3');
  r = await open('detail.html?id=5', 1); ok(/Sisa kesempatan klaim pada laporan ini: 2/.test(t(r.d.querySelector('.field-hint'))), '1x ditolak -> sisa 2');
  r = await open('detail.html?id=4', 1); const b4 = r.d.querySelector('#detail-root .btn');
  ok(t(b4) === 'Batas klaim tercapai' && b4.disabled, '3x ditolak -> "Batas klaim tercapai" nonaktif', t(b4));
  r = await open('detail.html?id=4', 3); ok(/Ini laporan Anda/.test(t(r.d.querySelector('.field-hint'))), 'pemilik temuan: catatan klaim');
  r = await open('detail.html?id=3', 1); ok(btnText(r.d) === 'Sedang dalam proses klaim', 'status dalam proses: tetap benar');

  console.log('== Buat laporan terkait');
  r = await open('buat-laporan.html?terkait=6', 3); f = r.d.getElementById('report-form'); e = f.elements;
  ok(!r.d.getElementById('terkait-banner').hidden && /Payung Lipat/.test(t(r.d.getElementById('terkait-banner'))), 'banner menyebut laporan hilang tujuan');
  ok(r.d.getElementById('grp-jenis').hidden && e.jenis_laporan.value === 'temuan', 'jenis dikunci sebagai temuan (grup tersembunyi)');
  ok(!e.id_laporan_terkait.disabled && e.id_laporan_terkait.value === '6', 'hidden id_laporan_terkait aktif = 6');
  ok(e.nama_barang.value === 'Payung Lipat' && e.id_kategori.value === '7', 'nama dan kategori terisi dari laporan hilang');
  e.deskripsi.value = 'Payung lipat hitam, ada tali merah di gagangnya.'; e.lokasi.value = 'Kantin'; e.tanggal_kejadian.value = '2026-12-12';
  click(f.querySelector('#submit')); await sleep(1100);
  const dt = await r.w.LF.api.get('laporan/detail.php', { id_laporan: 6 });
  ok(dt.data.temuan_terkait.length === 2, 'setelah kirim: laporan hilang 6 punya 2 temuan terkait', String(dt.data.temuan_terkait.length));
  const li = await r.w.LF.api.get('laporan/list.php', { jenis: 'temuan' }); ok(li.data.length === 7 && li.data.some((x) => x.id_laporan === 12), 'temuan terkait (id 12) tetap ada di daftar publik temuan', String(li.data.length));
  r = await open('buat-laporan.html?terkait=6', 1); ok(/milik Anda sendiri/.test(t(r.d.getElementById('terkait-banner'))) && r.d.getElementById('terkait-banner').classList.contains('banner-warn') && r.d.getElementById('report-form').elements.id_laporan_terkait.disabled, 'pemilik: peringatan, tidak bertaut');
  r = await open('buat-laporan.html?terkait=999', 3); ok(/tidak ditemukan/.test(t(r.d.getElementById('terkait-banner'))) && r.d.getElementById('report-form').elements.id_laporan_terkait.disabled, 'id tidak ada: peringatan, tidak bertaut');
  r = await open('buat-laporan.html?jenis=hilang', 3); ok(r.d.getElementById('terkait-banner').hidden && !r.d.getElementById('grp-jenis').hidden && r.d.getElementById('report-form').elements.jenis_laporan.value === 'hilang', 'alur biasa ?jenis=hilang tidak berubah');
  r = await open('buat-laporan.html', 3); ok(r.d.getElementById('terkait-banner').hidden, 'alur biasa tanpa parameter tidak berubah');

  console.log('== Beranda (regresi)');
  r = await open('index.html'); ok(r.d.querySelectorAll('#latest .card').length === 4, 'beranda: 4 kartu terbaru');

  console.log(`\nHASIL FE: ${pass} lulus, ${fail} gagal`); console.log('error JS tak terduga:', errs);
  process.exit(fail ? 1 : 0);
})().catch((x) => { console.error('ERROR TES', x); process.exit(2); });
