import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Download, FlaskConical, LockKeyhole, RefreshCw, TrendingUp } from 'lucide-react';
import { api, downloadGet } from '../../services/api.js';
import '../../styles/analytics.css';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const MONTH_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const SERIES_LABELS = { total: 'Total (Masuk + Keluar)', masuk: 'Surat Masuk', keluar: 'Surat Keluar' };
const SEVERITY_LABELS = { tinggi: 'Tinggi', sedang: 'Sedang', rendah: 'Rendah' };
const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const short = ym => `${MON[Number(ym.slice(5, 7)) - 1]} ${ym.slice(2, 4)}`;
const long = ym => `${MONTH_LONG[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
const nowYm = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

function niceScale(max) {
  const raw = Math.max(max, 1) / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const top = Math.ceil(Math.max(max, 1) / step) * step;
  const ticks = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(v);
  return { top, ticks };
}

const topRound = (x, y, w, h, r = 4) => {
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};

const M = { l: 34, r: 8, t: 22, b: 34 };
const GAP = 2;

function TrendChart({ series, forecast, seriesKey, anomalyMap }) {
  const [hover, setHover] = useState(null);
  const [W, setW] = useState(760);
  const box = useRef(null);

  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(300, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const narrow = W < 520;
  const H = narrow ? 245 : 295;
  const PW = W - M.l - M.r;
  const PH = H - M.t - M.b;
  const cur = nowYm();

  const slots = useMemo(() => {
    const months = (narrow ? series.slice(-12) : series).map(s => ({
      month: s.month,
      actual: s,
      fc: null,
      anom: anomalyMap.get(s.month) || null,
    }));
    for (const p of forecast.points || []) {
      const hit = months.find(m => m.month === p.month);
      if (hit) hit.fc = p;
      else months.push({ month: p.month, actual: null, fc: p, anom: null });
    }
    return months;
  }, [series, forecast, narrow, anomalyMap]);

  const valForSlot = actual => {
    if (!actual) return 0;
    if (seriesKey === 'masuk') return actual.masuk ?? actual.value ?? 0;
    if (seriesKey === 'keluar') return actual.keluar ?? actual.value ?? 0;
    return actual.total ?? actual.value ?? 0;
  };

  const yMax = Math.max(
    1,
    ...slots.map(s => Math.max(valForSlot(s.actual), s.fc?.upper ?? s.fc?.value ?? 0))
  );
  const { top, ticks } = niceScale(yMax * 1.08);
  const slotW = PW / Math.max(slots.length, 1);
  const barW = Math.max(4, Math.min(20, slotW - 6));
  const x = i => M.l + i * slotW + (slotW - barW) / 2;
  const cx = i => M.l + i * slotW + slotW / 2;
  const y = v => M.t + PH - (v / top) * PH;
  const base = M.t + PH;

  const segs = s => {
    if (seriesKey === 'masuk') return [['Masuk', valForSlot(s), 'var(--an-s1)']].filter(r => r[1] > 0);
    if (seriesKey === 'keluar') return [['Keluar', valForSlot(s), 'var(--an-s2)']].filter(r => r[1] > 0);
    return [['Masuk', s.masuk ?? 0, 'var(--an-s1)'], ['Keluar', s.keluar ?? 0, 'var(--an-s2)']].filter(r => r[1] > 0);
  };

  const tip = hover != null ? slots[hover] : null;
  const edge = hover == null ? '' : hover < 4 ? 'left' : hover > slots.length - 5 ? 'right' : '';

  return (
    <div className="an-chart" ref={box} onPointerLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Grafik batang ${SERIES_LABELS[seriesKey]} per bulan, ${narrow ? 12 : series.length} bulan terakhir, ditambah prediksi ${(forecast.points || []).length} bulan.`}
      >
        {ticks.map(t => (
          <g key={t}>
            <line x1={M.l} x2={W - M.r} y1={y(t)} y2={y(t)} className="an-grid" />
            <text x={M.l - 6} y={y(t) + 3.5} textAnchor="end" className="an-tick">{t}</text>
          </g>
        ))}

        {slots.map((s, i) => {
          const isHover = hover === i;
          let acc = 0;
          const actualTotal = valForSlot(s.actual);
          const ay = y(actualTotal);
          return (
            <g key={s.month}>
              {isHover && <rect x={M.l + i * slotW} y={M.t} width={slotW} height={PH} className="an-hover-bg" />}
              {s.actual && (() => {
                const list = segs(s.actual);
                return list.map(([name, n, color], k) => {
                  const h = (n / top) * PH;
                  const yTop = base - acc - h;
                  const lastSeg = k === list.length - 1;
                  const drawH = k === 0 ? h : Math.max(h - GAP, 0.5);
                  acc += h;
                  if (lastSeg) return <path key={name} d={topRound(x(i), drawY(yTop), barW, drawH)} fill={color} />;
                  return <rect key={name} x={x(i)} y={yTop} width={barW} height={drawH} fill={color} />;
                });
              })()}
              {s.fc && (() => {
                const fy = y(s.fc.value);
                const fh = Math.max(0, base - fy);
                const w = s.actual ? barW + 6 : barW;
                const fx = s.actual ? x(i) - 3 : x(i);
                return (
                  <g>
                    <path d={topRound(fx, fy, w, fh)} className="an-fc-bar" />
                    {s.fc.lower != null && s.fc.upper != null && (
                      <g className="an-whisker">
                        <line x1={cx(i)} x2={cx(i)} y1={y(s.fc.upper)} y2={y(s.fc.lower)} />
                        <line x1={cx(i) - 3} x2={cx(i) + 3} y1={y(s.fc.upper)} y2={y(s.fc.upper)} />
                        <line x1={cx(i) - 3} x2={cx(i) + 3} y1={y(s.fc.lower)} y2={y(s.fc.lower)} />
                      </g>
                    )}
                  </g>
                );
              })()}
              {s.anom && (
                s.anom.type === 'spike' ? (
                  <polygon
                    points={`${cx(i)},${Math.max(8, ay - 13)} ${cx(i) - 5.5},${Math.max(17, ay - 4)} ${cx(i) + 5.5},${Math.max(17, ay - 4)}`}
                    className="an-anom-spike"
                  />
                ) : (
                  <polygon
                    points={`${cx(i)},${Math.max(17, ay - 4)} ${cx(i) - 5.5},${Math.max(8, ay - 13)} ${cx(i) + 5.5},${Math.max(8, ay - 13)}`}
                    className="an-anom-drop"
                  />
                )
              )}
              {i % (narrow ? 2 : 3) === 0 && <text x={cx(i)} y={H - 12} textAnchor="middle" className="an-tick">{short(s.month)}</text>}
              <rect
                x={M.l + i * slotW}
                y={M.t}
                width={slotW}
                height={PH + 20}
                fill="transparent"
                tabIndex={0}
                role="img"
                aria-label={`${long(s.month)}: ${s.actual ? `nilai ${actualTotal}` : ''}${s.fc ? ` prediksi ${s.fc.value}` : ''}${s.anom ? ` anomali ${s.anom.type}` : ''}`}
                onPointerEnter={() => setHover(i)}
                onPointerMove={() => setHover(i)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
              />
            </g>
          );
        })}
        <line x1={M.l} x2={W - M.r} y1={base} y2={base} className="an-axis" />
      </svg>

      {tip && (
        <div className={`an-tip ${edge}`} style={{ left: `${cx(hover)}px` }} role="status">
          <b>{long(tip.month)}</b>
          {tip.month === cur && tip.actual && <small>bulan berjalan (partial)</small>}
          {tip.actual && (
            <>
              {seriesKey === 'total' && (
                <>
                  <div className="an-tip-row"><i style={{ background: 'var(--an-s1)' }} /><span>Masuk</span><strong>{tip.actual.masuk}</strong></div>
                  <div className="an-tip-row"><i style={{ background: 'var(--an-s2)' }} /><span>Keluar</span><strong>{tip.actual.keluar}</strong></div>
                </>
              )}
              <div className="an-tip-row total">
                <span>{seriesKey === 'total' ? 'Total' : SERIES_LABELS[seriesKey]}</span>
                <strong>{valForSlot(tip.actual)}</strong>
              </div>
            </>
          )}
          {tip.fc && (
            <div className="an-tip-row fc">
              <i className="dash" />
              <span>Prediksi</span>
              <strong>{nf.format(tip.fc.value)}{tip.fc.lower != null ? ` (${nf.format(tip.fc.lower)}–${nf.format(tip.fc.upper)})` : ''}</strong>
            </div>
          )}
          {tip.anom && (
            <div className={`an-tip-anom ${tip.anom.type}`}>
              {tip.anom.type === 'spike' ? '▲ Lonjakan' : '▼ Penurunan'} · {SEVERITY_LABELS[tip.anom.severity] || tip.anom.severity}
              {' '}(batas {nf.format(tip.anom.lower)}–{nf.format(tip.anom.upper)})
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function drawY(yTop) {
  return yTop;
}

function HBars({ rows, empty }) {
  if (!rows.length) return <p className="an-muted">{empty}</p>;
  const max = Math.max(...rows.map(r => r.n));
  const total = rows.reduce((s, r) => s + r.n, 0);
  return (
    <div className="an-hbars">
      {rows.map(r => (
        <div className="an-hrow" key={r.label} tabIndex={0} title={`${r.label}: ${r.n} surat (${Math.round((r.n / total) * 100)}%)`}>
          <span className="an-hlabel">{r.label}</span>
          <span className="an-htrack"><span className="an-hbar" style={{ width: `${Math.max((r.n / max) * 100, 2)}%` }} /></span>
          <span className="an-hval">{r.n}<small>{Math.round((r.n / total) * 100)}%</small></span>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage({ user, onLogin, onNotice }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [seriesKey, setSeriesKey] = useState('total');
  const [horizon, setHorizon] = useState(3);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    setLoading(true);
    setError('');
    api(`/analytics/summary?series=${encodeURIComponent(seriesKey)}&horizon=${horizon}`)
      .then(r => { if (alive) setData(r); })
      .catch(e => { if (alive) setError(e.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [user, reload, seriesKey, horizon]);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await downloadGet('/analytics/export.csv', 'surat_desa_tebalo.csv');
      onNotice?.('Data CSV diunduh. Unggah ke notebook Colab.');
    } catch (e) {
      onNotice?.(e.message);
    } finally {
      setExporting(false);
    }
  };

  const activeAnomBlock = data?.anomalies?.bySeries?.[seriesKey] || data?.anomalies || { status: 'data_belum_cukup', items: [] };
  const anomalyItems = activeAnomBlock.items || [];
  const anomalyMap = useMemo(() => new Map(anomalyItems.map(a => [a.month, a])), [anomalyItems]);

  if (!user) {
    return (
      <div className="secondary-content an-root">
        <div className="eyebrow"><LockKeyhole size={13} /> ANALITIK TERBATAS</div>
        <h1>Analitik<span>.</span></h1>
        <div className="panel empty-page">
          <div className="empty-art"><TrendingUp size={25} /></div>
          <h2>Masuk untuk melihat analitik</h2>
          <p>Grafik tren, prediksi multi-seri, dan deteksi anomali hanya untuk petugas terdaftar.</p>
          <button className="primary-btn" onClick={onLogin}>Masuk</button>
        </div>
      </div>
    );
  }

  const series = data?.series?.slice(-24) || [];
  // Kompatibel mundur: pakai series_forecasts jika tersedia dari backend baru, atau fallback ke data.forecast
  const activeSeriesFc = data?.series_forecasts?.[seriesKey]?.forecast;
  const fc = activeSeriesFc || data?.forecast || { source: 'app', method: 'Perkiraan sederhana', points: [] };
  const kpi = data?.kpi;
  const cur = nowYm();

  const activeModelMeta = data?.model_info?.models?.[seriesKey];

  const valOf = row => {
    if (seriesKey === 'masuk') return row.masuk;
    if (seriesKey === 'keluar') return row.keluar;
    return row.total;
  };

  return (
    <div className="secondary-content an-root">
      <div className="eyebrow"><TrendingUp size={13} /> ANALITIK SURAT MULTI-SERI</div>
      <div className="an-head">
        <div>
          <h1>
            Analitik Surat<span>.</span>
            {data?.isDemoData && <span className="an-demo-pill">Data demo (sintetis)</span>}
          </h1>
          <p>Tren, komposisi, prediksi per seri (Masuk/Keluar/Total), dan deteksi anomali lonjakan. Surat Rahasia tidak diikutsertakan.</p>
        </div>
        <div className="an-actions">
          <button className="secondary-btn an-btn" onClick={() => setReload(x => x + 1)} disabled={loading}>
            <RefreshCw size={14} className={loading ? 'an-spin' : ''} /> Muat ulang
          </button>
          {user.role === 'admin' && (
            <button className="secondary-btn an-btn" onClick={exportCsv} disabled={exporting}>
              <Download size={14} /> {exporting ? 'Menyiapkan…' : 'Unduh data untuk Colab'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}
      {!data && loading && <div className="panel an-muted">Memuat analitik…</div>}

      {data && (
        <div className={loading ? 'an-reloading' : ''}>
          <div className="an-controls">
            <div className="an-tabs" role="tablist" aria-label="Pilih seri surat">
              {[['total', 'Total'], ['masuk', 'Masuk'], ['keluar', 'Keluar']].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={seriesKey === key}
                  className={`an-tab ${seriesKey === key ? 'active' : ''}`}
                  onClick={() => setSeriesKey(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="an-horizon">
              <span>Horizon prediksi:</span>
              <select value={horizon} onChange={e => setHorizon(Number(e.target.value))} aria-label="Horizon prediksi">
                {[1, 2, 3, 4, 5, 6].map(h => <option key={h} value={h}>{h} bulan ke depan</option>)}
              </select>
            </label>
          </div>

          <div className="an-kpis">
            <div className="an-kpi"><small>Total surat diarsipkan</small><b>{nf.format(kpi.total)}</b><span>tidak termasuk Rahasia</span></div>
            <div className="an-kpi"><small>Bulan ini (berjalan)</small><b>{kpi.thisMonth}</b><span>bulan lalu: {kpi.lastMonth}</span></div>
            <div className="an-kpi"><small>Rata-rata per bulan</small><b>{nf.format(kpi.avgPerMonth)}</b><span>12 bulan lengkap terakhir</span></div>
            <div className="an-kpi"><small>Bulan tersibuk (24 bln)</small><b>{kpi.busiest ? short(kpi.busiest.month) : '—'}</b><span>{kpi.busiest ? `${kpi.busiest.total} surat` : 'belum ada data'}</span></div>
          </div>

          {kpi.total === 0 ? (
            <div className="panel an-panel an-empty">
              <h2>Belum ada data surat</h2>
              <p>Grafik akan terisi setelah surat non-Rahasia dicatat ke dalam sistem.</p>
            </div>
          ) : (
            <>
              <section className="panel an-panel">
                <div className="panel-heading">
                  <div>
                    <div className="section-overline">TREN BULANAN &amp; ANOMALI</div>
                    <h2>{SERIES_LABELS[seriesKey]} per bulan</h2>
                  </div>
                </div>
                <div className="an-legend" aria-label="Legenda">
                  {seriesKey !== 'keluar' && <span><i style={{ background: 'var(--an-s1)' }} /> Masuk</span>}
                  {seriesKey !== 'masuk' && <span><i style={{ background: 'var(--an-s2)' }} /> Keluar</span>}
                  <span><i className="dash" /> Prediksi &amp; rentang 80%</span>
                  <span><i className="spike-dot" /> Lonjakan (di atas batas)</span>
                  <span><i className="drop-dot" /> Penurunan (di bawah batas)</span>
                </div>
                <TrendChart series={series} forecast={fc} seriesKey={seriesKey} anomalyMap={anomalyMap} />
                <details className="an-table">
                  <summary>Lihat data sebagai tabel</summary>
                  <div className="an-table-wrap">
                    <table>
                      <thead>
                        <tr><th>Bulan</th><th>Masuk</th><th>Keluar</th><th>Total</th><th>Prediksi</th></tr>
                      </thead>
                      <tbody>
                        {[...series].reverse().map(s => {
                          const p = (fc.points || []).find(q => q.month === s.month);
                          return (
                            <tr key={s.month}>
                              <td>{long(s.month)}{s.month === cur ? ' (berjalan)' : ''}</td>
                              <td>{s.masuk}</td>
                              <td>{s.keluar}</td>
                              <td>{s.total}</td>
                              <td>{p ? nf.format(p.value) : ''}</td>
                            </tr>
                          );
                        })}
                        {(fc.points || []).filter(p => !series.some(s => s.month === p.month)).map(p => (
                          <tr key={p.month} className="an-fc-row">
                            <td>{long(p.month)}</td><td /><td /><td /><td>{nf.format(p.value)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>

              <section className="panel an-panel">
                <div className="panel-heading">
                  <div>
                    <div className="section-overline">PREDIKSI MULTI-SERI</div>
                    <h2>{horizon} bulan ke depan — {SERIES_LABELS[seriesKey]}</h2>
                  </div>
                  <span className={`an-badge ${fc.source === 'colab' ? 'colab' : ''}`}>
                    {fc.source === 'colab' ? <><FlaskConical size={12} /> Model Colab</> : 'Perkiraan server'}
                  </span>
                </div>

                {fc.status === 'data_belum_cukup' || !(fc.points || []).length ? (
                  <p className="an-muted">Data belum cukup (minimal 3 bulan berisi surat non-Rahasia) untuk membuat perkiraan.</p>
                ) : (
                  <div className="an-fc-grid">
                    {fc.points.map(p => (
                      <div className="an-fc-card" key={p.month}>
                        <small>{long(p.month)}</small>
                        <b>{nf.format(p.value)}</b>
                        <span>{p.lower != null ? `rentang 80%: ${nf.format(p.lower)}–${nf.format(p.upper)}` : 'surat'}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="an-model-card">
                  <div>
                    <strong>Sumber model: {fc.source === 'colab' ? 'Model Colab (forecast.json)' : 'Perkiraan server (otomatis dari database)'}</strong>
                    <small>
                      Metode aktif ({SERIES_LABELS[seriesKey]}): <b>{fc.method}</b>
                      {fc.metric ? ` · ${fc.metric.name} ${nf.format(fc.metric.value)}` : ''}
                      {fc.generatedAt ? ` · dibuat ${fc.generatedAt}` : ''}
                    </small>
                  </div>
                  <div>
                    {activeModelMeta?.comparison && (
                      <small>
                        Backtest RMSE: Rumus aplikasi <b>{activeModelMeta.comparison.simpleRmse ?? '—'}</b>
                        {' · '}Pembanding musiman <b>{activeModelMeta.comparison.seasonalRmse ?? '—'}</b>
                      </small>
                    )}
                    {data?.model_info?.demoForecast && <small>Mode DEMO_FORECAST=1 aktif (membaca folder demo).</small>}
                  </div>
                </div>
              </section>

              <section className="panel an-panel">
                <div className="panel-heading">
                  <div>
                    <div className="section-overline">DETEKSI ANOMALI (1-LANGKAH KE DEPAN)</div>
                    <h2>Bulan Anomali — {SERIES_LABELS[seriesKey]}</h2>
                  </div>
                  {activeAnomBlock.status === 'ok' && (
                    <span className="an-badge">
                      <AlertTriangle size={12} /> {anomalyItems.length} bulan terdeteksi
                    </span>
                  )}
                </div>

                {activeAnomBlock.status === 'data_belum_cukup' ? (
                  <p className="an-muted">
                    {activeAnomBlock.message || 'Data belum cukup (minimal 13 bulan lengkap) untuk menjalankan deteksi anomali.'}
                  </p>
                ) : anomalyItems.length === 0 ? (
                  <p className="an-muted">Tidak ada lonjakan atau penurunan di luar rentang normal 80% pada riwayat bulan lengkap.</p>
                ) : (
                  <div className="an-table-wrap">
                    <table className="an-anom-table">
                      <thead>
                        <tr>
                          <th>Bulan</th>
                          <th>Jenis</th>
                          <th>Aktual</th>
                          <th>Rentang Normal (~80%)</th>
                          <th>Keparahan</th>
                          <th>Selisih</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...anomalyItems].reverse().map(item => (
                          <tr key={`${item.month}-${item.series}`}>
                            <td>{long(item.month)}</td>
                            <td>
                              <span className={`an-pill ${item.type}`}>
                                {item.type === 'spike' ? '▲ Lonjakan' : '▼ Penurunan'}
                              </span>
                            </td>
                            <td><b>{item.actual}</b></td>
                            <td>{nf.format(item.expected)} ({nf.format(item.lower)}–{nf.format(item.upper)})</td>
                            <td>
                              <span className={`an-pill sev-${item.severity}`}>
                                {SEVERITY_LABELS[item.severity] || item.severity}
                              </span>
                            </td>
                            <td>{item.deviationPct != null ? `${item.deviationPct > 0 ? '+' : ''}${item.deviationPct}%` : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              <div className="an-two">
                <section className="panel an-panel"><div className="section-overline">KOMPOSISI</div><h2>Jenis surat</h2><HBars rows={data.byType} empty="Belum ada data." /></section>
                <section className="panel an-panel"><div className="section-overline">KOMPOSISI</div><h2>Kategori surat</h2><HBars rows={data.byCategory} empty="Belum ada data." /></section>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
