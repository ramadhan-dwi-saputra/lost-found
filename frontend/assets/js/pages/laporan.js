(async function () {
  const user = await LF.initPage();
  const form = LF.$('#filters'), grid = LF.$('#grid'), pager = LF.$('#pager');
  const chips = [...document.querySelectorAll('[data-jenis]')];
  const KEYS = ['q', 'id_kategori', 'lokasi', 'tanggal_dari', 'tanggal_sampai'];
  await LF.fillKategori(form.elements.id_kategori, true);

  const url = new URLSearchParams(location.search);
  KEYS.forEach((k) => { form.elements[k].value = url.get(k) || ''; });
  let jenis = ['hilang', 'temuan'].includes(url.get('jenis')) ? url.get('jenis') : '';
  let page = Math.max(1, parseInt(url.get('page'), 10) || 1);
  let seq = 0;

  function syncUrl() {
    const p = new URLSearchParams();
    if (jenis) p.set('jenis', jenis);
    KEYS.forEach((k) => { const v = form.elements[k].value.trim(); if (v) p.set(k, v); });
    if (page > 1) p.set('page', page);
    try { history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '')); } catch (e) { /* file:// bisa menolak; URL tidak disinkronkan */ }
    LF.renderHeader(user);
  }
  function renderPager(meta) {
    if (!meta || meta.total_pages <= 1) return pager.replaceChildren();
    const go = (n) => { page = n; load(); window.scrollTo({ top: 0 }); };
    pager.replaceChildren(
      LF.el('button', { class: 'btn', type: 'button', disabled: meta.page <= 1, onclick: () => go(meta.page - 1), text: 'Sebelumnya' }),
      LF.el('span', { text: 'Halaman ' + meta.page + ' dari ' + meta.total_pages }),
      LF.el('button', { class: 'btn', type: 'button', disabled: meta.page >= meta.total_pages, onclick: () => go(meta.page + 1), text: 'Berikutnya' }));
  }
  async function load() {
    const mine = ++seq;
    syncUrl();
    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.jenis === jenis)));
    LF.renderSkeleton(grid, 8); pager.replaceChildren();
    const dari = form.elements.tanggal_dari.value, sampai = form.elements.tanggal_sampai.value;
    form.elements.tanggal_sampai.min = dari || '';   // cegah memilih rentang terbalik
    form.elements.tanggal_dari.max = sampai || '';
    if (dari && sampai && dari > sampai) {
      return LF.renderState(grid, 'Rentang tanggal tidak valid', 'Tanggal akhir tidak boleh sebelum tanggal awal.');
    }
    const params = { jenis, page, limit: 12 };
    KEYS.forEach((k) => { params[k] = form.elements[k].value.trim(); });
    try {
      const { data, meta } = await LF.api.get('laporan/list.php', params);
      if (mine !== seq) return; // respons usang (filter sudah berubah)
      if (!data.length) return LF.renderState(grid, 'Tidak ada laporan yang cocok', 'Coba ubah kata kunci atau hapus sebagian filter.');
      grid.replaceChildren(...data.map(LF.laporanCard));
      renderPager(meta);
    } catch (e) {
      if (mine !== seq) return;
      if (e.code === 'VALIDATION_ERROR') LF.renderState(grid, 'Filter tidak valid', Object.values(e.errors || {})[0] || e.message);
      else LF.renderState(grid, 'Laporan gagal dimuat', e.message, load);
    }
  }
  const reload = () => { page = 1; load(); };
  const reloadLater = LF.debounce(reload, 400);

  chips.forEach((c) => c.addEventListener('click', () => { jenis = c.dataset.jenis; reload(); }));
  form.addEventListener('submit', (e) => { e.preventDefault(); reload(); });
  ['q', 'lokasi'].forEach((k) => form.elements[k].addEventListener('input', reloadLater));
  ['id_kategori', 'tanggal_dari', 'tanggal_sampai'].forEach((k) => form.elements[k].addEventListener('change', reload));
  LF.$('#btn-reset').addEventListener('click', () => { form.reset(); jenis = ''; reload(); });
  load();
})();
