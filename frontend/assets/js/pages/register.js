(async function () {
  const user = await LF.initPage();
  if (user) return location.replace('index.html');
  const form = LF.$('#register-form');
  LF.pwToggle(form);
  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const errors = LF.validate(form, {
      nama: { label: 'Nama lengkap', required: true, min: 3, max: 100 },
      npm: { label: 'NPM', required: true, pattern: /^\d{8,12}$/, patternMsg: 'NPM hanya angka, 8–12 digit.' },
      email: { label: 'Email', required: true, max: 100, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMsg: 'Format email tidak valid.' },
      no_wa: { label: 'Nomor WhatsApp', required: true, custom: (v) => (LF.normalizeWa(v) ? null : LF.WA_MSG) },
      password: { label: 'Kata sandi', required: true, min: 8, max: 72, pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, patternMsg: 'Kata sandi harus mengandung huruf dan angka.' },
      password_confirm: { label: 'Konfirmasi kata sandi', required: true, custom: (v) => (v !== form.elements.password.value ? 'Konfirmasi tidak sama dengan kata sandi.' : null) },
    });
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const btn = LF.$('#submit'); LF.setBusy(btn, true, 'Membuat akun…');
    try {
      await LF.api.post('auth/register.php', LF.formData(form)); // password_confirm tanpa atribut name → tidak terkirim
      location.href = 'login.html?registered=1';
    } catch (err) {
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
})();
