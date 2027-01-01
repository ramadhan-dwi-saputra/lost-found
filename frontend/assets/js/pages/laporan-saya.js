(async function () {
  const user = await LF.initPage();
  if (!user) return LF.goLogin();
  LF.accountTabs(user, 'laporan-saya');
  const host = LF.$('#my-list');

  const AKSI = {
    dikembalikan: { label: 'Tandai Sudah Dikembalikan', ok: 'Ya, tandai dikembalikan', title: 'Tandai barang sudah dikembalikan?' },
    ditemukan: { label: 'Tandai Sudah Ditemukan', ok: 'Ya, tandai ditemukan', title: 'Tandai barang sudah ditemukan?' },
  };

  /* Alasan tombol tidak tersedia, dijelaskan ke pemilik. */
  function lockNote(r) {
    if (r.is_disembunyikan) return ['lock-note', 'Laporan ini disembunyikan oleh admin, sehingga tidak tampil publik dan tidak dapat diubah, dihapus, atau ditandai selesai.'];
    if (r.sedang_dilaporkan && !r.is_diarsipkan) return ['lock-note', 'Laporan ini sedang diperiksa admin, sehingga belum dapat diubah atau dihapus.'];
    if (r.is_diarsipkan) return ['lock-note lock-note-info', 'Laporan ini sudah selesai dan diarsipkan, jadi tidak dapat diubah atau dihapus.'];
    if (r.status === 'dalam_proses_klaim' && r.jumlah_klaim_menunggu > 0) return ['lock-note', 'Ada klaim yang menunggu keputusan Anda di Klaim Masuk. Laporan tidak dapat diubah atau dihapus selama proses klaim.'];
    if (r.status === 'dalam_proses_klaim') return ['lock-note lock-note-info', 'Klaim sudah diterima. Tandai sudah dikembalikan setelah barang diserahkan.'];
    return null;
  }

  async function jalankan(btn, kerjakan, pesanOk) {
    LF.setBusy(btn, true, 'Memproses…');
    try { await kerjakan(); LF.toast(pesanOk, 'ok'); }
    catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      LF.toast(err.message, 'error');
    } finally { LF.setBusy(btn, false); }
    load();
  }

  function row(r) {
    const badges = [LF.jenisBadge(r.jenis_laporan), LF.statusBadge(r.status)];
    if (r.is_diarsipkan) badges.push(LF.el('span', { class: 'badge badge-muted', text: 'Diarsipkan' }));
    if (r.is_disembunyikan) badges.push(LF.el('span', { class: 'badge badge-warn', text: 'Disembunyikan admin' }));
    if (r.jumlah_klaim_menunggu > 0) {
      badges.push(LF.el('a', { class: 'badge badge-warn', href: 'klaim-masuk.html?laporan=' + encodeURIComponent(r.id_laporan),
        title: 'Lihat klaim pada laporan ini', text: r.jumlah_klaim_menunggu + ' klaim menunggu' }));
    }
    if (r.jumlah_temuan_terkait > 0) {
      badges.push(LF.el('a', { class: 'badge', href: 'detail.html?id=' + encodeURIComponent(r.id_laporan),
        title: 'Lihat barang temuan yang menjawab laporan ini', text: r.jumlah_temuan_terkait + ' temuan terkait' }));
    }

    const actions = [LF.el('a', { class: 'btn', href: 'detail.html?id=' + encodeURIComponent(r.id_laporan), text: 'Lihat' })];
    if (r.bisa_diubah) actions.push(LF.el('a', { class: 'btn', href: 'buat-laporan.html?edit=' + encodeURIComponent(r.id_laporan), text: 'Ubah' }));
    if (r.status_aksi && AKSI[r.status_aksi]) {
      const a = AKSI[r.status_aksi];
      actions.push(LF.el('button', { class: 'btn btn-primary', type: 'button', text: a.label, async onclick(e) {
        const tombol = e.currentTarget; // currentTarget bernilai null setelah await
        const ya = await LF.confirmBox({ title: a.title, ok: a.ok,
          text: '“' + r.nama_barang + '” akan diarsipkan dan tidak tampil lagi di daftar publik. Langkah ini tidak dapat dibatalkan.' });
        if (ya) jalankan(tombol, () => LF.api.post('laporan/update_status.php', { id_laporan: r.id_laporan, status: r.status_aksi }), 'Laporan ditandai selesai dan diarsipkan.');
      } }));
    }
    if (r.bisa_dihapus) {
      actions.push(LF.el('button', { class: 'btn btn-danger', type: 'button', text: 'Hapus', async onclick(e) {
        const tombol = e.currentTarget; // currentTarget bernilai null setelah await
        const tambahan = r.jenis_laporan === 'hilang' && r.jumlah_temuan_terkait > 0
          ? ' Barang temuan yang menjawab laporan ini tetap ada, hanya tautannya yang dilepas.' : '';
        const ya = await LF.confirmBox({ danger: true, title: 'Hapus laporan ini?', ok: 'Ya, hapus',
          text: '“' + r.nama_barang + '” akan dihapus permanen beserta fotonya. Tindakan ini tidak dapat dibatalkan.' + tambahan });
        if (ya) jalankan(tombol, () => LF.api.post('laporan/delete.php', { id_laporan: r.id_laporan }), 'Laporan berhasil dihapus.');
      } }));
    }
    const note = lockNote(r);

    return LF.el('article', { class: 'my-item' },
      LF.el('div', { class: 'my-thumb' }, LF.media(r)),
      LF.el('div', { class: 'my-body' },
        LF.el('div', { class: 'badges' }, ...badges),
        LF.el('h3', { text: r.nama_barang }),
        LF.el('p', { class: 'card-meta', text: r.lokasi + ' · ' + LF.formatTanggal(r.tanggal_kejadian) }),
        note ? LF.el('p', { class: note[0], text: note[1] }) : null,
        LF.el('div', { class: 'my-actions' }, ...actions)));
  }

  const section = (title, rows) => rows.length
    ? LF.el('section', { class: 'my-section' }, LF.el('h2', { text: title + ' (' + rows.length + ')' }), LF.el('div', { class: 'my-list' }, ...rows.map(row)))
    : null;

  async function load() {
    try {
      const { data } = await LF.api.get('laporan/saya.php');
      if (!data.length) {
        return host.replaceChildren(LF.el('div', { class: 'empty-box' }, LF.el('strong', { text: 'Belum ada laporan' }),
          LF.el('p', { text: 'Laporan yang Anda buat akan tampil di sini.' }),
          LF.el('a', { class: 'btn btn-primary', href: 'buat-laporan.html', text: 'Buat Laporan' })));
      }
      host.replaceChildren(section('Laporan aktif', data.filter((r) => !r.is_diarsipkan)) || '',
        section('Arsip', data.filter((r) => r.is_diarsipkan)) || '');
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      LF.renderState(host, 'Laporan gagal dimuat', err.message, load);
    }
  }

  LF.renderSkeleton(host, 3);
  load();
  // Jumlah klaim menunggu bisa berubah saat halaman terbuka: segarkan ketika tab kembali aktif (tidak saat dialog terbuka).
  window.addEventListener('focus', () => { if (!document.querySelector('dialog[open]')) load(); });
})();
