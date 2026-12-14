(async function () {
  const user = await LF.initPage();
  if (!user) return LF.goLogin();
  const form = LF.$('#report-form'), prev = LF.$('#preview');
  await LF.fillKategori(form.elements.id_kategori, false);

  const jenis = new URLSearchParams(location.search).get('jenis');
  if (['hilang', 'temuan'].includes(jenis)) form.querySelector('input[name="jenis_laporan"][value="' + jenis + '"]').checked = true;
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  form.elements.tanggal_kejadian.max = today;

  const syncLabels = () => {
    const temuan = form.elements.jenis_laporan.value === 'temuan';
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
    if (f && window.APP_CONFIG.ALLOWED_IMAGE.includes(f.type)) { objUrl = URL.createObjectURL(f); prev.src = objUrl; } else prev.hidden = true;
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
      const { data } = await LF.api.post('laporan/create.php', LF.formData(form));
      location.href = 'detail.html?id=' + encodeURIComponent(data.id_laporan);
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
})();
