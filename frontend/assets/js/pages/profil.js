(async function () {
  const user = await LF.initPage();
  if (!user) return LF.goLogin();
  LF.accountTabs(user, 'profil');
  const form = LF.$('#profil-form');

  try {
    const { data } = await LF.api.get('auth/profil.php');
    LF.$('#nama').value = data.nama || '';
    LF.$('#npm').value = data.npm || '-';
    LF.$('#email').value = data.email || '';
    form.elements.no_wa.value = LF.waLocal(data.no_wa);
  } catch (e) {
    if (e.code === 'UNAUTHENTICATED') return LF.goLogin();
    return LF.renderState(LF.$('.form-narrow'), 'Profil gagal dimuat', e.message);
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault(); LF.clearErrors(form);
    const errors = LF.validate(form, {
      no_wa: { label: 'Nomor WhatsApp', required: true, custom: (v) => (LF.normalizeWa(v) ? null : LF.WA_MSG) },
    });
    if (Object.keys(errors).length) return LF.showErrors(form, errors);
    const btn = LF.$('#submit'); LF.setBusy(btn, true, 'Menyimpan…');
    try {
      const { data } = await LF.api.post('auth/profil_update.php', LF.formData(form));
      form.elements.no_wa.value = LF.waLocal(data.no_wa);
      LF.toast('Profil berhasil diperbarui.', 'ok');
    } catch (err) {
      if (err.code === 'UNAUTHENTICATED') return LF.goLogin();
      if (err.code === 'VALIDATION_ERROR') LF.showErrors(form, err.errors, err.message);
      else LF.showErrors(form, {}, err.message);
    } finally { LF.setBusy(btn, false); }
  });
})();
