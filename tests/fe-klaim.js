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

(async () => {
  console.log('== Klaim Saya (Adhan)');
  let r = await open('klaim-saya.html', 1);
  let rows = items(r.d);
  ok(JSON.stringify(names(r.d)) === JSON.stringify(['Tumbler Stanley', 'Kartu Mahasiswa', 'Kartu Mahasiswa', 'Kartu Mahasiswa', 'Jaket Denim']), 'daftar: dibuat_pada terbaru dahulu', JSON.stringify(names(r.d)));
  ok(rows.every((x) => x.classList.contains('no-thumb')), 'klaim saya tanpa thumbnail bukti');
  ok(badgeOf(rows[0]) === 'Diterima' && badgeOf(rows[1]) === 'Ditolak', 'badge status klaim');
  const wa = rows[0].querySelector('.hint-box a');
  ok(!!wa && wa.getAttribute('href') === 'https://wa.me/6281200000003' && t(wa) === '081200000003' && wa.getAttribute('rel') === 'noopener' && wa.getAttribute('target') === '_blank', 'diterima: kontak penemu tampil sebagai tautan wa.me', wa && wa.outerHTML);
  ok(/Ciri yang disebutkan tidak cocok/.test(t(rows[1].querySelector('.claim-reason'))) && !rows[1].querySelector('.hint-box'), 'ditolak: alasan terlihat, tanpa kontak');
  ok(t(r.d.querySelector('h1')) === 'Klaim Saya' && r.d.querySelectorAll('#account-tabs a').length === 4 && r.d.querySelector('#account-tabs a[aria-current="page"]').getAttribute('href') === 'klaim-saya.html', 'tab akun: Klaim Saya aktif');
  ok(rows[0].querySelector('a.btn').getAttribute('href') === 'detail.html?id=3', 'tautan Lihat laporan');
  ok(r.w.LF.buktiSrc('klaim/bukti.php?id_klaim=2') === '../api/klaim/bukti.php?id_klaim=2' && r.w.LF.buktiSrc('data:image/png;base64,AA').startsWith('data:'), 'buktiSrc: prefix API_BASE, data URI apa adanya');
  r = await open('klaim-saya.html', 3); ok(names(r.d).join() === 'Kartu Parkir' && /diarsipkan/.test(t(r.d.querySelector('.hint-box'))) && !r.d.querySelector('.hint-box a'), 'Rani: klaim pada laporan diarsipkan, kontak tidak tampil');
  r = await open('klaim-saya.html', 2);
  ok(items(r.d).length === 0, 'admin: tidak ada item klaim');

  console.log('== Klaim Masuk (Adhan: pada laporan diarsipkan)');
  r = await open('klaim-masuk.html', 1);
  rows = items(r.d);
  ok(rows.length === 1 && t(rows[0].querySelector('h3')) === 'Kartu Parkir' && badgeOf(rows[0]) === 'Diterima', 'satu klaim riwayat pada laporan diarsipkan');
  ok(!!rows[0].querySelector('.hint-box.hint-muted') && /Serah terima selesai/.test(t(rows[0].querySelector('.hint-box'))) && !rows[0].querySelector('.hint-box a'), 'diarsipkan: tanpa kontak, ada penjelasan');
  ok(!btnOf(rows[0], 'Terima') && !btnOf(rows[0], 'Tolak') && !btnOf(rows[0], 'Ke Laporan Saya') && !!btnOf(rows[0], 'Lihat laporan'), 'tanpa tombol keputusan; tanpa tautan ke Laporan Saya saat sudah diarsipkan');
  const img = rows[0].querySelector('.my-thumb img');
  ok(!!img && img.getAttribute('src').startsWith('data:') && /Rani/.test(img.getAttribute('alt')), 'thumbnail bukti memakai buktiSrc');
  img.dispatchEvent(new r.w.Event('error')); await sleep(30);
  ok(/Bukti tidak dapat dimuat/.test(t(rows[0].querySelector('.my-thumb'))), 'bukti gagal dimuat: teks pengganti');

  console.log('== Klaim Masuk (Rani: riwayat)');
  r = await open('klaim-masuk.html', 3);
  rows = items(r.d);
  ok(JSON.stringify(names(r.d)) === JSON.stringify(['Tumbler Stanley', 'Kartu Mahasiswa', 'Kartu Mahasiswa', 'Kartu Mahasiswa', 'Jaket Denim']), 'urutan riwayat', JSON.stringify(names(r.d)));
  const wa2 = rows[0].querySelector('.hint-box a');
  ok(!!wa2 && wa2.getAttribute('href') === 'https://wa.me/6281200000001' && /Kontak WhatsApp pengklaim/.test(t(rows[0].querySelector('.hint-box'))), 'diterima: kontak pengklaim tampil');
  ok(!!btnOf(rows[0], 'Ke Laporan Saya') && btnOf(rows[0], 'Ke Laporan Saya').getAttribute('href') === 'laporan-saya.html', 'diterima: tautan ke Laporan Saya (untuk tandai dikembalikan)');
  ok(t(rows[1].querySelector('.claim-reason')).startsWith('Alasan penolakan:') && !rows[1].querySelector('.hint-box'), 'ditolak: alasan, tanpa kontak');
  ok(t(r.d.querySelector('h1')) === 'Klaim Masuk' && r.d.querySelector('#account-tabs a[aria-current="page"]').getAttribute('href') === 'klaim-masuk.html', 'tab akun: Klaim Masuk aktif');
  r = await open('klaim-masuk.html', 2); ok(items(r.d).length === 0, 'admin: tidak ada item klaim');

  console.log('== Filter ?laporan=ID');
  r = await open('klaim-masuk.html?laporan=4', 3);
  ok(names(r.d).join() === 'Kartu Mahasiswa,Kartu Mahasiswa,Kartu Mahasiswa' && !!r.d.querySelector('.filter-bar') && /Kartu Mahasiswa/.test(t(r.d.querySelector('.filter-bar'))), 'hanya klaim pada laporan itu + bar filter');
  click(btnOf(r.d, 'Tampilkan semua')); await sleep(50);
  ok(items(r.d).length === 5 && !r.d.querySelector('.filter-bar'), 'Tampilkan semua: seluruh klaim, bar hilang');
  for (const bad of ['abc', '0', '-1', '999', '4;DROP', '4abc', '99999999999999']) {
    r = await open('klaim-masuk.html?laporan=' + encodeURIComponent(bad), 3);
    ok(items(r.d).length === 5 && !r.d.querySelector('.filter-bar'), 'filter tidak valid/tanpa klaim diabaikan: ' + bad, String(items(r.d).length));
  }

  console.log('== Keputusan: tolak (Rani)');
  r = await open('klaim-masuk.html', 3);
  const XSS = '<img src=x onerror="window.__xss=1"> goresan di sudut';
  let res = await klaimBaru(r, 1, 1, XSS); ok(res.success, 'siapkan klaim menunggu (Adhan -> laporan 1)');
  await refresh(r);
  let it = items(r.d).find((x) => t(x.querySelector('h3')) === 'Dompet Kulit Cokelat');
  ok(!!it && badgeOf(it) === 'Menunggu' && items(r.d)[0] === it, 'klaim menunggu didahulukan di atas');
  ok(!!btnOf(it, 'Terima') && !!btnOf(it, 'Tolak') && !it.querySelector('.hint-box'), 'menunggu: tombol Terima/Tolak, tanpa kontak');
  const ct = it.querySelector('.claim-text');
  ok(t(ct) === XSS && !ct.querySelector('img') && !r.w.__xss, 'deskripsi klaim dirender sebagai teks (aman dari XSS)');
  click(btnOf(it, 'Tolak')); await sleep(50);
  const dlg = r.d.querySelector('dialog#reject-dialog'); const form = r.d.getElementById('reject-form');
  ok(dlg.hasAttribute('open') && form.elements.id_klaim.value === String(7), 'dialog tolak terbuka untuk klaim yang dipilih', form.elements.id_klaim.value);
  form.dispatchEvent(new r.w.Event('submit', { cancelable: true })); await sleep(80);
  ok(/wajib diisi/.test(t(form.querySelector('.field-error'))) && dlg.hasAttribute('open'), 'alasan kosong: pesan error, dialog tetap terbuka');
  form.elements.alasan_penolakan.value = 'terlalu'; form.dispatchEvent(new r.w.Event('submit', { cancelable: true })); await sleep(80);
  ok(/minimal 10/.test(t(form.querySelector('.field-error'))), 'alasan pendek: minimal 10 karakter');
  form.elements.alasan_penolakan.value = 'x'.repeat(301); form.dispatchEvent(new r.w.Event('submit', { cancelable: true })); await sleep(80);
  ok(/maksimal 300|maks/i.test(t(form.querySelector('.field-error'))) || form.elements.alasan_penolakan.maxLength === 300, 'alasan panjang ditolak/dibatasi 300');
  ok(items(r.d).find((x) => t(x.querySelector('h3')) === 'Dompet Kulit Cokelat') && badgeOf(items(r.d)[0]) === 'Menunggu', 'validasi gagal: klaim tetap menunggu');
  form.elements.alasan_penolakan.value = 'Barang tidak sesuai dengan ciri yang Anda sebutkan.'; form.dispatchEvent(new r.w.Event('submit', { cancelable: true })); await sleep(900);
  ok(!dlg.hasAttribute('open'), 'dialog tertutup setelah berhasil');
  it = items(r.d).find((x) => t(x.querySelector('h3')) === 'Dompet Kulit Cokelat');
  ok(badgeOf(it) === 'Ditolak' && /Barang tidak sesuai/.test(t(it.querySelector('.claim-reason'))) && !btnOf(it, 'Terima'), 'setelah ditolak: badge, alasan, tanpa tombol keputusan');
  as(r, 3); const sy = (await r.w.LF.api.get('laporan/saya.php')).data.find((x) => x.id_laporan === 1);
  ok(sy.status === 'tersedia' && sy.jumlah_klaim_menunggu === 0 && sy.bisa_diubah, 'laporan kembali tersedia');

  console.log('== Keputusan: terima (Rani)');
  res = await klaimBaru(r, 1, 1); ok(res.success, 'klaim kedua dari Adhan');
  await refresh(r);
  it = items(r.d)[0]; ok(badgeOf(it) === 'Menunggu', 'klaim baru di urutan teratas');
  click(btnOf(it, 'Terima')); await sleep(80);
  let konfirm = r.d.querySelector('dialog[open]');
  ok(!!konfirm && /tidak dapat dibatalkan/.test(t(konfirm)) && /Laporan Saya/.test(t(konfirm)), 'konfirmasi terima memuat peringatan tidak dapat dibatalkan');
  click(btnOf(konfirm, 'Batal')); await sleep(80);
  ok(badgeOf(items(r.d)[0]) === 'Menunggu', 'batal: klaim tetap menunggu');
  click(btnOf(items(r.d)[0], 'Terima')); await sleep(80);
  click(btnOf(r.d.querySelector('dialog[open]'), 'Ya, terima')); await sleep(1100);
  it = items(r.d).find((x) => t(x.querySelector('h3')) === 'Dompet Kulit Cokelat' && badgeOf(x) === 'Diterima');
  ok(!!it && !!it.querySelector('.hint-box a[href="https://wa.me/6281200000001"]') && !btnOf(it, 'Terima') && !btnOf(it, 'Tolak'), 'setelah diterima: kontak pengklaim tampil, tombol hilang');
  as(r, 3); const sy2 = (await r.w.LF.api.get('laporan/saya.php')).data.find((x) => x.id_laporan === 1);
  ok(sy2.status === 'dalam_proses_klaim' && sy2.status_aksi === 'dikembalikan', 'laporan dalam proses klaim, siap ditandai dikembalikan');
  as(r, 1); const sayaA = (await r.w.LF.api.get('klaim/saya.php')).data.filter((k) => k.id_laporan === 1).map((k) => k.status_klaim);
  ok(sayaA.join() === 'diterima,ditolak', 'Klaim Saya (Adhan): diterima di atas, ditolak di bawah', sayaA.join());

  console.log('== Mock: aturan putuskan (kontrak 6.7)');
  as(r, 3);
  const gagal = async (fn) => { try { await fn(); return null; } catch (e) { return e; } };
  const post = (uid, body) => { as(r, uid); return gagal(() => r.w.LF.api.post('klaim/putuskan.php', body)); };
  let e = await post(3, { id_klaim: '8', keputusan: 'ditolak', alasan_penolakan: 'alasan yang cukup panjang' }); ok(e && e.status === 409 && e.code === 'LAPORAN_NOT_AVAILABLE', 'putuskan ulang -> 409');
  e = await post(3, { id_klaim: '8', keputusan: 'mungkin' }); ok(e && e.status === 422 && e.errors.keputusan, 'keputusan tak dikenal -> 422');
  e = await post(3, { id_klaim: '8', keputusan: 'ditolak', alasan_penolakan: 'pendek' }); ok(e && e.status === 422 && e.errors.alasan_penolakan, 'alasan pendek -> 422');
  e = await post(3, { id_klaim: '999', keputusan: 'diterima' }); ok(e && e.status === 404, 'klaim tidak ada -> 404');
  e = await post(1, { id_klaim: '8', keputusan: 'diterima' }); ok(e && e.status === 403, 'pengklaim tidak boleh memutuskan -> 403');
  e = await post(2, { id_klaim: '8', keputusan: 'diterima' }); ok(e && e.status === 403, 'admin -> 403');

  console.log('== Render: setiap kontak_status dan klaim pada laporan tersembunyi (respons disimulasikan)');
  r = await open('klaim-masuk.html', 3);
  const base = { id_klaim: 90, id_laporan: 3, nama_barang: 'Barang Simulasi', nama_pengklaim: 'Pengklaim', deskripsi_klaim: 'deskripsi', bukti_url: 'klaim/bukti.php?id_klaim=90', alasan_penolakan: null, dibuat_pada: '2026-12-01 10:00:00', diputuskan_pada: null, bisa_diputuskan: false, kontak_status: 'tidak_berlaku', no_wa_pengklaim: null };
  const kirim = async (arr) => { r.w.LF.api.get = async () => ({ success: true, data: arr }); await refresh(r); };
  await kirim([{ ...base, status_klaim: 'menunggu' }]);
  it = items(r.d)[0];
  ok(!btnOf(it, 'Terima') && !btnOf(it, 'Tolak') && /disembunyikan admin/.test(t(it.querySelector('.lock-note'))), 'menunggu tetapi bisa_diputuskan=false: penjelasan, tanpa tombol');
  await kirim([{ ...base, status_klaim: 'diterima', kontak_status: 'belum_diisi' }]);
  ok(/belum mengisi nomor WhatsApp/.test(t(items(r.d)[0].querySelector('.hint-box'))) && !items(r.d)[0].querySelector('.hint-box a'), 'belum_diisi: pesan yang tepat');
  await kirim([{ ...base, status_klaim: 'diterima', kontak_status: 'disembunyikan' }]);
  ok(/disembunyikan admin/.test(t(items(r.d)[0].querySelector('.hint-box'))) && !items(r.d)[0].querySelector('.hint-box a'), 'disembunyikan: pesan yang tepat');
  await kirim([{ ...base, status_klaim: 'menunggu', kontak_status: 'tidak_berlaku' }]);
  ok(!items(r.d)[0].querySelector('.hint-box'), 'tidak_berlaku: tidak ada kotak kontak (menunggu tidak salah dibaca belum_diisi)');
  await kirim([]);
  ok(/Belum ada klaim masuk/.test(t(r.d.querySelector('#klaim-list'))), 'daftar kosong: pesan kosong');
  r.w.LF.api.get = async () => { throw new r.w.LF.ApiError(500, { message: 'Gagal.' }); }; await refresh(r);
  ok(/Klaim gagal dimuat/.test(t(r.d.querySelector('#klaim-list'))) && !!btnOf(r.d, 'Coba lagi'), 'error: pesan + Coba lagi');

  console.log('== Laporan Saya: lencana klaim menunggu menjadi tautan');
  r = await open('laporan-saya.html', 3);
  await klaimBaru(r, 1, 7); await refresh(r);
  it = [...r.d.querySelectorAll('.my-item')].find((x) => t(x.querySelector('h3')) === 'Earphone Pink');
  const lencana = it && it.querySelector('a.badge.badge-warn');
  ok(!!lencana && lencana.getAttribute('href') === 'klaim-masuk.html?laporan=7' && t(lencana) === '1 klaim menunggu', 'lencana = tautan ke Klaim Masuk terfilter', lencana && lencana.outerHTML);
  ok(/Klaim Masuk/.test(t(it.querySelector('.lock-note'))), 'catatan kunci mengarahkan ke Klaim Masuk');

  console.log('\nHASIL KLAIM (FE): ' + pass + ' lulus, ' + fail + ' gagal');
  console.log('error JS tak terduga:', JSON.stringify(errs));
  process.exit(fail || errs.length ? 1 : 0);
})().catch((e) => { console.error('ERROR TES:', e); process.exit(2); });
