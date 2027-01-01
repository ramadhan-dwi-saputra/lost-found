/* Helper UI bersama: builder DOM aman, navbar, kartu laporan, validasi, toast. */
(function () {
  const LF = (window.LF = window.LF || {});
  const cfg = window.APP_CONFIG;
  const $ = (sel, root = document) => root.querySelector(sel);

  /* Builder DOM — teks selalu lewat textContent/TextNode, jadi aman dari XSS. */
  function el(tag, attrs, ...kids) {
    const n = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => {
      if (v == null || v === false) return;
      if (k === 'class') n.className = v;
      else if (k === 'text') n.textContent = v;
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    kids.flat().forEach((c) => { if (c != null && c !== false) n.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return n;
  }
  function svg(markup) { const s = document.createElement('span'); s.innerHTML = markup; return s.firstElementChild; } // hanya konstanta di bawah
  const ICON_CAMERA = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#0a0a0a" stroke-width="1.6" aria-hidden="true"><path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const ICON_LOCK = '<svg width="24" height="24" viewBox="0 0 24 24" fill="#0f766e" aria-hidden="true"><path d="M6 10V8a6 6 0 1 1 12 0v2h1v11H5V10zm2 0h8V8a4 4 0 1 0-8 0z"/></svg>';

  const STATUS_LABEL = { aktif: 'Aktif', tersedia: 'Tersedia', dalam_proses_klaim: 'Dalam Proses Klaim', dikembalikan: 'Dikembalikan', ditemukan: 'Ditemukan', ditutup: 'Ditutup' };
  const JENIS_LABEL = { hilang: 'Hilang', temuan: 'Temuan' };
  const KLAIM_LABEL = { menunggu: 'Menunggu', diterima: 'Diterima', ditolak: 'Ditolak' };

  function formatTanggal(v) {
    if (!v) return '';
    const d = new Date(String(v).slice(0, 10) + 'T00:00:00');
    return isNaN(d) ? '' : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  const fotoSrc = (item) => (item.foto_url ? cfg.ASSET_BASE + item.foto_url : null);
  const statusBadge = (s, big) => el('span', { class: 'badge' + (s === 'dalam_proses_klaim' ? ' badge-warn' : s === 'ditutup' ? ' badge-muted' : '') + (big ? ' badge-lg' : ''), text: STATUS_LABEL[s] || s });
  const klaimBadge = (s) => el('span', { class: 'badge' + (s === 'menunggu' ? ' badge-warn' : s === 'ditolak' ? ' badge-muted' : ''), text: KLAIM_LABEL[s] || s });
  const jenisBadge = (j, big) => el('span', { class: 'badge' + (big ? ' badge-lg' : ''), text: JENIS_LABEL[j] || j });

  function media(item) {
    const src = fotoSrc(item);
    return src ? el('img', { src, alt: 'Foto ' + item.nama_barang, loading: 'lazy' })
      : el('div', {}, svg(ICON_CAMERA), el('div', { text: 'Foto Barang' }));
  }
  function laporanCard(item) {
    return el('a', { class: 'card', href: 'detail.html?id=' + encodeURIComponent(item.id_laporan) },
      el('div', { class: 'card-media' }, media(item)),
      el('div', { class: 'card-body' },
        el('div', { class: 'badges' }, jenisBadge(item.jenis_laporan), statusBadge(item.status)),
        el('h3', { text: item.nama_barang }),
        el('p', { class: 'card-meta', text: item.lokasi + ' · ' + formatTanggal(item.tanggal_kejadian) })));
  }

  /* State grid */
  const renderSkeleton = (host, n) => host.replaceChildren(...Array.from({ length: n || 4 }, () => el('div', { class: 'skeleton' })));
  const renderState = (host, title, text, retry) => host.replaceChildren(
    el('div', { class: 'state', role: 'status' }, el('strong', { text: title }), text, retry ? el('div', {}, el('br'), el('button', { class: 'btn', type: 'button', onclick: retry, text: 'Coba lagi' })) : null));

  const badge = (text, jenis) => el('span', { class: 'badge' + (jenis ? ' badge-' + jenis : ''), text });
  function renderPager(host, meta, go) {
    if (!meta || meta.total_pages <= 1) return host.replaceChildren();
    const btn = (label, n, off) => el('button', { class: 'btn', type: 'button', text: label, disabled: off, onclick: () => go(n) });
    host.replaceChildren(btn('Sebelumnya', meta.page - 1, meta.page <= 1),
      el('span', { text: 'Halaman ' + meta.page + ' dari ' + meta.total_pages }),
      btn('Berikutnya', meta.page + 1, meta.page >= meta.total_pages));
  }

  /* Navigasi & sesi */
  const homeFor = (user) => (user && user.role === 'admin' ? 'admin.html' : 'index.html');
  const safeNext = (v) => (/^[a-z0-9-]+\.html(\?[A-Za-z0-9_=&%.-]*)?$/i.test(v || '') ? v : null);
  const hereUrl = () => location.pathname.split('/').pop() + location.search;
  const goLogin = () => { location.href = 'login.html?next=' + encodeURIComponent(hereUrl()); };

  /* Nomor WhatsApp: normalisasi sama dengan backend (hasil 628xxxxxxxxxx, atau null bila tidak valid). */
  function normalizeWa(raw) {
    let d = String(raw || '').replace(/[\s\-().]/g, '');
    if (d.startsWith('+')) d = d.slice(1);
    if (!/^\d+$/.test(d)) return null;
    if (d.startsWith('0')) d = '62' + d.slice(1); else if (!d.startsWith('62')) return null;
    return /^628\d{8,11}$/.test(d) ? d : null;
  }
  const waLocal = (n) => (n && String(n).startsWith('62') ? '0' + String(n).slice(2) : n || '');
  const WA_MSG = 'Nomor WhatsApp tidak valid. Contoh: 081234567890.';

  /* Klaim. bukti_url dari API = URL endpoint relatif terhadap API_BASE (di mock: data URI). */
  const buktiSrc = (u) => (/^data:/.test(u) ? u : cfg.API_BASE + u);
  const waLink = (no) => el('a', { href: 'https://wa.me/' + String(no).replace(/\D/g, ''), target: '_blank', rel: 'noopener', text: waLocal(no) });
  /* Kotak kontak WhatsApp dari kontak_status yang dihitung BE (jangan menebak dari null). siapa: 'pengklaim' | 'penemu'. */
  function kontakNote(k, siapa) {
    const no = siapa === 'penemu' ? k.no_wa_penemu : k.no_wa_pengklaim;
    switch (k.kontak_status) {
      case 'tersedia': return el('div', { class: 'hint-box' }, 'Atur serah terima langsung. Kontak WhatsApp ' + siapa + ': ', waLink(no));
      case 'belum_diisi': return el('div', { class: 'hint-box' }, 'Klaim diterima, tetapi ' + siapa + ' belum mengisi nomor WhatsApp. Coba lagi nanti.');
      case 'diarsipkan': return el('div', { class: 'hint-box hint-muted' }, 'Serah terima selesai dan laporan sudah diarsipkan, jadi kontak tidak ditampilkan lagi.');
      case 'disembunyikan': return el('div', { class: 'hint-box hint-muted' }, 'Kontak tidak ditampilkan karena laporan sedang disembunyikan admin atau akun terkait ditangguhkan.');
      default: return null;
    }
  }

  function renderHeader(user) {
    const host = $('#site-header'); if (!host) return;
    const page = location.pathname.split('/').pop();
    const jenis = new URLSearchParams(location.search).get('jenis');
    const cur = (j) => (page === 'laporan.html' && jenis === j ? 'page' : null);
    host.className = 'site-header';
    host.replaceChildren(
      el('a', { class: 'brand', href: 'index.html' }, el('span', { class: 'brand-dot', 'aria-hidden': 'true' }), 'Lost & Found'),
      el('button', { class: 'nav-toggle', type: 'button', 'aria-label': 'Buka menu', 'aria-expanded': 'false', text: '☰',
        onclick(e) { const open = host.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', open); } }),
      el('nav', { class: 'nav-links', 'aria-label': 'Navigasi utama' },
        el('a', { href: 'laporan.html?jenis=hilang', 'aria-current': cur('hilang'), text: 'Barang Hilang' }),
        el('a', { href: 'laporan.html?jenis=temuan', 'aria-current': cur('temuan'), text: 'Barang Temuan' }),
        user && user.role === 'admin' ? el('a', { href: 'admin.html', 'aria-current': page === 'admin.html' ? 'page' : null, text: 'Panel Admin' }) : null),
      el('div', { class: 'nav-actions' }, ...(user ? [userMenu(user, page)] : [el('a', { class: 'btn', href: 'login.html' + (page === 'login.html' ? '' : '?next=' + encodeURIComponent(hereUrl())), text: 'Login' })])));
  }

  /* Menu akun (dropdown). */
  function userMenu(user, page) {
    const link = (href, text) => el('a', { href, text, 'aria-current': page === href ? 'page' : null });
    const menu = el('div', { class: 'menu', id: 'user-menu', hidden: true },
      user.role === 'admin' ? link('admin.html', 'Panel Admin') : null,
      user.role === 'admin' ? null : link('laporan-saya.html', 'Laporan Saya'),
      user.role === 'admin' ? null : link('klaim-masuk.html', 'Klaim Masuk'),
      user.role === 'admin' ? null : link('klaim-saya.html', 'Klaim Saya'),
      link('profil.html', 'Profil'),
      el('button', { type: 'button', class: 'menu-logout', text: 'Keluar', async onclick() {
        try { await LF.api.post('auth/logout.php'); } catch (e) { /* tetap keluar di sisi FE */ }
        LF.resetUser(); location.href = 'index.html';
      } }));
    const btn = el('button', { class: 'nav-user', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'user-menu',
      title: 'Menu akun', text: user.nama, onclick() { setOpen(menu.hidden); } });
    const wrap = el('div', { class: 'nav-menu' }, btn, menu);
    function setOpen(open) { menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); }
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) setOpen(false); });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setOpen(false); btn.focus(); } });
    return wrap;
  }

  /* Tab akun di halaman Laporan Saya, Klaim, dan Profil (admin tidak punya Laporan Saya, jadi disembunyikan). */
  function accountTabs(user, active) {
    const host = $('#account-tabs'); if (!host) return;
    if (user.role === 'admin') { host.hidden = true; return; }
    const tab = (key, href, text) => el('a', { href, text, 'aria-current': key === active ? 'page' : null });
    host.className = 'account-tabs';
    host.replaceChildren(tab('laporan-saya', 'laporan-saya.html', 'Laporan Saya'), tab('klaim-masuk', 'klaim-masuk.html', 'Klaim Masuk'),
      tab('klaim-saya', 'klaim-saya.html', 'Klaim Saya'), tab('profil', 'profil.html', 'Profil'));
  }

  /* Dialog konfirmasi. Mengembalikan Promise<boolean>. */
  function confirmBox({ title, text, ok, cancel, danger }) {
    return new Promise((resolve) => {
      const okBtn = el('button', { class: 'btn ' + (danger ? 'btn-danger' : 'btn-primary'), type: 'button', text: ok || 'Ya' });
      const noBtn = el('button', { class: 'btn', type: 'button', text: cancel || 'Batal' });
      const dlg = el('dialog', { 'aria-labelledby': 'confirm-title' },
        el('h2', { id: 'confirm-title', text: title }),
        el('p', { class: 'field-hint', style: 'margin-bottom:20px', text }),
        el('div', { class: 'dialog-actions' }, noBtn, okBtn));
      const done = (v) => { if (dlg.open) dlg.close(); dlg.remove(); resolve(v); };
      okBtn.addEventListener('click', () => done(true));
      noBtn.addEventListener('click', () => done(false));
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); done(false); });
      document.body.append(dlg); dlg.showModal();
      (danger ? noBtn : okBtn).focus();
    });
  }

  /* Toast */
  function toast(msg, type) {
    let box = $('#toasts');
    if (!box) { box = el('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
    const t = el('div', { class: 'toast' + (type ? ' toast-' + type : ''), text: msg });
    box.append(t); setTimeout(() => t.remove(), 4500);
  }

  /* Form helpers */
  function clearErrors(form) {
    form.querySelectorAll('.field-error').forEach((p) => { p.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach((i) => { i.removeAttribute('aria-invalid'); i.removeAttribute('aria-describedby'); });
    const fe = form.querySelector('.form-error'); if (fe) { fe.hidden = true; fe.textContent = ''; }
  }
  function showErrors(form, errors, fallback) {
    let unplaced = false;
    Object.entries(errors || {}).forEach(([name, msg]) => {
      const input = form.elements[name];
      const node = input && (input.closest ? input : input[0]); // grup radio = RadioNodeList
      const slot = node && node.closest('.field') && node.closest('.field').querySelector('.field-error');
      if (!slot) { unplaced = true; return; }
      slot.textContent = msg; slot.id = slot.id || 'err-' + name;
      node.setAttribute('aria-invalid', 'true');
      node.setAttribute('aria-describedby', slot.id);
    });
    const fe = form.querySelector('.form-error');
    if (fe && (fallback || unplaced)) { fe.textContent = fallback || 'Periksa kembali isian Anda.'; fe.hidden = false; }
    const first = form.querySelector('[aria-invalid="true"]'); if (first) first.focus();
  }
  /* rules: { nama: { label, required, min, max, pattern, patternMsg, file: { required, types, maxMB } } } */
  function validate(form, rules) {
    const errors = {};
    Object.entries(rules).forEach(([name, r]) => {
      const input = form.elements[name]; if (!input) return;
      if (r.file) {
        const f = input.files && input.files[0];
        if (!f) { if (r.file.required) errors[name] = r.label + ' wajib diunggah.'; return; }
        if (!cfg.ALLOWED_IMAGE.includes(f.type)) errors[name] = 'Format harus JPG, PNG, atau WebP.';
        else if (f.size > cfg.MAX_FILE_MB * 1024 * 1024) errors[name] = 'Ukuran file maksimal ' + cfg.MAX_FILE_MB + ' MB.';
        return;
      }
      const v = String(input.value || '').trim();
      if (!v) { if (r.required) errors[name] = r.label + ' wajib diisi.'; return; }
      if (r.min && v.length < r.min) errors[name] = r.label + ' minimal ' + r.min + ' karakter.';
      else if (r.max && v.length > r.max) errors[name] = r.label + ' maksimal ' + r.max + ' karakter.';
      else if (r.pattern && !r.pattern.test(v)) errors[name] = r.patternMsg || r.label + ' tidak valid.';
      else if (r.custom) { const m = r.custom(v, form); if (m) errors[name] = m; }
    });
    return errors;
  }
  /* FormData dari form, tanpa input file yang kosong (agar BE tidak menerima file 0 byte). */
  function formData(form) {
    const fd = new FormData(form);
    [...fd.entries()].forEach(([k, v]) => { if (v instanceof File && v.size === 0) fd.delete(k); });
    return fd;
  }
  function setBusy(btn, busy, text) {
    if (busy) { btn.dataset.label = btn.textContent; btn.textContent = text || 'Memproses…'; btn.disabled = true; }
    else { btn.textContent = btn.dataset.label || btn.textContent; btn.disabled = false; }
  }
  async function fillKategori(select, withAll) {
    try {
      const { data } = await LF.api.get('kategori/list.php');
      if (withAll) select.replaceChildren(el('option', { value: '', text: 'Semua kategori' }));
      else select.replaceChildren(el('option', { value: '', text: 'Pilih kategori' }));
      data.forEach((k) => select.append(el('option', { value: k.id_kategori, text: k.nama_kategori })));
    } catch (e) { toast('Gagal memuat kategori.', 'error'); }
  }
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

  function pwToggle(root) {
    root.querySelectorAll('.pw-wrap').forEach((w) => {
      const i = w.querySelector('input');
      const b = el('button', { type: 'button', class: 'btn btn-ghost pw-toggle', 'aria-pressed': 'false', text: 'Tampilkan', onclick() {
        const show = i.type === 'password'; i.type = show ? 'text' : 'password';
        b.textContent = show ? 'Sembunyikan' : 'Tampilkan'; b.setAttribute('aria-pressed', String(show));
      } });
      w.append(b);
    });
  }

  async function initPage() { const u = await LF.getUser(); renderHeader(u); return u; }

  Object.assign(LF, { $, el, svg, ICON_CAMERA, ICON_LOCK, STATUS_LABEL, formatTanggal, fotoSrc, statusBadge, jenisBadge, klaimBadge, media,
    laporanCard, accountTabs, confirmBox, renderSkeleton, renderState, safeNext, hereUrl, goLogin, renderHeader, toast, clearErrors, showErrors,
    validate, badge, renderPager, homeFor, formData, setBusy, fillKategori, debounce, pwToggle, normalizeWa, waLocal, WA_MSG, buktiSrc, waLink, kontakNote, initPage });
})();
