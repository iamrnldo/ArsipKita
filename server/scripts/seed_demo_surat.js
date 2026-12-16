// Skrip seed data demo sintetis ~48 bulan untuk development/pengujian analitik web ArsipKita.
// Penggunaan:
//   node scripts/seed_demo_surat.js          -> isi data sintetis 48 bulan (kode "DEMO-...")
//   node scripts/seed_demo_surat.js --clean  -> hapus bersih semua data berkode "DEMO-%"
//
// KEAMANAN:
// - Menolak berjalan apabila NODE_ENV === 'production'.
// - Tidak pernah menyentuh surat asli (non-"DEMO-") atau membuat surat Rahasia.

import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.NODE_ENV === 'production') {
  console.error('DITOLAK: seed_demo_surat.js tidak boleh dijalankan saat NODE_ENV=production.');
  process.exit(1);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const { pool } = await import(new URL('../src/config/database.js', import.meta.url).href);

const TYPES = [
  ['Undangan', 0.3],
  ['Permohonan', 0.28],
  ['Laporan', 0.2],
  ['Berita acara', 0.1],
  ['Lainnya', 0.12],
];

const NAMES = {
  Undangan: ['Undangan Musyawarah Simulasi', 'Undangan Rapat Koordinasi Demo', 'Undangan Posyandu Demo'],
  Permohonan: ['Permohonan Bantuan Sosial Demo', 'Permohonan Data Agregat Demo', 'Permohonan Izin Kegiatan Demo'],
  Laporan: ['Laporan Kegiatan Bulanan Demo', 'Laporan Realisasi Program Demo', 'Laporan Monitoring Demo'],
  'Berita acara': ['Berita Acara Musyawarah Demo', 'Berita Acara Serah Terima Demo', 'Berita Acara Verifikasi Demo'],
  Lainnya: ['Edaran Kegiatan Simulasi', 'Pemberitahuan Layanan Demo', 'Surat Tugas Simulasi'],
};

const SEASON_MASUK = [1.28, 1.15, 1.08, 0.95, 0.9, 0.88, 0.9, 1.05, 0.98, 1.04, 1.15, 1.28];
const SEASON_KELUAR = [1.08, 1.22, 1.16, 1.0, 0.92, 0.9, 0.9, 0.98, 1.02, 1.05, 1.12, 1.24];

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (r, pairs) => {
  const x = r();
  let c = 0;
  for (const [v, p] of pairs) {
    c += p;
    if (x < c) return v;
  }
  return pairs.at(-1)[0];
};
const pad = n => String(n).padStart(2, '0');

function generateDemo48(now = new Date(), months = 48, seed = 4802) {
  const r = makeRng(seed);
  const out = [];
  const masukCounts = [];
  let seq = 0;

  // Sisipkan 4 lonjakan di paruh kedua + lonjakan pada bulan lengkap terakhir (i === 1) agar mudah diverifikasi di Dashboard.
  const spikeMasukIdx = new Set([26, 35, 1]);
  const spikeKeluarIdx = new Set([30, 40]);

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = d.getMonth();
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const lastDay = i === 0 ? Math.max(1, now.getDate()) : daysInMonth;
    const tIdx = months - 1 - i;

    const trendM = 1 + 0.009 * tIdx;
    const lamM = 20 * SEASON_MASUK[m] * trendM;
    const noiseM = (r() - 0.5) * 4;
    let nMasuk = Math.max(4, Math.round(lamM + noiseM));
    if (spikeMasukIdx.has(i)) nMasuk += 32;
    if (i === 0) nMasuk = Math.max(1, Math.round((nMasuk * lastDay) / daysInMonth));
    masukCounts.push(nMasuk);

    const lag1 = masukCounts.at(-2) ?? lamM;
    const lag2 = masukCounts.at(-3) ?? lamM;
    const lamK = 0.35 * lag1 + 0.25 * lag2 + 8 * SEASON_KELUAR[m] * (1 + 0.006 * tIdx);
    const noiseK = (r() - 0.5) * 4;
    let nKeluar = Math.max(3, Math.round(lamK + noiseK));
    if (spikeKeluarIdx.has(i)) nKeluar += 26;
    if (i === 0) nKeluar = Math.max(1, Math.round((nKeluar * lastDay) / daysInMonth));

    for (const [direction, total] of [
      ['Masuk', nMasuk],
      ['Keluar', nKeluar],
    ]) {
      for (let k = 0; k < total; k++) {
        const type = pick(r, TYPES);
        const day = 1 + Math.floor(r() * lastDay);
        const names = NAMES[type];
        seq += 1;
        out.push({
          code: `DEMO-${String(seq).padStart(5, '0')}-${y}`,
          name: names[Math.floor(r() * names.length)],
          type,
          category: r() < (type === 'Laporan' ? 0.4 : 0.18) ? 'Penting' : 'Umum',
          letter_date: `${y}-${pad(m + 1)}-${pad(day)}`,
          direction,
        });
      }
    }
  }
  return out;
}

const clean = process.argv.includes('--clean');
try {
  const {
    rows: [existing],
  } = await pool.query("SELECT COUNT(*) AS n FROM letters WHERE code LIKE $1", ['DEMO-%']);

  if (clean) {
    await pool.query("DELETE FROM letters WHERE code LIKE $1", ['DEMO-%']);
    console.log(`Bersih: dihapus ${existing.n} surat demo berkode DEMO-*. (Folder kerja: ${here})`);
  } else if (Number(existing.n) > 0) {
    console.log(
      `Sudah terdapat ${existing.n} surat demo (DEMO-*). Jalankan "node server/scripts/seed_demo_surat.js --clean" terlebih dahulu bila ingin mengisi ulang.`
    );
  } else {
    const {
      rows: [admin],
    } = await pool.query("SELECT id FROM users WHERE role='admin' ORDER BY created_at LIMIT 1");
    if (!admin) throw new Error('Belum ada akun Admin. Jalankan server sekali atau npm run create-admin terlebih dahulu.');

    const rows = generateDemo48();
    for (const l of rows) {
      await pool.query(
        'INSERT INTO letters(id,code,name,type,category,letter_date,direction,uploaded_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',
        [crypto.randomUUID(), l.code, l.name, l.type, l.category, l.letter_date, l.direction, admin.id]
      );
    }
    console.log(`Berhasil menambahkan ${rows.length} surat demo sintetis 48 bulan (kode DEMO-...).`);
  }
} catch (err) {
  console.error('Gagal:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
