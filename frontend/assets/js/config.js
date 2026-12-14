/* Konfigurasi global. Ubah USE_MOCK menjadi false saat backend sudah siap. */
window.APP_CONFIG = {
  USE_MOCK: true,            // true = data palsu di browser (tanpa PHP)
  API_BASE: '../api/',       // relatif dari folder /frontend/
  ASSET_BASE: '../',         // prefix untuk foto_url dari API
  MAX_FILE_MB: 2,
  ALLOWED_IMAGE: ['image/jpeg', 'image/png', 'image/webp'],
};
