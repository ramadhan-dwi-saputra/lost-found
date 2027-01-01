(async function () {
  const user = await LF.initPage();
  const root = LF.$('#admin-root');
  if (!user) return location.replace('login.html?as=admin&next=admin.html');
  if (user.role !== 'admin') return LF.renderState(root, 'Akses ditolak', 'Halaman ini hanya untuk admin.');

  const tabs = { abuse: LF.$('#tab-abuse'), arsip: LF.$('#tab-arsip') };
  const panels = { abuse: LF.$('#panel-abuse'), arsip: LF.$('#panel-arsip') };
  function show(name) {
    Object.keys(tabs).forEach((k) => { panels[k].hidden = k !== name; tabs[k].setAttribute('aria-current', k === name ? 'page' : 'false'); });
    (name === 'abuse' ? loadAbuse : loadArsip)();
  }
  Object.entries(tabs).forEach(([k, a]) => a.addEventListener('click', (e) => { e.preventDefault(); show(k); }));

  /* ---- Penyalahgunaan ---- */
  const abuseList = LF.$('#abuse-list'), abusePager = LF.$('#abuse-pager'), chips = [...document.querySelectorAll('[data-status]')];
  const dlg = LF.$('#handle-dialog'), form = LF.$('#handle-form');
  let status = 'menunggu', abusePage = 1;
  const STATUS_TXT = { menunggu: 'Menunggu', ditindaklanjuti: 'Ditindaklanjuti', ditutup: 'Ditutup' };

  function abuseRow(x) {
    return LF.el('article', { class: 'row' },
      LF.el('div', { class: 'row-main' },
        LF.el('div', { class: 'badges' }, LF.badge(STATUS_TXT[x.status] || x.status, x.status === 'menunggu' ? 'warn' : x.status === 'ditutup' ? 'muted' : ''),
          x.is_disembunyikan ? LF.badge('Konten disembunyikan', 'muted') : null, x.status_akun_target === 'ditangguhkan' ? LF.badge('Akun ditangguhkan', 'muted') : null),
        LF.el('h3', {}, x.nama_barang ? LF.el('a', { href: 'detail.html?id=' + x.id_laporan_target, text: x.nama_barang }) : '(laporan sudah dihapus)'),
        LF.el('p', { class: 'card-meta', text: 'Pemilik laporan: ' + x.nama_user_target + ' · Dilaporkan oleh ' + x.pelapor_nama + ' · ' + LF.formatTanggal(x.dibuat_pada) }),
        LF.el('p', { class: 'claim-text', text: x.alasan }),
        x.dipulihkan_pada ? LF.el('p', { class: 'card-meta', text: 'Dipulihkan ' + LF.formatTanggal(x.dipulihkan_pada) }) : null,
        x.catatan_admin ? LF.el('p', { class: 'card-meta', text: 'Catatan admin: ' + x.catatan_admin }) : null),
      x.bisa_dipulihkan ? LF.el('div', { class: 'row-actions' }, LF.el('button', { class: 'btn', type: 'button', text: 'Pulihkan', onclick: () => pulihkan(x) })) : null,
      x.status === 'menunggu' ? LF.el('div', { class: 'row-actions' }, LF.el('button', { class: 'btn btn-primary', type: 'button', text: 'Tangani', onclick() {
        form.reset(); LF.clearErrors(form); LF.$('#grp-dilanggar').hidden = true; form.elements.id_pelaporan.value = x.id_pelaporan; dlg.showModal();
      } })) : null);
  }
  async function pulihkan(x) {
    const akun = x.tindakan === 'akun';
    const ya = await LF.confirmBox({ title: akun ? 'Aktifkan kembali akun?' : 'Tampilkan kembali laporan?', ok: 'Ya, pulihkan',
      text: 'Semua pelaporan dengan target dan tindakan yang sama ikut ditandai dipulihkan.' });
    if (!ya) return;
    try { await LF.api.post('admin/penyalahgunaan_pulihkan.php', { id_pelaporan: x.id_pelaporan }); LF.toast('Moderasi dipulihkan.', 'ok'); }
    catch (err) { LF.toast(err.message, 'error'); }
    loadAbuse();
  }
  async function loadAbuse() {
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.status === status)));
    LF.renderSkeleton(abuseList, 3); abusePager.replaceChildren();
    try {
      const { data, meta } = await LF.api.get('admin/penyalahgunaan_list.php', { status, page: abusePage });
      if (!data.length) return LF.renderState(abuseList, 'Tidak ada laporan', 'Belum ada laporan penyalahgunaan dengan status ini.');
      abuseList.replaceChildren(...data.map(abuseRow));
      LF.renderPager(abusePager, meta, (n) => { abusePage = n; loadAbuse(); });
    } catch (e) { LF.renderState(abuseList, 'Data gagal dimuat', e.message, loadAbuse); }
  }
  chips.forEach((c) => c.addEventListener('click', () => { status = c.dataset.status; abusePage = 1; loadAbuse(); }));

  form.querySelectorAll('input[name="terbukti"]').forEach((r) => r.addEventListener('change', () => { LF.$('#grp-dilanggar').hidden = form.elements.terbukti.value !== 'ya'; }));
  LF.$('#handle-cancel').addEventListener('click', () => dlg.close());
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const ya = form.elements.terbukti.value === 'ya', errors = {};
    if (!form.elements.terbukti.value) errors.terbukti = 'Pilih hasil pemeriksaan.';
    if (ya && !form.elements.yang_dilanggar.value) errors.yang_dilanggar = 'Pilih yang dilanggar.';
    if (form.elements.catatan_admin.value.length > 300) errors.catatan_admin = 'Catatan maksimal 300 karakter.';
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const fd = LF.formData(form); if (!ya) fd.delete('yang_dilanggar');
    const btn = LF.$('#handle-submit'); LF.setBusy(btn, true, 'Menyimpan…');
    try {
      await LF.api.post('admin/penyalahgunaan_tangani.php', fd);
      dlg.close(); LF.toast('Penanganan disimpan.', 'ok'); loadAbuse();
    } catch (err) {
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else { dlg.close(); LF.toast(err.message, 'error'); loadAbuse(); }
    } finally { LF.setBusy(btn, false); }
  });

  /* ---- Arsip ---- */
  const arsipList = LF.$('#arsip-list'), arsipPager = LF.$('#arsip-pager'), arsipForm = LF.$('#arsip-search');
  let arsipPage = 1;
  async function loadArsip() {
    LF.renderSkeleton(arsipList, 3); arsipPager.replaceChildren();
    try {
      const { data, meta } = await LF.api.get('admin/arsip_list.php', { q: arsipForm.elements.q.value.trim(), page: arsipPage });
      if (!data.length) return LF.renderState(arsipList, 'Arsip kosong', 'Tidak ada laporan terarsip yang cocok.');
      arsipList.replaceChildren(...data.map((it) => LF.el('article', { class: 'row' }, LF.el('div', { class: 'row-main' },
        LF.el('div', { class: 'badges' }, LF.jenisBadge(it.jenis_laporan), LF.statusBadge(it.status)),
        LF.el('h3', {}, LF.el('a', { href: 'detail.html?id=' + it.id_laporan, text: it.nama_barang })),
        LF.el('p', { class: 'card-meta', text: it.lokasi + ' · dilaporkan oleh ' + it.pelapor_nama }),
        LF.el('p', { class: 'card-meta', text: 'Diarsipkan ' + LF.formatTanggal(it.tanggal_arsip) })))));
      LF.renderPager(arsipPager, meta, (n) => { arsipPage = n; loadArsip(); });
    } catch (e) { LF.renderState(arsipList, 'Arsip gagal dimuat', e.message, loadArsip); }
  }
  arsipForm.addEventListener('submit', (e) => { e.preventDefault(); arsipPage = 1; loadArsip(); });

  show('abuse');
})();
