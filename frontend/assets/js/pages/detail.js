(async function () {
  const user = await LF.initPage();
  const root = LF.$('#detail-root'), dlg = LF.$('#claim-dialog'), form = LF.$('#claim-form');
  const id = /^\d+$/.test(new URLSearchParams(location.search).get('id') || '') ? new URLSearchParams(location.search).get('id') : null;
  let current = null;

  function cta(d) {
    const note = (t) => LF.el('p', { class: 'field-hint', text: t });
    const btn = (label, attrs) => LF.el('button', Object.assign({ class: 'btn btn-primary btn-lg btn-block', type: 'button', text: label }, attrs));
    if (d.jenis_laporan === 'hilang') return note('Pemilik sedang mencari barang ini.'); // TODO: alur penemu barang hilang belum diputuskan (Keputusan #2)
    if (d.is_pemilik) return note('Ini laporan Anda. Anda akan menerima klaim di halaman Klaim Masuk.');
    if (d.bisa_klaim) return btn('Ajukan Klaim', { onclick: openClaim });
    if (d.sudah_mengajukan_klaim) return btn('Klaim Anda sedang diperiksa', { disabled: true });
    if (!user && d.status === 'tersedia') return btn('Masuk untuk Mengajukan Klaim', { onclick: LF.goLogin });
    if (d.status === 'dalam_proses_klaim') return btn('Sedang dalam proses klaim', { disabled: true });
    return btn('Laporan ini tidak dapat diklaim', { disabled: true });
  }
  function render(d) {
    current = d;
    const temuan = d.jenis_laporan === 'temuan';
    document.title = d.nama_barang + ' — Lost & Found';
    root.replaceChildren(
      LF.el('p', { class: 'crumb', text: (temuan ? 'Barang Temuan' : 'Barang Hilang') + ' / ' + d.nama_barang }),
      LF.el('div', { class: 'detail' },
        LF.el('div', { class: 'detail-media' }, LF.media(d)),
        LF.el('div', {},
          LF.el('div', { class: 'badges', style: 'justify-content:flex-start' }, LF.jenisBadge(d.jenis_laporan, true), LF.statusBadge(d.status, true)),
          LF.el('h1', { text: d.nama_barang }),
          LF.el('ul', { class: 'detail-meta' },
            LF.el('li', { text: 'Lokasi: ' + d.lokasi }),
            LF.el('li', { text: (temuan ? 'Tanggal ditemukan: ' : 'Tanggal hilang: ') + LF.formatTanggal(d.tanggal_kejadian) }),
            LF.el('li', { text: 'Kategori: ' + d.nama_kategori }),
            LF.el('li', { text: 'Dilaporkan oleh: ' + d.pelapor_nama })),
          LF.el('p', { class: 'detail-desc', text: d.deskripsi }),
          temuan ? LF.el('div', { class: 'note' }, LF.svg(LF.ICON_LOCK),
            LF.el('span', { text: 'Penemu menyimpan ciri khusus barang. Sebutkan ciri tersebut saat mengajukan klaim.' })) : null,
          cta(d))));
  }
  async function load() {
    if (!id) return LF.renderState(root, 'Laporan tidak ditemukan', 'Alamat halaman tidak valid.');
    LF.renderSkeleton(root, 1);
    try { render((await LF.api.get('laporan/detail.php', { id_laporan: id })).data); }
    catch (e) {
      if (e.code === 'NOT_FOUND') LF.renderState(root, 'Laporan tidak ditemukan', 'Laporan mungkin sudah diarsipkan atau dihapus.');
      else LF.renderState(root, 'Laporan gagal dimuat', e.message, load);
    }
  }

  function openClaim() { form.reset(); LF.clearErrors(form); form.elements.id_laporan.value = current.id_laporan; dlg.showModal(); form.elements.deskripsi_klaim.focus(); }
  LF.$('#claim-cancel').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const errors = LF.validate(form, {
      deskripsi_klaim: { label: 'Ciri khusus barang', required: true, min: 20, max: 1000 },
      bukti_klaim: { label: 'Bukti klaim', file: { required: true } },
    });
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const btn = LF.$('#claim-submit'); LF.setBusy(btn, true, 'Mengirim…');
    try {
      await LF.api.post('klaim/create.php', LF.formData(form));
      dlg.close(); LF.toast('Klaim terkirim. Tunggu pemeriksaan dari penemu.', 'ok'); load();
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else if (['LAPORAN_NOT_AVAILABLE', 'DUPLICATE_CLAIM'].includes(err.code)) { dlg.close(); LF.toast(err.message, 'error'); load(); }
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
  load();
})();
