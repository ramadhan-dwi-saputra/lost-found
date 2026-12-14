(async function () {
  const user = await LF.initPage();
  const params = new URLSearchParams(location.search);
  const next = LF.safeNext(params.get('next'));
  if (user) return location.replace(next || 'index.html');

  const form = LF.$('#login-form');
  const asAdmin = params.get('as') === 'admin';
  LF.pwToggle(form);
  if (asAdmin) {
    LF.$('#title').textContent = 'Masuk sebagai Admin';
    LF.$('#lbl-identifier').textContent = 'Email admin';
    form.elements.identifier.placeholder = 'Masukkan email admin';
    LF.$('#foot-register').hidden = true;
    const alt = LF.$('#foot-admin a'); alt.textContent = 'Masuk sebagai mahasiswa'; alt.href = 'login.html';
  }
  if (params.get('registered')) { const ok = LF.$('#form-ok'); ok.hidden = false; ok.textContent = 'Akun berhasil dibuat. Silakan masuk.'; }

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const errors = LF.validate(form, {
      identifier: { label: asAdmin ? 'Email' : 'NPM atau email', required: true, max: 100 },
      password: { label: 'Kata sandi', required: true },
    });
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const btn = LF.$('#submit'); LF.setBusy(btn, true, 'Memproses…');
    try {
      const { data } = await LF.api.post('auth/login.php', LF.formData(form));
      if (asAdmin && data.user.role !== 'admin') {
        await LF.api.post('auth/logout.php').catch(() => {});
        return LF.showErrors(form, {}, 'Akun ini bukan akun admin.');
      }
      LF.resetUser();
      // TODO: arahkan admin ke dashboard admin (admin/index.html) setelah halamannya dibuat.
      location.href = next || 'index.html';
    } catch (err) {
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
})();
