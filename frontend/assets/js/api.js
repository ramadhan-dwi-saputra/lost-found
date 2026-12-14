/* Lapisan komunikasi dengan backend. Semua halaman memanggil LF.api.* — jangan fetch langsung. */
(function () {
  const cfg = window.APP_CONFIG;
  const LF = (window.LF = window.LF || {});
  let csrfToken = null;

  class ApiError extends Error {
    constructor(status, body) {
      super((body && body.message) || 'Terjadi kesalahan. Coba lagi.');
      this.status = status;
      this.code = (body && body.code) || 'UNKNOWN';
      this.errors = (body && body.errors) || {};
    }
  }

  function toFormData(obj) {
    if (obj instanceof FormData) return obj;
    const fd = new FormData();
    Object.entries(obj || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) fd.append(k, v); });
    return fd;
  }

  async function request(method, path, { params, body } = {}) {
    if (cfg.USE_MOCK) {
      const plain = body instanceof FormData ? Object.fromEntries(body.entries()) : body || {};
      const res = await LF.mock.handle(method, path, params || {}, plain);
      if (res.data && res.data.csrf_token) csrfToken = res.data.csrf_token;
      return res;
    }
    let url = cfg.API_BASE + path;
    const qs = new URLSearchParams();
    Object.entries(params || {}).forEach(([k, v]) => { if (v !== '' && v != null) qs.set(k, v); });
    if ([...qs].length) url += '?' + qs.toString();

    const headers = { Accept: 'application/json' };
    const opts = { method, credentials: 'include', headers };
    if (method !== 'GET') {
      if (csrfToken) headers['X-CSRF-Token'] = csrfToken;
      opts.body = toFormData(body); // multipart; browser mengisi Content-Type + boundary
    }

    let res;
    try { res = await fetch(url, opts); }
    catch (e) { throw new ApiError(0, { code: 'NETWORK_ERROR', message: 'Tidak dapat terhubung ke server.' }); }

    let json = null;
    try { json = await res.json(); } catch (e) { /* bukan JSON */ }
    if (!json) throw new ApiError(res.status, { code: 'BAD_RESPONSE', message: 'Respons server tidak valid.' });
    if (!res.ok || json.success === false) throw new ApiError(res.status, json);
    if (json.data && json.data.csrf_token) csrfToken = json.data.csrf_token;
    return json;
  }

  LF.ApiError = ApiError;
  LF.api = {
    get: (path, params) => request('GET', path, { params }),
    post: (path, body) => request('POST', path, { body }),
  };

  // Sesi pengguna — di-cache per halaman.
  let mePromise = null;
  LF.getUser = function () {
    if (!mePromise) mePromise = LF.api.get('auth/me.php').then((r) => r.data.user).catch(() => null);
    return mePromise;
  };
  LF.resetUser = () => { mePromise = null; };
})();
