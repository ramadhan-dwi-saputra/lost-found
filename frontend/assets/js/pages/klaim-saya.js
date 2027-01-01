(async function () {
  const user = await LF.initPage();
  if (!user) return LF.goLogin();
  if (user.role === 'admin') return location.replace(LF.homeFor(user)); // admin tidak mengajukan klaim
  LF.accountTabs(user, 'klaim-saya');
  const host = LF.$('#klaim-list');
  const PESAN = {
    menunggu: 'Penemu sedang memeriksa klaim Anda.',
    diterima: 'Klaim Anda diterima.',
    ditolak: 'Klaim Anda ditolak. Anda dapat mengajukan klaim lagi selama kesempatan pada laporan itu masih ada dan laporannya masih tersedia.',
  };

  function row(k) {
    return LF.el('article', { class: 'my-item no-thumb' },
      LF.el('div', { class: 'my-body' },
        LF.el('div', { class: 'badges' }, LF.klaimBadge(k.status_klaim)),
        LF.el('h3', { text: k.nama_barang }),
        LF.el('p', { class: 'card-meta', text: 'Diajukan ' + LF.formatTanggal(k.dibuat_pada) + (k.diputuskan_pada ? ' · diputuskan ' + LF.formatTanggal(k.diputuskan_pada) : '') }),
        LF.el('p', { class: 'card-meta', text: PESAN[k.status_klaim] || '' }),
        k.status_klaim === 'ditolak' && k.alasan_penolakan ? LF.el('p', { class: 'claim-reason', text: 'Alasan penolakan: ' + k.alasan_penolakan }) : null,
        LF.kontakNote(k, 'penemu'),
        LF.el('div', { class: 'my-actions' }, LF.el('a', { class: 'btn', href: 'detail.html?id=' + encodeURIComponent(k.id_laporan), text: 'Lihat laporan' }))));
  }
  async function load() {
    try {
      const { data } = await LF.api.get('klaim/saya.php');
      if (!data.length) return host.replaceChildren(LF.el('div', { class: 'empty-box' }, LF.el('strong', { text: 'Belum ada klaim' }),
        LF.el('p', { text: 'Klaim yang Anda ajukan pada barang temuan akan tampil di sini.' }),
        LF.el('a', { class: 'btn btn-primary', href: 'laporan.html', text: 'Lihat Laporan' })));
      host.replaceChildren(LF.el('div', { class: 'my-list' }, ...data.map(row)));
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      LF.renderState(host, 'Klaim gagal dimuat', err.message, load);
    }
  }
  LF.renderSkeleton(host, 3);
  load();
})();
