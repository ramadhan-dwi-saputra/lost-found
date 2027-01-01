(async function () {
  const user = await LF.initPage();
  if (!user) return LF.goLogin();
  const form = LF.$('#report-form'), prev = LF.$('#preview');
  await LF.fillKategori(form.elements.id_kategori, false);

  const qs = new URLSearchParams(location.search);
  // Mode ubah: ?edit=ID. Jenis laporan dan tautan temuan tidak bisa diganti.
  const editId = /^\d+$/.test(qs.get('edit') || '') ? qs.get('edit') : null;
  let editJenis = null, fotoSaatIni = null;
  const jenisNow = () => editJenis || form.elements.jenis_laporan.value;
  async function startEdit() {
    const host = LF.$('.form-narrow');
    let d;
    try { d = (await LF.api.get('laporan/detail.php', { id_laporan: editId })).data; }
    catch (e) {
      if (e.code === 'UNAUTHENTICATED') { LF.goLogin(); return false; }
      LF.renderState(host, e.code === 'NOT_FOUND' ? 'Laporan tidak ditemukan' : 'Laporan gagal dimuat', e.message);
      return false;
    }
    if (!d.is_pemilik || !d.bisa_diubah) {
      host.replaceChildren(LF.el('div', { class: 'state', role: 'status' },
        LF.el('strong', { text: 'Laporan ini tidak dapat diubah' }),
        d.is_pemilik ? 'Laporan yang sedang diproses klaim, diarsipkan, disembunyikan, atau sedang diperiksa admin tidak dapat diubah.' : 'Hanya pemilik laporan yang dapat mengubahnya.',
        LF.el('div', {}, LF.el('br'), LF.el('a', { class: 'btn', href: 'laporan-saya.html', text: 'Kembali ke Laporan Saya' }))));
      return false;
    }
    editJenis = d.jenis_laporan;
    document.title = 'Ubah Laporan — Lost & Found';
    LF.$('#page-title').textContent = 'Ubah Laporan';
    LF.$('#page-lead').textContent = 'Perbarui data laporan Anda. Perubahan langsung tampil.';
    LF.$('#submit').textContent = 'Simpan Perubahan';
    LF.$('#grp-jenis').hidden = true;
    form.querySelector('input[name="jenis_laporan"][value="' + d.jenis_laporan + '"]').checked = true;
    form.elements.id_laporan.disabled = false; form.elements.id_laporan.value = d.id_laporan;
    form.elements.nama_barang.value = d.nama_barang;
    form.elements.id_kategori.value = d.id_kategori;
    form.elements.deskripsi.value = d.deskripsi;
    form.elements.lokasi.value = d.lokasi;
    form.elements.tanggal_kejadian.value = String(d.tanggal_kejadian).slice(0, 10);
    fotoSaatIni = LF.fotoSrc(d);
    if (fotoSaatIni) { prev.src = fotoSaatIni; prev.hidden = false; LF.$('#hint-foto').hidden = false; }
    return true;
  }
  const jenis = qs.get('jenis');
  // Mode "Saya menemukan barang ini": laporan temuan ditautkan ke laporan hilang orang lain.
  const terkaitId = /^\d+$/.test(qs.get('terkait') || '') ? qs.get('terkait') : null;
  if (editId) {
    if (!(await startEdit())) return;
  } else if (terkaitId) {
    const banner = LF.$('#terkait-banner');
    try {
      const { data: d } = await LF.api.get('laporan/detail.php', { id_laporan: terkaitId });
      if (d.jenis_laporan === 'hilang' && d.bisa_menemukan) {
        form.querySelector('input[name="jenis_laporan"][value="temuan"]').checked = true;
        LF.$('#grp-jenis').hidden = true;                       // jenis dikunci: temuan
        form.elements.id_laporan_terkait.disabled = false;
        form.elements.id_laporan_terkait.value = d.id_laporan;
        form.elements.nama_barang.value = d.nama_barang;        // contekan: bisa diubah
        form.elements.id_kategori.value = d.id_kategori;
        banner.replaceChildren(LF.el('strong', { text: 'Anda melaporkan temuan untuk laporan hilang:' }),
          LF.el('a', { href: 'detail.html?id=' + encodeURIComponent(d.id_laporan), text: d.nama_barang }));
        banner.hidden = false;
      } else {
        banner.className = 'banner banner-warn';
        banner.textContent = 'Laporan hilang yang dituju sudah tidak aktif atau milik Anda sendiri. Laporan Anda akan dibuat sebagai temuan biasa.';
        banner.hidden = false;
        form.querySelector('input[name="jenis_laporan"][value="temuan"]').checked = true;
      }
    } catch (e) {
      banner.className = 'banner banner-warn';
      banner.textContent = 'Laporan hilang yang dituju tidak ditemukan. Laporan Anda akan dibuat sebagai temuan biasa.';
      banner.hidden = false;
      form.querySelector('input[name="jenis_laporan"][value="temuan"]').checked = true;
    }
  } else if (['hilang', 'temuan'].includes(jenis)) {
    form.querySelector('input[name="jenis_laporan"][value="' + jenis + '"]').checked = true;
  }
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  form.elements.tanggal_kejadian.max = today;

  const syncLabels = () => {
    const temuan = jenisNow() === 'temuan';
    LF.$('#lbl-tanggal').textContent = temuan ? 'Tanggal ditemukan' : 'Tanggal hilang';
    LF.$('#hint-deskripsi').hidden = !temuan;
  };
  form.querySelectorAll('input[name="jenis_laporan"]').forEach((r) => r.addEventListener('change', syncLabels));
  syncLabels();

  let objUrl = null;
  form.elements.foto.addEventListener('change', (e) => {
    if (objUrl) URL.revokeObjectURL(objUrl);
    const f = e.target.files[0];
    prev.hidden = !f;
    if (f && window.APP_CONFIG.ALLOWED_IMAGE.includes(f.type)) { objUrl = URL.createObjectURL(f); prev.src = objUrl; }
    else if (fotoSaatIni) { prev.src = fotoSaatIni; prev.hidden = false; }   // mode ubah: kembali ke foto lama
    else prev.hidden = true;
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const errors = LF.validate(form, {
      jenis_laporan: { label: 'Jenis laporan', required: true },
      nama_barang: { label: 'Nama barang', required: true, min: 3, max: 100 },
      id_kategori: { label: 'Kategori', required: true },
      deskripsi: { label: 'Deskripsi', required: true, min: 10, max: 1000 },
      lokasi: { label: 'Lokasi', required: true, min: 3, max: 100 },
      tanggal_kejadian: { label: 'Tanggal', required: true, custom: (v) => (v > today ? 'Tanggal tidak boleh di masa depan.' : null) },
      foto: { label: 'Foto', file: { required: false } },
    });
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const btn = LF.$('#submit'); LF.setBusy(btn, true, 'Mengirim…');
    try {
      const { data } = await LF.api.post(editId ? 'laporan/update.php' : 'laporan/create.php', LF.formData(form));
      location.href = 'detail.html?id=' + encodeURIComponent(data.id_laporan);
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
})();
