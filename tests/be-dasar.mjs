import { execSync } from 'node:child_process';
const BASE = 'http://127.0.0.1:8081/api/';
const sql = (q) => execSync(`mariadb -uroot -N lostfound -e "${q.replace(/"/g, '\\"')}"`).toString().trim();
let pass = 0, fail = 0;
const ok = (cond, name, extra = '') => { if (cond) pass++; else { fail++; console.log('  GAGAL:', name, extra); } };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

class Client {
  constructor() { this.cookie = ''; this.csrf = null; }
  async req(method, path, { params, body } = {}) {
    let url = BASE + path;
    if (params) url += '?' + new URLSearchParams(params).toString();
    const headers = { Accept: 'application/json' };
    if (this.cookie) headers.Cookie = this.cookie;
    let payload;
    if (body) {
      if (this.csrf && method !== 'GET') headers['X-CSRF-Token'] = this.csrf;
      payload = new FormData();
      for (const [k, v] of Object.entries(body)) payload.append(k, v);
    }
    const res = await fetch(url, { method, headers, body: payload });
    const sc = res.headers.getSetCookie?.() || [];
    for (const c of sc) { const kv = c.split(';')[0]; if (kv.startsWith('PHPSESSID')) this.cookie = kv; }
    let json = null; try { json = await res.json(); } catch {}
    if (json?.data?.csrf_token) this.csrf = json.data.csrf_token;
    return { status: res.status, json };
  }
  get(p, params) { return this.req('GET', p, { params }); }
  post(p, body) { return this.req('POST', p, { body }); }
  async login(identifier, password) { const r = await this.post('auth/login.php', { identifier, password }); return r; }
}
const fileBlob = (buf = PNG, name = 'x.png', type = 'image/png') => new File([buf], name, { type });

(async () => {
  console.log('== 1. Register + no_wa');
  const a = new Client();
  let r = await a.post('auth/register.php', { nama: 'Budi Santoso', npm: '50423100', email: 'budi@mail.com', password: 'pass12345' });
  ok(r.status === 422 && r.json.errors?.no_wa, 'tanpa no_wa -> 422 errors.no_wa', JSON.stringify(r.json));
  r = await a.post('auth/register.php', { nama: 'Budi Santoso', npm: '50423100', email: 'budi@mail.com', password: 'pass12345', no_wa: '12345' });
  ok(r.status === 422 && r.json.errors?.no_wa, 'no_wa pendek -> 422');
  r = await a.post('auth/register.php', { nama: 'Budi Santoso', npm: '50423100', email: 'budi@mail.com', password: 'pass12345', no_wa: '0812-3456-7890' });
  ok(r.status === 201, 'register no_wa format 08xx-xxxx -> 201', JSON.stringify(r.json));
  ok(sql("SELECT no_wa FROM user WHERE npm='50423100'") === '6281234567890', 'no_wa tersimpan ternormalisasi 62...');
  r = await new Client().post('auth/register.php', { nama: 'Budi Dua', npm: '50423100', email: 'budi2@mail.com', password: 'pass12345', no_wa: '+62 812 3456 7891' });
  ok(r.status === 422 && r.json.errors?.npm && !r.json.errors?.no_wa, 'npm duplikat -> errors.npm saja', JSON.stringify(r.json.errors));
  r = await new Client().post('auth/register.php', { nama: 'Cici Lestari', npm: '50423101', email: 'cici@mail.com', password: 'pass12345', no_wa: '+62 856 1111 2222' });
  ok(r.status === 201 && sql("SELECT no_wa FROM user WHERE npm='50423101'") === '6285611112222', 'format +62 dengan spasi dinormalkan');
  r = await new Client().post('auth/register.php', { nama: 'Role Hack', npm: '50423102', email: 'hack@mail.com', password: 'pass12345', no_wa: '081234567893', role: 'admin' });
  ok(r.status === 201 && sql("SELECT role FROM user WHERE npm='50423102'") === 'mahasiswa', 'role dari client diabaikan');

  console.log('== 2. Profil');
  r = await a.get('auth/profil.php'); ok(r.status === 401, 'profil tanpa login -> 401');
  r = await a.login('50423100', 'pass12345'); ok(r.status === 200, 'login budi (npm)');
  r = await a.get('auth/profil.php');
  ok(r.status === 200 && r.json.data.no_wa === '6281234567890' && r.json.data.npm === '50423100' && !('password' in r.json.data), 'profil GET berisi no_wa, tanpa hash', JSON.stringify(r.json));
  const csrfBackup = a.csrf; a.csrf = null;
  r = await a.post('auth/profil_update.php', { no_wa: '081111111111' }); ok(r.status === 403, 'profil_update tanpa CSRF -> 403', r.status);
  a.csrf = csrfBackup;
  r = await a.post('auth/profil_update.php', { no_wa: 'abc' }); ok(r.status === 422 && r.json.errors?.no_wa, 'profil_update no_wa invalid -> 422');
  r = await a.post('auth/profil_update.php', { no_wa: '0877-1234-5678' });
  ok(r.status === 200 && sql("SELECT no_wa FROM user WHERE npm='50423100'") === '6287712345678', 'profil_update ok + ternormalisasi');
  r = await new Client().get('auth/profil.php'); ok(r.status === 401, 'client lain tanpa sesi tidak bisa baca profil');

  console.log('== 3. Filter rentang tanggal');
  r = await a.get('laporan/list.php', { tanggal_dari: '2026-11-01', tanggal_sampai: '2026-11-30' });
  ok(r.status === 200 && r.json.data.length === 5 && r.json.data.every(x => x.tanggal_kejadian >= '2026-11-01' && x.tanggal_kejadian <= '2026-11-30'), 'rentang nov: 5 laporan', JSON.stringify(r.json.data?.map(x => x.tanggal_kejadian)));
  r = await a.get('laporan/list.php', { tanggal_dari: '2026-12-09' });
  ok(r.status === 200 && r.json.data.length === 1 && r.json.data.every(x => x.tanggal_kejadian >= '2026-12-09'), 'hanya tanggal_dari', JSON.stringify(r.json.data?.map(x => x.tanggal_kejadian)));
  r = await a.get('laporan/list.php', { tanggal_sampai: '2026-10-30' });
  ok(r.status === 200 && r.json.data.length === 2 && r.json.data.every(x => x.tanggal_kejadian <= '2026-10-30'), 'hanya tanggal_sampai');
  r = await a.get('laporan/list.php', { tanggal_dari: '2026-11-10', tanggal_sampai: '2026-11-01' });
  ok(r.status === 422 && r.json.errors?.tanggal_sampai, 'dari > sampai -> 422');
  r = await a.get('laporan/list.php', { tanggal_dari: '10-11-2026' });
  ok(r.status === 422 && r.json.errors?.tanggal_dari, 'format salah -> 422');
  r = await a.get('laporan/list.php', { tanggal_dari: '2026-02-31' });
  ok(r.status === 422, 'tanggal tidak ada (31 Feb) -> 422');
  r = await a.get('laporan/list.php', { tanggal_dari: '2026-11-04', tanggal_sampai: '2026-11-04' });
  ok(r.json.data.length === 1 && r.json.data[0].nama_barang === 'Payung Hitam Lipat', 'dari = sampai bersifat inklusif');

  console.log('== 4. Detail: flag baru');
  const guest = new Client();
  r = await guest.get('laporan/detail.php', { id_laporan: 6 });
  let d = r.json.data;
  ok(r.status === 200 && d.bisa_menemukan === false && d.sisa_kesempatan_klaim === null && Array.isArray(d.temuan_terkait) && d.temuan_terkait.length === 1 && d.temuan_terkait[0].id_laporan === 9, 'tamu: laporan hilang punya temuan_terkait, bisa_menemukan=false', JSON.stringify(d));
  r = await a.get('laporan/detail.php', { id_laporan: 6 }); d = r.json.data;
  ok(d.bisa_menemukan === true && d.is_pemilik === false, 'budi (bukan pemilik) bisa_menemukan=true');
  const adhan = new Client(); await adhan.login('adhan@mail.com', 'password123');
  r = await adhan.get('laporan/detail.php', { id_laporan: 6 }); d = r.json.data;
  ok(d.is_pemilik === true && d.bisa_menemukan === false, 'pemilik: bisa_menemukan=false');
  r = await adhan.get('laporan/detail.php', { id_laporan: 9 }); d = r.json.data;
  ok(d.laporan_terkait?.id_laporan === 6 && d.laporan_terkait.nama_barang === 'Payung Lipat' && d.sisa_kesempatan_klaim === 3 && d.bisa_klaim === true && Array.isArray(d.temuan_terkait) && d.temuan_terkait.length === 0, 'temuan terkait: laporan_terkait + sisa 3', JSON.stringify(d));
  r = await guest.get('laporan/detail.php', { id_laporan: 2 }); d = r.json.data;
  ok(d.temuan_terkait.length === 0 && d.laporan_terkait === null, 'hilang tanpa temuan: kosong');
  r = await guest.get('laporan/detail.php', { id_laporan: 1 }); d = r.json.data;
  ok(d.sisa_kesempatan_klaim === null && d.bisa_klaim === false, 'tamu: sisa null, bisa_klaim false');

  console.log('== 5. Buat laporan temuan terkait');
  const mk = (extra) => ({ jenis_laporan: 'temuan', nama_barang: 'Payung Biru', id_kategori: '7', deskripsi: 'Payung biru ditemukan di lobi gedung.', lokasi: 'Lobi', tanggal_kejadian: '2026-12-10', ...extra });
  r = await a.post('laporan/create.php', mk({ id_laporan_terkait: '6' }));
  ok(r.status === 201, 'temuan menjawab laporan hilang 6 -> 201', JSON.stringify(r.json));
  const idBaru = r.json?.data?.id_laporan;
  ok(sql(`SELECT id_laporan_terkait FROM laporan_barang WHERE id_laporan=${idBaru}`) === '6', 'id_laporan_terkait tersimpan');
  r = await guest.get('laporan/detail.php', { id_laporan: 6 });
  ok(r.json.data.temuan_terkait.length === 2 && r.json.data.temuan_terkait[0].id_laporan === idBaru, 'temuan terbaru muncul di urutan pertama', JSON.stringify(r.json.data.temuan_terkait.map(x => x.id_laporan)));
  r = await a.get('laporan/list.php', { jenis: 'temuan' });
  ok(r.json.data.some(x => x.id_laporan === idBaru), 'temuan terkait TETAP tampil di daftar temuan publik');
  r = await a.post('laporan/create.php', mk({ id_laporan_terkait: '1' })); ok(r.status === 422 && r.json.errors?.id_laporan_terkait, 'tautan ke laporan TEMUAN ditolak');
  r = await a.post('laporan/create.php', mk({ id_laporan_terkait: '9999' })); ok(r.status === 422 && r.json.errors?.id_laporan_terkait, 'tautan ke id tidak ada ditolak');
  r = await a.post('laporan/create.php', mk({ id_laporan_terkait: 'abc' })); ok(r.status === 422 && r.json.errors?.id_laporan_terkait, 'tautan non-numerik ditolak');
  r = await a.post('laporan/create.php', mk({ jenis_laporan: 'hilang', id_laporan_terkait: '6' })); ok(r.status === 422 && r.json.errors?.id_laporan_terkait, 'laporan HILANG tidak boleh bertaut');
  r = await adhan.post('laporan/create.php', mk({ id_laporan_terkait: '6' })); ok(r.status === 422 && /sendiri/.test(r.json.errors?.id_laporan_terkait || ''), 'pemilik tidak boleh menjawab laporan hilang sendiri');
  sql("UPDATE laporan_barang SET is_diarsipkan=1 WHERE id_laporan=8");
  r = await a.post('laporan/create.php', mk({ id_laporan_terkait: '8' })); ok(r.status === 422, 'tautan ke laporan hilang yang diarsipkan ditolak');
  r = await a.post('laporan/create.php', { ...mk({ id_laporan_terkait: '6', nama_barang: 'Payung Merah' }), foto: fileBlob() });
  ok(r.status === 201 && r.json.data.id_laporan, 'create + foto + tautan -> 201', JSON.stringify(r.json));
  r = await a.post('laporan/create.php', { ...mk({ nama_barang: 'Foto Salah' }), foto: fileBlob(Buffer.from('bukan gambar'), 'x.png', 'image/png') });
  ok(r.status === 422 && r.json.errors?.foto, 'file bukan gambar ditolak', JSON.stringify(r.json));
  r = await a.post('laporan/create.php', mk({ nama_barang: 'Tanpa Tautan' })); ok(r.status === 201 || r.status === 429, 'temuan biasa tanpa tautan tetap bisa (201 atau 429 batas harian)', r.status);

  console.log('== 6. Batas klaim 3x');
  // laporan 1: temuan milik Rani. Adhan sudah menolak 2x (simulasi data lama dari alur putuskan).
  sql("INSERT INTO klaim (id_laporan,id_pengklaim,deskripsi_klaim,bukti_url,status_klaim,alasan_penolakan) VALUES (1,1,'ciri palsu satu dua tiga empat','uploads/klaim/a.png','ditolak','tidak cocok sama sekali'),(1,1,'ciri palsu lima enam tujuh delapan','uploads/klaim/b.png','ditolak','tidak cocok juga ya')");
  r = await adhan.get('laporan/detail.php', { id_laporan: 1 }); d = r.json.data;
  ok(d.sisa_kesempatan_klaim === 1 && d.bisa_klaim === true, 'setelah 2 ditolak: sisa 1, masih bisa klaim', JSON.stringify([d.sisa_kesempatan_klaim, d.bisa_klaim]));
  r = await adhan.post('klaim/create.php', { id_laporan: '1', deskripsi_klaim: 'Ada goresan di sudut kanan bawah dompet', bukti_klaim: fileBlob() });
  ok(r.status === 201, 'klaim ke-3 -> 201', JSON.stringify(r.json));
  r = await adhan.get('laporan/detail.php', { id_laporan: 1 }); d = r.json.data;
  ok(d.sisa_kesempatan_klaim === 0 && d.sudah_mengajukan_klaim === true && d.bisa_klaim === false, 'setelah klaim ke-3: sisa 0, bisa_klaim false');
  // simulasi penemu menolak klaim ke-3 (endpoint putuskan ada di Bagian B)
  sql("UPDATE klaim SET status_klaim='ditolak', alasan_penolakan='ciri tidak sesuai' WHERE id_laporan=1 AND id_pengklaim=1 AND status_klaim='menunggu'; UPDATE laporan_barang SET status='tersedia' WHERE id_laporan=1");
  r = await adhan.get('laporan/detail.php', { id_laporan: 1 }); d = r.json.data;
  ok(d.status === 'tersedia' && d.sisa_kesempatan_klaim === 0 && d.bisa_klaim === false && d.sudah_mengajukan_klaim === false, 'laporan tersedia lagi tapi Adhan terkunci (sisa 0)', JSON.stringify(d));
  r = await adhan.post('klaim/create.php', { id_laporan: '1', deskripsi_klaim: 'Percobaan keempat dengan ciri lain lagi', bukti_klaim: fileBlob() });
  ok(r.status === 403 && r.json.code === 'CLAIM_LIMIT_REACHED', 'klaim ke-4 -> 403 CLAIM_LIMIT_REACHED', JSON.stringify(r.json));
  ok(sql("SELECT COUNT(*) FROM klaim WHERE id_laporan=1 AND id_pengklaim=1") === '3', 'tidak ada baris klaim ke-4');
  ok(sql("SELECT status FROM laporan_barang WHERE id_laporan=1") === 'tersedia', 'status laporan tidak berubah setelah klaim ditolak limit');
  const rani2 = new Client(); await rani2.login('budi@mail.com', 'pass12345').catch(() => {});
  r = await a.get('laporan/detail.php', { id_laporan: 1 }); d = r.json.data;
  ok(d.sisa_kesempatan_klaim === 3 && d.bisa_klaim === true, 'pengguna lain (Budi) tetap punya 3 kesempatan di laporan yang sama');

  console.log('== 7. Regresi dasar');
  r = await guest.get('auth/me.php'); ok(r.status === 200 && r.json.data.user === null, 'me tanpa sesi');
  r = await a.get('auth/me.php'); ok(r.json.data.user?.nama === 'Budi Santoso' && !('no_wa' in r.json.data.user), 'me tidak membocorkan no_wa');
  r = await guest.get('laporan/detail.php', { id_laporan: 9 }); ok(!JSON.stringify(r.json).includes('628'), 'detail publik tidak memuat nomor WA');
  r = await a.post('auth/logout.php', {}); ok(r.status === 200, 'logout');

  console.log(`\nHASIL: ${pass} lulus, ${fail} gagal`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('ERROR TES', e); process.exit(2); });
