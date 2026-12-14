(async function () {
  await LF.initPage();
  const grid = LF.$('#latest');
  async function load() {
    LF.renderSkeleton(grid, 4);
    try {
      const { data } = await LF.api.get('laporan/list.php', { limit: 4 });
      if (!data.length) return LF.renderState(grid, 'Belum ada laporan', 'Jadilah yang pertama membuat laporan.');
      grid.replaceChildren(...data.map(LF.laporanCard));
    } catch (e) { LF.renderState(grid, 'Laporan gagal dimuat', e.message, load); }
  }
  load();
})();
