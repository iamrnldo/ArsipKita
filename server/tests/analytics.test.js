import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  addMonths,
  buildMonthlySeries,
  detectSeriesAnomalies,
  forecastSeries,
  readColabForecast,
  seasonalNaiveForecast,
  simpleForecast,
} from '../src/services/analytics.service.js';
import { validateAnalyticsQuery } from '../src/controllers/analytics.controller.js';

test('buildMonthlySeries mengisi bulan kosong dengan 0 dan menandai bulan berjalan sebagai partial', () => {
  const rows = [
    { ym: '2026-09', direction: 'Masuk', n: 12 },
    { ym: '2026-09', direction: 'Keluar', n: 8 },
    { ym: '2026-11', direction: 'Masuk', n: 5 },
  ];
  const out = buildMonthlySeries(rows, '2026-11', 3);
  assert.equal(out.length, 3);
  assert.deepEqual(out[0], { month: '2026-09', masuk: 12, keluar: 8, total: 20, partial: false });
  assert.deepEqual(out[1], { month: '2026-10', masuk: 0, keluar: 0, total: 0, partial: false });
  assert.deepEqual(out[2], { month: '2026-11', masuk: 5, keluar: 0, total: 5, partial: true });
});

test('Controller analitik mengecualikan surat Rahasia di seluruh query SQL', () => {
  const controllerSrc = fs.readFileSync(new URL('../src/controllers/analytics.controller.js', import.meta.url), 'utf8');
  assert.match(controllerSrc, /const\s+PUBLIC\s*=\s*"category <> 'Rahasia'"/);
  const queryMatches = controllerSrc.match(/FROM letters WHERE \$\{PUBLIC\}/g) || [];
  assert.ok(queryMatches.length >= 4, 'Semua query ke tabel letters wajib memakai filter PUBLIC');
});

test('Interval prediksi tidak pernah negatif bahkan pada deret bervariasi ekstrem', () => {
  const volatile = [1, 40, 2, 35, 0, 50, 1, 45, 3, 42, 0, 48, 2, 39];
  const fc = simpleForecast(volatile, '2026-10', 6);
  assert.equal(fc.points.length, 6);
  for (const p of fc.points) {
    assert.ok(p.value >= 0, 'value harus >= 0');
    assert.ok(p.lower >= 0, 'lower harus >= 0');
    assert.ok(p.upper >= p.value, 'upper harus >= value');
  }

  const longVolatile = [...volatile, ...volatile];
  const sfc = seasonalNaiveForecast(longVolatile, '2026-10', 6);
  for (const p of sfc.points) {
    assert.ok(p.value >= 0);
    assert.ok(p.lower >= 0);
    assert.ok(p.upper >= p.value);
  }
});

test('Deteksi anomali mengembalikan status data_belum_cukup bila data < 13 bulan lengkap', () => {
  const shortSeries = Array.from({ length: 10 }, (_, i) => ({
    month: addMonths('2026-01', i),
    masuk: 20,
    keluar: 15,
    total: 35,
    partial: false,
  }));
  const res = detectSeriesAnomalies(shortSeries, 'masuk');
  assert.equal(res.status, 'data_belum_cukup');
  assert.deepEqual(res.items, []);
});

test('Deteksi anomali mendeteksi lonjakan (spike) dan penurunan (drop) tanpa kebocoran data masa depan', () => {
  const base = Array.from({ length: 24 }, (_, i) => ({
    month: addMonths('2025-01', i),
    masuk: 24 + (i % 3) - 1, // stabil di sekitar 23..25
    keluar: 18 + (i % 2),
    total: 42,
    partial: false,
  }));

  // Sisipkan lonjakan di t=15 dan penurunan tajam di t=18
  base[15].masuk = 60;
  base[18].masuk = 2;

  const res1 = detectSeriesAnomalies(base, 'masuk', 12);
  assert.equal(res1.status, 'ok');
  const spike = res1.items.find(x => x.month === base[15].month);
  const drop = res1.items.find(x => x.month === base[18].month);
  assert.ok(spike && spike.type === 'spike', 'Lonjakan di t=15 harus terdeteksi');
  assert.ok(['rendah', 'sedang', 'tinggi'].includes(spike.severity));
  assert.ok(drop && drop.type === 'drop', 'Penurunan di t=18 harus terdeteksi');

  // Uji tidak ada kebocoran data masa depan: ubah masa depan t=22 menjadi lonjakan ekstrem
  const alteredFuture = base.map((row, idx) => (idx === 22 ? { ...row, masuk: 999 } : { ...row }));
  const res2 = detectSeriesAnomalies(alteredFuture, 'masuk', 12);
  const spike2 = res2.items.find(x => x.month === base[15].month);
  assert.deepEqual(spike2, spike, 'Mengubah data masa depan (t=22) tidak boleh mengubah hasil deteksi pada t=15');
});

test('Deteksi anomali mengabaikan bulan berjalan yang bertanda partial=true', () => {
  const series = Array.from({ length: 16 }, (_, i) => ({
    month: addMonths('2025-01', i),
    masuk: 25,
    keluar: 20,
    total: 45,
    partial: i === 15, // bulan terakhir partial
  }));
  series[15].masuk = 500; // lonjakan di bulan partial
  const res = detectSeriesAnomalies(series, 'masuk', 12);
  assert.equal(res.latestCompleteMonth, series[14].month);
  assert.equal(res.items.some(x => x.month === series[15].month), false);
});

test('readColabForecast kompatibel mundur: file lama (total saja) tidak merusak seri masuk/keluar', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tebalo-fc-'));
  const legacyFile = path.join(tmpDir, 'forecast.json');
  fs.writeFileSync(
    legacyFile,
    JSON.stringify({
      generated_at: '2026-12-01',
      model: 'SARIMAX',
      series: 'total',
      metric: { name: 'MAPE', value: 11.4, test_months: 27 },
      forecast: [
        { month: '2026-12', value: 50, lower: 40, upper: 60 },
        { month: '2027-01', value: 55, lower: 44, upper: 66 },
        { month: '2027-02', value: 52, lower: 41, upper: 63 },
      ],
    })
  );

  const parsed = readColabForecast(legacyFile);
  assert.ok(parsed);
  assert.equal(parsed.method, 'SARIMAX');

  const history = Array.from({ length: 24 }, (_, i) => ({
    month: addMonths('2024-12', i),
    masuk: 20 + (i % 4),
    keluar: 16 + (i % 3),
    total: 36 + (i % 5),
    partial: false,
  }));

  const fcTotal = forecastSeries(history, 'total', 3, parsed, '2026-12');
  const fcMasuk = forecastSeries(history, 'masuk', 3, parsed, '2026-12');
  assert.equal(fcTotal.source, 'colab');
  assert.equal(fcTotal.method, 'SARIMAX');
  assert.equal(fcMasuk.source, 'app', 'Seri masuk harus jatuh ke fallback server bila file Colab lama hanya berisi total');
  assert.equal(fcMasuk.points.length, 3);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('validateAnalyticsQuery memvalidasi series dan horizon 1-6', () => {
  assert.deepEqual(validateAnalyticsQuery({}), { seriesKey: 'total', horizon: 3 });
  assert.deepEqual(validateAnalyticsQuery({ series: 'Masuk', horizon: '6' }), { seriesKey: 'masuk', horizon: 6 });
  assert.ok(validateAnalyticsQuery({ series: 'rahasia' }).error);
  assert.ok(validateAnalyticsQuery({ horizon: '0' }).error);
  assert.ok(validateAnalyticsQuery({ horizon: '7' }).error);
  assert.ok(validateAnalyticsQuery({ horizon: '3.5' }).error);
});
