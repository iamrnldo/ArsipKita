// Fungsi murni untuk analitik surat: deret bulanan per arah, perkiraan multi-seri, deteksi anomali, dan pembaca hasil model Colab.
import fs from 'node:fs';
import path from 'node:path';

export const VALID_SERIES = ['masuk', 'keluar', 'total'];
export const MIN_HORIZON = 1;
export const MAX_HORIZON = 6;
export const DEFAULT_HORIZON = 3;
const Z_80 = 1.28;

const pad = n => String(n).padStart(2, '0');
export const ymOf = (y, m0) => `${y}-${pad(m0 + 1)}`; // m0 = 0..11
export function addMonths(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + delta;
  return ymOf(Math.floor(t / 12), ((t % 12) + 12) % 12);
}
export const currentYm = (now = new Date()) => ymOf(now.getFullYear(), now.getMonth());
const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * rows: [{ym,direction,n}] -> deret berurutan untuk `count` bulan yang berakhir di `endYm` (bulan kosong = 0).
 * Bulan berjalan (`endYm`) ditandai `partial: true` agar tidak dipakai melatih model atau menilai anomali.
 */
export function buildMonthlySeries(rows, endYm, count) {
  const map = new Map();
  for (const r of rows) {
    const e = map.get(r.ym) || { masuk: 0, keluar: 0 };
    if (r.direction === 'Masuk') e.masuk += num(r.n);
    else if (r.direction === 'Keluar') e.keluar += num(r.n);
    map.set(r.ym, e);
  }
  const out = [];
  for (let i = count - 1; i >= 0; i--) {
    const ym = addMonths(endYm, -i);
    const e = map.get(ym) || { masuk: 0, keluar: 0 };
    out.push({
      month: ym,
      masuk: e.masuk,
      keluar: e.keluar,
      total: e.masuk + e.keluar,
      partial: ym === endYm,
    });
  }
  return out;
}

const mean = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
const sd = a => {
  if (a.length <= 1) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map(x => (x - m) ** 2)));
};

/**
 * Perkiraan sederhana (cadangan bila model Colab belum dipasang).
 * < 24 bulan : rata-rata 12 bulan terakhir (atau semua data bila kurang dari 12 bulan).
 * >= 24 bulan: 0,5 x rata-rata 3 bulan terakhir + 0,5 x (level 12 bulan x indeks musiman bulan target).
 */
export function simpleForecast(totals, lastYm, horizon = 3) {
  const t = totals.map(num);
  if (t.filter(x => x > 0).length < 3) return { method: 'Belum cukup data', points: [] };
  const n = t.length;
  const lvl12 = mean(t.slice(-12));
  const band = Z_80 * sd(t.slice(-6));
  let values;
  let method;
  if (n < 24) {
    values = Array(horizon).fill(lvl12);
    method = n < 12 ? 'Rata-rata bulan terakhir' : 'Rata-rata 12 bulan terakhir';
  } else {
    const k = Math.floor(n / 12) * 12;
    const start = n - k;
    const years = k / 12;
    const idx = Array.from({ length: 12 }, (_, j) =>
      mean(
        Array.from({ length: years }, (_, yr) => {
          const block = t.slice(start + 12 * yr, start + 12 * yr + 12);
          const m = mean(block);
          return m > 0 ? block[j] / m : 1;
        })
      )
    );
    const ma3 = mean(t.slice(-3));
    values = Array.from({ length: horizon }, (_, i) => 0.5 * ma3 + 0.5 * lvl12 * idx[i % 12]);
    method = 'Campuran rata-rata 3 bulan & pola musiman';
  }
  const points = values.map((v, i) => {
    const value = Math.max(0, v);
    return {
      month: addMonths(lastYm, i + 1),
      value: Math.round(value * 10) / 10,
      lower: Math.max(0, Math.round((value - band) * 10) / 10),
      upper: Math.max(Math.round(value * 10) / 10, Math.round((value + band) * 10) / 10),
    };
  });
  return { method, points };
}

/** Pembanding musiman (Seasonal Naive t-12) ketika data >= 24 bulan. */
export function seasonalNaiveForecast(totals, lastYm, horizon = 3) {
  const t = totals.map(num);
  if (t.length < 24) return { method: 'Belum cukup data musiman', points: [] };
  const diffs12 = [];
  for (let i = 12; i < t.length; i++) diffs12.push(t[i] - t[i - 12]);
  const band = Z_80 * sd(diffs12);
  const points = Array.from({ length: horizon }, (_, i) => {
    const raw = t[t.length - 12 + (i % 12)] ?? 0;
    const value = Math.max(0, raw);
    return {
      month: addMonths(lastYm, i + 1),
      value: Math.round(value * 10) / 10,
      lower: Math.max(0, Math.round((value - band) * 10) / 10),
      upper: Math.max(Math.round(value * 10) / 10, Math.round((value + band) * 10) / 10),
    };
  });
  return { method: 'Musiman tahunan (t-12)', points };
}

function backtestRmse(values, months, fn, folds = 4) {
  if (values.length < 18) return Infinity;
  const maxFolds = Math.min(folds, values.length - 13);
  if (maxFolds < 1) return Infinity;
  let sqErr = 0;
  let count = 0;
  for (let f = 0; f < maxFolds; f++) {
    const cut = values.length - 1 - (maxFolds - 1 - f);
    const pred = fn(values.slice(0, cut), months[cut - 1], 1);
    const p = pred?.points?.[0]?.value;
    if (Number.isFinite(p)) {
      sqErr += (values[cut] - p) ** 2;
      count += 1;
    }
  }
  return count > 0 ? Math.sqrt(sqErr / count) : Infinity;
}

function normalizePoints(rawPoints, horizon) {
  return (Array.isArray(rawPoints) ? rawPoints : [])
    .filter(p => /^\d{4}-\d{2}$/.test(p?.month) && Number.isFinite(Number(p.value)))
    .slice(0, horizon || 12)
    .map(p => {
      const val = Math.max(0, num(p.value));
      const low = p.lower != null && Number.isFinite(Number(p.lower)) ? Math.max(0, num(p.lower)) : null;
      const up = p.upper != null && Number.isFinite(Number(p.upper)) ? Math.max(val, num(p.upper)) : null;
      return { month: p.month, value: val, lower: low, upper: up };
    });
}

/**
 * Baca & validasi forecast.json (hasil Colab/demo). Kompatibel mundur:
 * - File lama hanya memiliki `forecast[]` (total) -> dikembalikan untuk `total`, seri lain memakai fallback.
 * - File baru dapat memiliki `series_forecasts: { masuk, keluar, total }`.
 * - Lokasi demo terpisah (`data/demo/forecast.json`) hanya dipakai bila `DEMO_FORECAST=1`.
 */
export function readColabForecast(file) {
  const target =
    file ||
    process.env.FORECAST_FILE ||
    (process.env.DEMO_FORECAST === '1'
      ? path.join('data', 'demo', 'forecast.json')
      : path.join('data', 'forecast.json'));
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(path.resolve(target), 'utf8'));
  } catch {
    return null;
  }

  const basePoints = normalizePoints(raw?.forecast, 12);
  const seriesMap = {};
  const rawSeries = String(raw?.series || 'total').toLowerCase();
  if (basePoints.length && VALID_SERIES.includes(rawSeries)) {
    seriesMap[rawSeries] = {
      method: String(raw.model || 'Model Colab').slice(0, 80),
      generatedAt: String(raw.generated_at || '').slice(0, 10),
      metric:
        raw.metric && Number.isFinite(Number(raw.metric.value))
          ? { name: String(raw.metric.name || 'MAPE').slice(0, 20), value: num(raw.metric.value), testMonths: num(raw.metric.test_months) }
          : null,
      points: basePoints,
    };
  }

  if (raw?.series_forecasts && typeof raw.series_forecasts === 'object') {
    for (const key of VALID_SERIES) {
      const entry = raw.series_forecasts[key];
      const pts = normalizePoints(entry?.forecast, 12);
      if (pts.length) {
        seriesMap[key] = {
          method: String(entry.model || raw.model || 'Model Colab').slice(0, 80),
          generatedAt: String(entry.generated_at || raw.generated_at || '').slice(0, 10),
          metric:
            entry.metric && Number.isFinite(Number(entry.metric.value))
              ? { name: String(entry.metric.name || 'RMSE').slice(0, 20), value: num(entry.metric.value), testMonths: num(entry.metric.test_months) }
              : null,
          points: pts,
        };
      }
    }
  }

  const totalOrFirst = seriesMap.total || seriesMap.masuk || seriesMap.keluar;
  if (!totalOrFirst) return null;

  return {
    method: totalOrFirst.method,
    generatedAt: totalOrFirst.generatedAt,
    metric: totalOrFirst.metric,
    points: totalOrFirst.points,
    bySeries: seriesMap,
  };
}

/**
 * Prediksi satu seri (`masuk` | `keluar` | `total`) dengan prioritas:
 * 1) `colabForecast` jika kompatibel & belum kedaluwarsa & mencukupi horizon,
 * 2) fallback server (`simpleForecast` + pembanding musiman bila data >= 24 bulan).
 */
export function forecastSeries(historySeries, seriesKey, horizon = DEFAULT_HORIZON, colabRaw = null, endYm = currentYm()) {
  const h = Math.min(MAX_HORIZON, Math.max(MIN_HORIZON, Number(horizon) || DEFAULT_HORIZON));
  const values = historySeries.map(p => num(p[seriesKey]));
  const months = historySeries.map(p => p.month);
  const lastYm = months.at(-1);

  const colabEntry = colabRaw?.bySeries?.[seriesKey] || (seriesKey === 'total' && colabRaw?.points ? colabRaw : null);
  const colabValidPoints = colabEntry ? colabEntry.points.filter(p => p.month >= endYm).slice(0, h) : [];
  const colabExpired = Boolean(colabEntry && colabEntry.points.length > 0 && colabValidPoints.length === 0);

  if (colabValidPoints.length >= h) {
    return {
      status: 'ok',
      source: 'colab',
      colabExpired: false,
      method: colabEntry.method,
      generatedAt: colabEntry.generatedAt || null,
      metric: colabEntry.metric || null,
      points: colabValidPoints,
    };
  }

  if (!lastYm || values.filter(x => x > 0).length < 3) {
    return {
      status: 'data_belum_cukup',
      source: 'app',
      colabExpired,
      method: 'Belum cukup data',
      generatedAt: null,
      metric: null,
      points: [],
    };
  }

  const simple = simpleForecast(values, lastYm, h);
  let chosen = simple;
  let comparison = null;

  if (values.length >= 24) {
    const seasonal = seasonalNaiveForecast(values, lastYm, h);
    const rmseSimple = backtestRmse(values, months, simpleForecast);
    const rmseSeasonal = backtestRmse(values, months, seasonalNaiveForecast);
    comparison = {
      simpleRmse: Number.isFinite(rmseSimple) ? Math.round(rmseSimple * 100) / 100 : null,
      seasonalRmse: Number.isFinite(rmseSeasonal) ? Math.round(rmseSeasonal * 100) / 100 : null,
    };
    if (Number.isFinite(rmseSeasonal) && rmseSeasonal < rmseSimple && seasonal.points.length === h) {
      chosen = seasonal;
    }
  }

  return {
    status: 'ok',
    source: 'app',
    colabExpired,
    method: chosen.method,
    generatedAt: null,
    metric: null,
    comparison,
    points: chosen.points,
  };
}

/**
 * Deteksi anomali 1-langkah ke depan (tanpa melihat data masa depan):
 * - Untuk setiap bulan lengkap t >= minTrain, latih hanya pada `values.slice(0, t)`
 * - Lonjakan ('spike') bila aktual > upper_80; Penurunan ('drop') bila aktual < lower_80
 * - Mengembalikan status 'data_belum_cukup' jika panjang bulan lengkap < minTrain + 1.
 */
export function detectSeriesAnomalies(historySeries, seriesKey, minTrain = 12) {
  const complete = historySeries.filter(p => !p.partial);
  const nonZeroCount = complete.filter(p => num(p[seriesKey]) > 0).length;

  if (complete.length < minTrain + 1 || nonZeroCount < 6) {
    return {
      status: 'data_belum_cukup',
      series: seriesKey,
      message: `Minimal ${minTrain + 1} bulan lengkap dengan riwayat aktif diperlukan untuk deteksi anomali.`,
      items: [],
      latestCompleteMonth: complete.at(-1)?.month || null,
      latestAnomaly: null,
    };
  }

  const values = complete.map(p => num(p[seriesKey]));
  const items = [];

  for (let t = minTrain; t < complete.length; t++) {
    const past = values.slice(0, t);
    const prevYm = complete[t - 1].month;
    const fc = simpleForecast(past, prevYm, 1);
    const pt = fc.points[0];
    if (!pt) continue;

    const actual = values[t];
    const expected = pt.value;
    const lower = pt.lower;
    const upper = pt.upper;
    const sigma = Math.max((upper - expected) / Z_80, 1);
    const zScore = (actual - expected) / sigma;

    let type = null;
    if (actual > upper) type = 'spike';
    else if (actual < lower) type = 'drop';

    if (type) {
      const absZ = Math.abs(zScore);
      const severity = absZ >= 2.5 ? 'tinggi' : absZ >= 1.8 ? 'sedang' : 'rendah';
      const deviationPct = expected > 0 ? Math.round(((actual - expected) / expected) * 1000) / 10 : null;
      items.push({
        month: complete[t].month,
        series: seriesKey,
        actual,
        expected,
        lower,
        upper,
        type,
        severity,
        zScore: Math.round(zScore * 100) / 100,
        deviationPct,
      });
    }
  }

  const latestCompleteMonth = complete.at(-1)?.month || null;
  const latestAnomaly = items.find(it => it.month === latestCompleteMonth) || null;

  return {
    status: 'ok',
    series: seriesKey,
    items,
    latestCompleteMonth,
    latestAnomaly,
  };
}

export const csvCell = v => {
  const s = String(v ?? '');
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
