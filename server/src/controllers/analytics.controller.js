import { pool } from '../config/database.js';
import {
  buildMonthlySeries,
  csvCell,
  currentYm,
  DEFAULT_HORIZON,
  detectSeriesAnomalies,
  forecastSeries,
  MAX_HORIZON,
  MIN_HORIZON,
  readColabForecast,
  VALID_SERIES,
} from '../services/analytics.service.js';

const MONTHS = 36; // jendela data; klien menampilkan 24 bulan terakhir. >= 24 bulan lengkap dibutuhkan untuk pola musiman.
// Surat Rahasia tidak pernah ikut analitik (sama seperti dashboard utama).
const PUBLIC = "category <> 'Rahasia'";
const CACHE_TTL_MS = 15_000;
const summaryCache = new Map();

export function clearAnalyticsCache() {
  summaryCache.clear();
}

export function validateAnalyticsQuery(query = {}) {
  const rawSeries = query.series === undefined ? 'total' : String(query.series).trim().toLowerCase();
  if (!VALID_SERIES.includes(rawSeries)) {
    return { error: "Parameter 'series' harus bernilai 'masuk', 'keluar', atau 'total'." };
  }

  let horizon = DEFAULT_HORIZON;
  if (query.horizon !== undefined && query.horizon !== '') {
    const parsed = Number(query.horizon);
    if (!Number.isInteger(parsed) || parsed < MIN_HORIZON || parsed > MAX_HORIZON) {
      return { error: `Parameter 'horizon' harus bilangan bulat antara ${MIN_HORIZON} sampai ${MAX_HORIZON}.` };
    }
    horizon = parsed;
  }

  return { seriesKey: rawSeries, horizon };
}

/** GET /api/v1/analytics/summary */
export async function summary(req, res) {
  const { error, seriesKey, horizon } = validateAnalyticsQuery(req.query);
  if (error) return res.status(400).json({ error });

  const endYm = currentYm();
  const {
    rows: [sig],
  } = await pool.query(`SELECT COUNT(*) AS n, COALESCE(MAX(created_at), '') AS latest FROM letters WHERE ${PUBLIC}`);

  const cacheKey = `${seriesKey}:${horizon}:${endYm}:${sig?.n ?? 0}:${sig?.latest ?? ''}:${process.env.DEMO_FORECAST || '0'}`;
  const cached = summaryCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return res.json(cached.payload);
  }

  const [{ rows: monthRows }, { rows: typeRows }, { rows: catRows }, { rows: demoRows }] = await Promise.all([
    pool.query(
      `SELECT DATE_FORMAT(letter_date,'%Y-%m') AS ym, direction, COUNT(*) AS n FROM letters WHERE ${PUBLIC} AND letter_date >= DATE_SUB(CURDATE(), INTERVAL 48 MONTH) GROUP BY ym, direction ORDER BY ym`
    ),
    pool.query(`SELECT type AS label, COUNT(*) AS n FROM letters WHERE ${PUBLIC} GROUP BY type ORDER BY n DESC`),
    pool.query(`SELECT category AS label, COUNT(*) AS n FROM letters WHERE ${PUBLIC} GROUP BY category ORDER BY n DESC`),
    pool.query(`SELECT COUNT(*) AS n FROM letters WHERE ${PUBLIC} AND (code LIKE 'DEMO-%' OR code LIKE 'DEMO/%')`),
  ]);

  const fullWindowMonths = Math.max(MONTHS, Math.min(48, monthRows.length ? 48 : MONTHS));
  const fullSeries = buildMonthlySeries(monthRows, endYm, fullWindowMonths);
  const series = fullSeries.slice(-MONTHS); // kompatibilitas lama: 36 bulan terakhir
  const totals = series.map(s => s.total);
  const thisMonth = totals.at(-1) || 0;
  const lastMonth = totals.at(-2) || 0;
  const allTotal = typeRows.reduce((s, r) => s + Number(r.n), 0);
  const last12 = series.slice(-13, -1); // 12 bulan lengkap terakhir (bulan berjalan belum lengkap)
  const busiest = series.slice(-24).reduce((b, x) => (x.total > b.total ? x : b), series.at(-1));

  // Bulan berjalan (partial) tidak pernah dipakai melatih model atau menilai anomali.
  const historyComplete = fullSeries.filter(s => !s.partial);
  const colabRaw = readColabForecast();

  const fcMasuk = forecastSeries(historyComplete, 'masuk', horizon, colabRaw, endYm);
  const fcKeluar = forecastSeries(historyComplete, 'keluar', horizon, colabRaw, endYm);
  const fcTotal = forecastSeries(historyComplete, 'total', horizon, colabRaw, endYm);

  const seriesForecasts = {
    masuk: {
      history: series.map(s => ({ month: s.month, value: s.masuk, partial: s.partial })),
      forecast: fcMasuk,
    },
    keluar: {
      history: series.map(s => ({ month: s.month, value: s.keluar, partial: s.partial })),
      forecast: fcKeluar,
    },
    total: {
      history: series.map(s => ({ month: s.month, value: s.total, partial: s.partial })),
      forecast: fcTotal,
    },
  };

  const activeForecast = seriesForecasts[seriesKey].forecast;

  // Deteksi anomali 1-langkah ke depan per seri (tanpa data masa depan)
  const anomMasuk = detectSeriesAnomalies(historyComplete, 'masuk');
  const anomKeluar = detectSeriesAnomalies(historyComplete, 'keluar');
  const anomTotal = detectSeriesAnomalies(historyComplete, 'total');

  const anomaliesBySeries = {
    masuk: anomMasuk,
    keluar: anomKeluar,
    total: anomTotal,
  };
  const activeAnom = anomaliesBySeries[seriesKey];
  const latestAlerts = ['masuk', 'keluar', 'total']
    .map(k => anomaliesBySeries[k].latestAnomaly)
    .filter(Boolean);

  // Prioritaskan lonjakan (spike) terbaru pada bulan lengkap terakhir untuk banner/notifikasi Dashboard.
  const latestSpike =
    latestAlerts.find(a => a.type === 'spike' && a.series === 'total') ||
    latestAlerts.find(a => a.type === 'spike') ||
    null;

  const isDemoData = Number(demoRows?.[0]?.n || 0) > 0;

  const payload = {
    generatedAt: new Date().toISOString(),
    kpi: {
      total: allTotal,
      thisMonth,
      lastMonth,
      avgPerMonth: Math.round((last12.reduce((s, x) => s + x.total, 0) / 12) * 10) / 10,
      busiest: busiest?.total ? { month: busiest.month, total: busiest.total } : null,
    },
    // Field lama dipertahankan untuk kompatibilitas mundur:
    series,
    byType: typeRows.map(r => ({ label: r.label, n: Number(r.n) })),
    byCategory: catRows.map(r => ({ label: r.label, n: Number(r.n) })),
    forecast: activeForecast,
    // Field baru (aditif):
    selectedSeries: seriesKey,
    horizon,
    isDemoData,
    series_forecasts: seriesForecasts,
    anomalies: {
      status: activeAnom.status,
      message: activeAnom.message || null,
      latestCompleteMonth: activeAnom.latestCompleteMonth,
      latestAlert: latestSpike,
      items: activeAnom.items,
      bySeries: anomaliesBySeries,
    },
    model_info: {
      activeSeries: seriesKey,
      source: activeForecast.source,
      method: activeForecast.method,
      demoForecast: process.env.DEMO_FORECAST === '1',
      models: {
        masuk: { source: fcMasuk.source, method: fcMasuk.method, comparison: fcMasuk.comparison || null },
        keluar: { source: fcKeluar.source, method: fcKeluar.method, comparison: fcKeluar.comparison || null },
        total: { source: fcTotal.source, method: fcTotal.method, comparison: fcTotal.comparison || null },
      },
    },
  };

  if (summaryCache.size >= 30) summaryCache.clear();
  summaryCache.set(cacheKey, { ts: Date.now(), payload });

  return res.json(payload);
}

/** GET /api/v1/analytics/export.csv — data teranonimkan (tanpa nama/kode surat) untuk dianalisis di Google Colab. Admin saja. */
export async function exportCsv(req, res) {
  const { rows } = await pool.query(
    `SELECT DATE_FORMAT(letter_date,'%Y-%m-%d') AS letter_date, direction, type, category FROM letters WHERE ${PUBLIC} ORDER BY letter_date`
  );
  const lines = [
    'letter_date,direction,type,category',
    ...rows.map(r => [r.letter_date, r.direction, r.type, r.category].map(csvCell).join(',')),
  ];
  await pool
    .query('INSERT INTO audit_logs(actor_id,action,entity_type,ip_address) VALUES($1,$2,$3,$4)', [
      req.user.sub,
      'export_analytics',
      'letter',
      req.ip,
    ])
    .catch(() => {});
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="surat_desa_tebalo.csv"');
  res.send(lines.join('\n') + '\n');
}
