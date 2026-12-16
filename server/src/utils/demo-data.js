// Pembangkit data surat CONTOH (sintetis) untuk demo dashboard analitik. Deterministik (seed tetap).
const TYPES = [['Undangan', .30], ['Permohonan', .28], ['Laporan', .20], ['Berita acara', .10], ['Lainnya', .12]];
const NAMES = {
  Undangan: ['Undangan Musyawarah Desa', 'Undangan Rapat Koordinasi', 'Undangan Posyandu Balita', 'Undangan Kerja Bakti', 'Undangan Sosialisasi Program'],
  Permohonan: ['Permohonan Bantuan Sosial', 'Permohonan Data Kependudukan', 'Permohonan Izin Kegiatan', 'Permohonan Surat Keterangan', 'Permohonan Perbaikan Jalan'],
  Laporan: ['Laporan Kegiatan Posyandu', 'Laporan Realisasi Dana Desa', 'Laporan Kegiatan Bulanan', 'Laporan Hasil Monitoring', 'Laporan Kependudukan'],
  'Berita acara': ['Berita Acara Rapat Desa', 'Berita Acara Serah Terima', 'Berita Acara Verifikasi', 'Berita Acara Musrenbang'],
  Lainnya: ['Surat Edaran Kecamatan', 'Pemberitahuan Libur', 'Surat Tugas Perangkat Desa', 'Pengumuman Layanan'],
};
// Faktor musiman per bulan (Jan..Des): laporan awal tahun, Agustus (HUT RI/musdes), akhir tahun (laporan & anggaran).
const SEASON = [1.25, .95, 1.0, .95, .9, .95, 1.0, 1.3, 1.05, 1.0, 1.1, 1.3];

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const pick = (r, pairs) => { let x = r(), c = 0; for (const [v, p] of pairs) { c += p; if (x < c) return v; } return pairs.at(-1)[0]; };
const pad = n => String(n).padStart(2, '0');

/** @returns {{code,name,type,category,letter_date,direction}[]} untuk `months` bulan terakhir sampai hari ini. */
export function generateDemoLetters(now = new Date(), months = 30, seed = 2026) {
  const r = rng(seed), out = []; let seq = 0;
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear(), m = d.getMonth();
    const lastDay = i === 0 ? now.getDate() : new Date(y, m + 1, 0).getDate();
    const trend = 1 + 0.012 * (months - 1 - i);
    const lambda = 26 * SEASON[m] * trend;
    // Aproksimasi Poisson: jumlah = lambda + noise normal (Box-Muller) * sqrt(lambda).
    const z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    let n = Math.max(3, Math.round(lambda + z * Math.sqrt(lambda)));
    if (i === 0) n = Math.max(1, Math.round(n * lastDay / new Date(y, m + 1, 0).getDate()));
    for (let k = 0; k < n; k++) {
      const type = pick(r, TYPES);
      const day = 1 + Math.floor(r() * lastDay);
      const names = NAMES[type];
      seq++;
      out.push({
        code: `DEMO/${String(seq).padStart(4, '0')}/${y}`,
        name: names[Math.floor(r() * names.length)],
        type,
        category: r() < (type === 'Laporan' ? 0.45 : 0.18) ? 'Penting' : 'Umum',
        letter_date: `${y}-${pad(m + 1)}-${pad(day)}`,
        direction: r() < 0.58 ? 'Masuk' : 'Keluar',
      });
    }
  }
  return out;
}
