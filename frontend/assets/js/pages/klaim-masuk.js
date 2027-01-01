(async function () {
  const user = await LF.initPage();
  if (!user) return LF.goLogin();
  if (user.role === 'admin') return location.replace(LF.homeFor(user)); // admin tidak punya laporan/klaim
  LF.accountTabs(user, 'klaim-masuk');
  const host = LF.$('#klaim-list'), dlg = LF.$('#reject-dialog'), form = LF.$('#reject-form');
  let semua = [];
  // ?laporan=ID menyaring di sisi FE; id yang tidak valid atau tidak punya klaim diabaikan.
  let filterId = (() => { const v = new URLSearchParams(location.search).get('laporan'); return /^[1-9]\d{0,9}$/.test(v || '') ? Number(v) : null; })();

  function ubahUrlFilter() {
    try { history.replaceState(null, '', filterId ? 'klaim-masuk.html?laporan=' + filterId : 'klaim-masuk.html'); } catch (e) { /* mis. file:// */ }
  }
  async function putuskan(payload) {
    try { await LF.api.post('klaim/putuskan.php', payload); return true; }
    catch (err) {
      if (err.code === 'UNAUTHENTICATED') { LF.goLogin(); return false; }
      LF.toast(err.message, 'error'); load(); // keadaan bisa sudah berubah (409), muat ulang
      return false;
    }
  }
  function bukti(k) {
    const src = LF.buktiSrc(k.bukti_url);
    const img = LF.el('img', { src, alt: 'Bukti klaim dari ' + k.nama_pengklaim, loading: 'lazy' });
    const box = LF.el('a', { href: src, target: '_blank', rel: 'noopener', 'aria-label': 'Buka foto bukti klaim' }, img);
    img.addEventListener('error', () => box.replaceChildren(LF.el('span', { class: 'bukti-fallback', text: 'Bukti tidak dapat dimuat' })));
    return LF.el('div', { class: 'my-thumb' }, box);
  }
  function card(k) {
    const actions = [LF.el('a', { class: 'btn', href: 'detail.html?id=' + encodeURIComponent(k.id_laporan), text: 'Lihat laporan' })];
    let note = null;
    if (k.status_klaim === 'menunggu' && k.bisa_diputuskan) {
      if (k.bisa_diterima) actions.push(LF.el('button', { class: 'btn btn-primary', type: 'button', text: 'Terima', async onclick(e) {
        const tombol = e.currentTarget;
        const ya = await LF.confirmBox({ title: 'Terima klaim dari ' + k.nama_pengklaim + '?', ok: 'Ya, terima',
          text: 'Setelah diterima, nomor WhatsApp Anda dan pengklaim saling terlihat. Keputusan ini tidak dapat dibatalkan; setelah barang diserahkan, tandai laporan sebagai dikembalikan di Laporan Saya.' });
        if (!ya) return;
        LF.setBusy(tombol, true, 'Memproses…');
        const berhasil = await putuskan({ id_klaim: k.id_klaim, keputusan: 'diterima' });
        if (berhasil) { LF.toast('Klaim diterima.', 'ok'); load(); } else if (tombol.isConnected) LF.setBusy(tombol, false);
      } }));
      else note = LF.el('p', { class: 'lock-note', text: 'Akun pengklaim sedang ditangguhkan, sehingga klaim ini hanya bisa ditolak.' });
      actions.push(LF.el('button', { class: 'btn btn-danger', type: 'button', text: 'Tolak', onclick() {
        form.reset(); LF.clearErrors(form); form.elements.id_klaim.value = k.id_klaim;
        dlg.showModal(); form.elements.alasan_penolakan.focus();
      } }));
    } else if (k.status_klaim === 'menunggu') {
      note = LF.el('p', { class: 'lock-note', text: 'Laporan ini sedang disembunyikan admin, sehingga klaim belum dapat diterima atau ditolak.' });
    } else if (k.status_klaim === 'diterima' && k.kontak_status !== 'diarsipkan') {
      actions.push(LF.el('a', { class: 'btn', href: 'laporan-saya.html', text: 'Ke Laporan Saya' }));
    }
    return LF.el('article', { class: 'my-item' }, bukti(k),
      LF.el('div', { class: 'my-body' },
        LF.el('div', { class: 'badges' }, LF.klaimBadge(k.status_klaim)),
        LF.el('h3', { text: k.nama_barang }),
        LF.el('p', { class: 'card-meta', text: 'Diajukan oleh ' + k.nama_pengklaim + ' · ' + LF.formatTanggal(k.dibuat_pada) }),
        LF.el('p', { class: 'claim-text', text: k.deskripsi_klaim }),
        k.status_klaim === 'ditolak' && k.alasan_penolakan ? LF.el('p', { class: 'claim-reason', text: 'Alasan penolakan: ' + k.alasan_penolakan }) : null,
        note, LF.kontakNote(k, 'pengklaim'),
        LF.el('div', { class: 'my-actions' }, ...actions)));
  }
  function render() {
    if (!semua.length) {
      return LF.renderState(host, 'Belum ada klaim masuk', 'Klaim muncul di sini saat orang lain mengklaim barang temuan Anda.');
    }
    const terfilter = filterId ? semua.filter((k) => k.id_laporan === filterId) : semua;
    if (filterId && !terfilter.length) { filterId = null; ubahUrlFilter(); return render(); } // id tidak punya klaim: abaikan
    const bar = filterId ? LF.el('div', { class: 'filter-bar' },
      LF.el('span', { text: 'Menampilkan klaim pada “' + terfilter[0].nama_barang + '”.' }),
      LF.el('button', { class: 'btn', type: 'button', text: 'Tampilkan semua', onclick() { filterId = null; ubahUrlFilter(); render(); } })) : null;
    host.replaceChildren(...[bar, LF.el('div', { class: 'my-list' }, ...terfilter.map(card))].filter(Boolean));
  }
  async function load() {
    try { semua = (await LF.api.get('klaim/masuk.php')).data; render(); }
    catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      LF.renderState(host, 'Klaim gagal dimuat', err.message, load);
    }
  }

  LF.$('#reject-cancel').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const errors = LF.validate(form, { alasan_penolakan: { label: 'Alasan penolakan', required: true, min: 10, max: 300 } });
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const btn = LF.$('#reject-submit'); LF.setBusy(btn, true, 'Menyimpan…');
    try {
      await LF.api.post('klaim/putuskan.php', { id_klaim: form.elements.id_klaim.value, keputusan: 'ditolak', alasan_penolakan: form.elements.alasan_penolakan.value.trim() });
      dlg.close(); LF.toast('Klaim ditolak. Laporan dibuka kembali.', 'ok'); load();
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else { dlg.close(); LF.toast(err.message, 'error'); load(); }
    } finally { LF.setBusy(btn, false); }
  });

  LF.renderSkeleton(host, 3);
  load();
  // Klaim baru bisa masuk saat halaman terbuka: segarkan ketika tab kembali aktif (tidak saat dialog terbuka).
  window.addEventListener('focus', () => { if (!document.querySelector('dialog[open]')) load(); });
})();
