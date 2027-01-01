(async function () {
  const user = await LF.initPage();
  const root = LF.$('#detail-root'), dlg = LF.$('#claim-dialog'), form = LF.$('#claim-form');
  const id = /^\d+$/.test(new URLSearchParams(location.search).get('id') || '') ? new URLSearchParams(location.search).get('id') : null;
  let current = null;

  function cta(d) {
    const note = (t) => LF.el('p', { class: 'field-hint', text: t });
    const btn = (label, attrs) => LF.el('button', Object.assign({ class: 'btn btn-primary btn-lg btn-block', type: 'button', text: label }, attrs));
    const ownerBox = (t) => LF.el('div', {}, note(t), LF.el('div', { class: 'owner-actions' },
      d.bisa_diubah ? LF.el('a', { class: 'btn', href: 'buat-laporan.html?edit=' + encodeURIComponent(d.id_laporan), text: 'Ubah Laporan' }) : null,
      LF.el('a', { class: 'btn', href: 'laporan-saya.html', text: 'Kelola di Laporan Saya' })));
    if (d.jenis_laporan === 'hilang') {
      if (d.is_pemilik) return ownerBox('Ini laporan Anda. Barang temuan yang menjawab laporan ini tampil di bagian bawah halaman.');
      if (d.bisa_menemukan) return btn('Saya menemukan barang ini', { onclick: () => { location.href = 'buat-laporan.html?jenis=temuan&terkait=' + encodeURIComponent(d.id_laporan); } });
      if (!user && d.status === 'aktif') return btn('Masuk untuk melaporkan temuan', { onclick: LF.goLogin });
      return note('Laporan ini sudah tidak aktif.');
    }
    if (d.is_pemilik) return ownerBox('Ini laporan Anda. Klaim dari orang lain akan masuk ke laporan ini.');
    if (d.bisa_klaim) {
      return LF.el('div', {}, btn('Ajukan Klaim', { onclick: openClaim }),
        d.sisa_kesempatan_klaim != null ? note('Sisa kesempatan klaim pada laporan ini: ' + d.sisa_kesempatan_klaim) : null);
    }
    if (d.sudah_mengajukan_klaim) return btn('Klaim Anda sedang diperiksa', { disabled: true });
    if (!user && d.status === 'tersedia') return btn('Masuk untuk Mengajukan Klaim', { onclick: LF.goLogin });
    if (user && d.sisa_kesempatan_klaim === 0) {
      return LF.el('div', {}, btn('Batas klaim tercapai', { disabled: true }),
        note('Klaim Anda pada laporan ini sudah ditolak sampai batas yang diizinkan.'));
    }
    if (d.status === 'dalam_proses_klaim') return btn('Sedang dalam proses klaim', { disabled: true });
    return btn('Laporan ini tidak dapat diklaim', { disabled: true });
  }
  function relatedSection(d) {
    const list = d.temuan_terkait || [];
    if (d.jenis_laporan !== 'hilang') return null;
    if (!list.length) {
      return d.is_pemilik ? LF.el('section', { class: 'related' }, LF.el('h2', { text: 'Barang temuan terkait' }),
        LF.el('p', { class: 'field-hint', text: 'Belum ada yang melaporkan temuan untuk barang ini.' })) : null;
    }
    return LF.el('section', { class: 'related' }, LF.el('h2', { text: 'Barang temuan terkait' }),
      LF.el('div', { class: 'grid' }, ...list.map((t) => LF.laporanCard(Object.assign({ jenis_laporan: 'temuan' }, t)))));
  }
  function reportBox(d) {
    if (d.sudah_melaporkan) return LF.el('p', { class: 'field-hint', text: 'Anda sudah melaporkan laporan ini. Menunggu pemeriksaan admin.' });
    if (!d.bisa_dilaporkan) return null;
    return LF.el('button', { class: 'btn btn-ghost', type: 'button', id: 'report-open', text: 'Laporkan penyalahgunaan', onclick() {
      reportForm.reset(); LF.clearErrors(reportForm); reportForm.elements.id_laporan_target.value = d.id_laporan;
      reportDlg.showModal(); reportForm.elements.alasan.focus();
    } });
  }
  const reportDlg = LF.$('#report-dialog'), reportForm = LF.$('#report-form');
  LF.$('#report-cancel').addEventListener('click', () => reportDlg.close());
  reportForm.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(reportForm);
    const errors = LF.validate(reportForm, { alasan: { label: 'Alasan', required: true, min: 10, max: 500 } });
    if (Object.keys(errors).length) return LF.showErrors(reportForm, errors);
    const btn = LF.$('#report-submit'); LF.setBusy(btn, true, 'Mengirim…');
    try {
      await LF.api.post('penyalahgunaan/create.php', LF.formData(reportForm));
      reportDlg.close(); LF.toast('Laporan terkirim ke admin.', 'ok'); load();
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(reportForm, err.errors, err.message);
      else { reportDlg.close(); LF.toast(err.message, 'error'); load(); }
    } finally { LF.setBusy(btn, false); }
  });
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
          d.laporan_terkait ? LF.el('p', { class: 'link-line' }, 'Menjawab laporan hilang: ',
            LF.el('a', { href: 'detail.html?id=' + encodeURIComponent(d.laporan_terkait.id_laporan), text: d.laporan_terkait.nama_barang })) : null,
          LF.el('p', { class: 'detail-desc', text: d.deskripsi }),
          temuan ? LF.el('div', { class: 'note' }, LF.svg(LF.ICON_LOCK),
            LF.el('span', { text: 'Penemu menyimpan ciri khusus barang. Sebutkan ciri tersebut saat mengajukan klaim.' })) : null,
          cta(d), reportBox(d))),
      relatedSection(d) || '');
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
      else if (['LAPORAN_NOT_AVAILABLE', 'DUPLICATE_CLAIM', 'CLAIM_LIMIT_REACHED'].includes(err.code)) { dlg.close(); LF.toast(err.message, 'error'); load(); }
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
  load();
})();
