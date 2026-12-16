"""Generate semua artifacts: perbandingan model, forecast JSON, evaluasi anomali,
dan tabel perbandingan siap tempel untuk Bab 3.3 laporan.

Jalankan dari root proyek:
    python -m capstone_forecast.generate_artifacts
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd

_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.anomaly import run_deteksi_dan_evaluasi  # noqa: E402
from capstone_forecast.core.config import (  # noqa: E402
    ANOMALY_EVAL_JSON,
    ARAH_KELUAR,
    ARAH_MASUK,
    CSV_LABEL_ANOMALI,
    FORECAST_KELUAR,
    FORECAST_MASUK,
    FORECAST_WEB_COMPAT,
    HASIL_PERBANDINGAN,
    HORIZON_DEFAULT,
    N_FOLD_DEFAULT,
    PRIMARY_METRIC,
    TABEL_PERBANDINGAN_MD,
)
from capstone_forecast.core.data import load_bulanan, pivot_per_arah  # noqa: E402
from capstone_forecast.core.evaluation import evaluasi_model_semua  # noqa: E402
from capstone_forecast.core.models import get_model  # noqa: E402


def add_months(ym: str, delta: int) -> str:
    y, m = ym.split("-")
    t = int(y) * 12 + (int(m) - 1) + delta
    return f"{t // 12:04d}-{t % 12 + 1:02d}"


def simpan_forecast_json(
    path: str,
    model_nama: str,
    series_nama: str,
    metrik_nama: str,
    metrik_nilai: float,
    n_test: int,
    last_ym: str,
    horizon: int,
    values: np.ndarray,
    lower: np.ndarray,
    upper: np.ndarray,
    generated_at: str,
) -> dict:
    points = []
    for i in range(horizon):
        points.append(
            {
                "month": add_months(last_ym, i + 1),
                "value": round(float(values[i]), 1),
                "lower": round(float(lower[i]), 1),
                "upper": round(float(upper[i]), 1),
            }
        )

    output = {
        "generated_at": generated_at,
        "model": model_nama,
        "series": series_nama,
        "metric": {
            "name": metrik_nama,
            "value": round(float(metrik_nilai), 2),
            "test_months": n_test,
        },
        "forecast": points,
    }

    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2)
    print(f"    Disimpan: {path}")
    return output


def tulis_tabel_laporan_md(df_hasil: pd.DataFrame, anomaly_summary: dict, generated_at: str) -> None:
    """Ekspor tabel markdown perbandingan model + evaluasi anomali untuk Bab 3.3 laporan."""
    os.makedirs(os.path.dirname(TABEL_PERBANDINGAN_MD), exist_ok=True)

    best_masuk = df_hasil[(df_hasil["arah"] == ARAH_MASUK) & (df_hasil["terbaik"] == "YA")].iloc[0]
    best_keluar = df_hasil[(df_hasil["arah"] == ARAH_KELUAR) & (df_hasil["terbaik"] == "YA")].iloc[0]

    lines = [
        "# Tabel Perbandingan Model & Evaluasi (Siap Tempel Bab 3.3)",
        "",
        f"- **Tanggal generasi:** {generated_at}",
        f"- **Metode evaluasi forecasting:** *Rolling-origin cross-validation* ({N_FOLD_DEFAULT} origin × horizon {HORIZON_DEFAULT} bulan = {N_FOLD_DEFAULT * HORIZON_DEFAULT} titik uji per seri).",
        f"- **Metrik utama pemilihan model:** `{PRIMARY_METRIC}` (dipilih karena memberi penalti lebih besar terhadap galat besar/lonjakan sehingga relevan bagi perencanaan beban kerja dan deteksi anomali).",
        "",
        "## 1. Perbandingan 6 Model per Seri (Masuk & Keluar)",
        "",
        "| Arah | Model | MAE | RMSE | MAPE (%) | sMAPE (%) | Terpilih |",
        "|---|---|---:|---:|---:|---:|:---:|",
    ]
    for _, r in df_hasil.iterrows():
        mark = "**YA**" if r["terbaik"] == "YA" else "-"
        lines.append(
            f"| {r['arah']} | {r['model']} | {r['MAE']:.3f} | {r['RMSE']:.3f} | "
            f"{r['MAPE (%)']:.2f} | {r['sMAPE (%)']:.2f} | {mark} |"
        )

    lines.extend(
        [
            "",
            "## 2. Alasan Pemilihan Model Terbaik per Seri",
            "",
            f"- **Seri Masuk → {best_masuk['model']}** (`RMSE = {best_masuk['RMSE']:.3f}`, `MAE = {best_masuk['MAE']:.3f}`, `MAPE = {best_masuk['MAPE (%)']:.2f}%`): "
            "Model terpilih menghasilkan galat RMSE terkecil di antara enam kandidat pada jendela *rolling-origin CV* karena mampu meredam fluktuasi lonjakan musiman tanpa *overfitting*.",
            f"- **Seri Keluar → {best_keluar['model']}** (`RMSE = {best_keluar['RMSE']:.3f}`, `MAE = {best_keluar['MAE']:.3f}`, `MAPE = {best_keluar['MAPE (%)']:.2f}%`): "
            "Model terpilih menghasilkan RMSE paling rendah pada deret surat keluar yang relatif lebih halus karena mengikuti surat masuk dengan jeda 1–2 bulan.",
            "",
            "### Ringkasan Karakteristik Tiap Model Pembanding",
            "- **Naive:** Baseline sederhana (`y_t+h = y_t`); cepat dan kuat bila deret berfluktuasi acak, namun tidak menangkap musiman.",
            "- **Moving Average 3:** Merata-ratakan 3 bulan terakhir; efektif meredam noise jangka pendek tetapi lambat merespons perubahan musiman tajam.",
            "- **Musiman Naive:** Mengulang nilai bulan yang sama tahun lalu (`t - 12`); menangkap siklus tahunan secara langsung namun sensitif bila tahun lalu terdapat anomali.",
            "- **Rumus Aplikasi:** Port langsung dari `simpleForecast()` di `server/src/services/analytics.service.js` (campuran 50% MA-3 + 50% level 12 bulan × indeks musiman).",
            "- **Holt-Winters:** Pemulusan eksponensial dengan tren teredam (*damped additive trend*) dan musiman aditif 12 bulan.",
            "- **SARIMAX:** Model ARIMA musiman `(1,1,1)(1,0,0,12)` dengan interval kepercayaan statistik langsung (`alpha = 0.20`).",
            "",
            "## 3. Hasil Evaluasi Deteksi Anomali Lonjakan (Out-of-Sample Rolling)",
            "",
            "| Arah | Model Basis | Metode | TP | FP | FN | TN | Precision | Recall | F1-Score |",
            "|---|---|---|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )

    for arah in (ARAH_MASUK, ARAH_KELUAR):
        m = anomaly_summary["per_arah"][arah]["interval"]
        lines.append(
            f"| {arah} | {m['model']} | Interval ~80% (`aktual > upper_80`) | "
            f"{m['tp']} | {m['fp']} | {m['fn']} | {m['tn']} | "
            f"{m['precision']:.2f} | {m['recall']:.2f} | {m['f1']:.2f} |"
        )

    ov = anomaly_summary["overall_interval"]
    lines.extend(
        [
            f"| **Gabungan** | Best per seri | Interval ~80% (`aktual > upper_80`) | "
            f"**{ov['tp']}** | **{ov['fp']}** | **{ov['fn']}** | **{ov['tn']}** | "
            f"**{ov['precision']:.2f}** | **{ov['recall']:.2f}** | **{ov['f1']:.2f}** |",
            "",
        ]
    )

    with open(TABEL_PERBANDINGAN_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"    Disimpan: {TABEL_PERBANDINGAN_MD}")


def main() -> None:
    print("=" * 64)
    print("GENERATE ARTIFACTS — Capstone Track A")
    print("=" * 64)

    df = load_bulanan()
    masuk, keluar = pivot_per_arah(df)
    last_ym = masuk.index[-1].strftime("%Y-%m")
    generated_at = last_ym + "-28"  # Deterministik sesuai akhir dataset sintetis

    semua_baris = []
    best_forecasts = {}

    for nama_arah, series in [(ARAH_MASUK, masuk), (ARAH_KELUAR, keluar)]:
        print(f"\n>>> Evaluasi 6 model untuk seri {nama_arah} ({len(series)} bulan)...")
        tabel, _ = evaluasi_model_semua(series, horizon=HORIZON_DEFAULT, n_fold=N_FOLD_DEFAULT)
        print(tabel.round(3).to_string(index=False))

        best_row = tabel.iloc[0]
        best_nama = str(best_row["Model"])
        best_rmse = float(best_row["RMSE"])
        best_mape = float(best_row["MAPE (%)"])
        print(f"    Model terbaik ({PRIMARY_METRIC}): {best_nama} (RMSE={best_rmse:.3f})")

        for _, row in tabel.iterrows():
            semua_baris.append(
                {
                    "arah": nama_arah,
                    "model": row["Model"],
                    "MAE": round(float(row["MAE"]), 3),
                    "RMSE": round(float(row["RMSE"]), 3),
                    "MAPE (%)": round(float(row["MAPE (%)"]), 2),
                    "sMAPE (%)": round(float(row["sMAPE (%)"]), 2),
                    "terbaik": "YA" if row["Model"] == best_nama else "",
                }
            )

        model = get_model(best_nama)
        model.fit(series)
        values, lower, upper = model.predict(HORIZON_DEFAULT)
        best_forecasts[nama_arah] = {
            "model": best_nama,
            "rmse": best_rmse,
            "mape": best_mape,
            "values": values,
            "lower": lower,
            "upper": upper,
        }

        forecast_path = FORECAST_MASUK if nama_arah == ARAH_MASUK else FORECAST_KELUAR
        simpan_forecast_json(
            path=forecast_path,
            model_nama=best_nama,
            series_nama=nama_arah,
            metrik_nama=PRIMARY_METRIC,
            metrik_nilai=best_rmse,
            n_test=HORIZON_DEFAULT * N_FOLD_DEFAULT,
            last_ym=last_ym,
            horizon=HORIZON_DEFAULT,
            values=values,
            lower=lower,
            upper=upper,
            generated_at=generated_at,
        )

    # Ekspor kompatibel format server/data/forecast.json (Fase 6, tidak menimpa server/data)
    tot_values = best_forecasts[ARAH_MASUK]["values"] + best_forecasts[ARAH_KELUAR]["values"]
    tot_lower = best_forecasts[ARAH_MASUK]["lower"] + best_forecasts[ARAH_KELUAR]["lower"]
    tot_upper = best_forecasts[ARAH_MASUK]["upper"] + best_forecasts[ARAH_KELUAR]["upper"]
    avg_mape = round((best_forecasts[ARAH_MASUK]["mape"] + best_forecasts[ARAH_KELUAR]["mape"]) / 2.0, 1)
    simpan_forecast_json(
        path=FORECAST_WEB_COMPAT,
        model_nama=f"{best_forecasts[ARAH_MASUK]['model']} (Masuk) + {best_forecasts[ARAH_KELUAR]['model']} (Keluar)",
        series_nama="total",
        metrik_nama="MAPE",
        metrik_nilai=avg_mape,
        n_test=HORIZON_DEFAULT * N_FOLD_DEFAULT,
        last_ym=last_ym,
        horizon=HORIZON_DEFAULT,
        values=tot_values,
        lower=tot_lower,
        upper=tot_upper,
        generated_at=generated_at,
    )

    os.makedirs(os.path.dirname(HASIL_PERBANDINGAN), exist_ok=True)
    df_hasil = pd.DataFrame(semua_baris)
    df_hasil.to_csv(HASIL_PERBANDINGAN, index=False)
    print(f"\n    Disimpan: {HASIL_PERBANDINGAN}")

    # Evaluasi Deteksi Anomali Out-of-Sample
    print("\n>>> Evaluasi Deteksi Anomali (rolling 1-step-ahead)...")
    label_df = pd.read_csv(CSV_LABEL_ANOMALI) if os.path.exists(CSV_LABEL_ANOMALI) else pd.DataFrame()
    anomaly_summary = {"generated_at": generated_at, "per_arah": {}}
    tot_tp = tot_fp = tot_fn = tot_tn = 0

    for nama_arah, series in [(ARAH_MASUK, masuk), (ARAH_KELUAR, keluar)]:
        best_nama = best_forecasts[nama_arah]["model"]
        res_int = run_deteksi_dan_evaluasi(
            series=series, model_name=best_nama, arah=nama_arah, label_df=label_df, metode="interval"
        )
        res_z = run_deteksi_dan_evaluasi(
            series=series, model_name=best_nama, arah=nama_arah, label_df=label_df, metode="zscore", z_threshold=1.5
        )
        m_int = res_int["metrik"]
        m_z = res_z["metrik"]
        tot_tp += m_int["tp"]
        tot_fp += m_int["fp"]
        tot_fn += m_int["fn"]
        tot_tn += m_int["tn"]

        anomaly_summary["per_arah"][nama_arah] = {
            "interval": {"model": best_nama, "n_terdeteksi": res_int["n_terdeteksi"], "bulan_anomali": res_int["bulan_anomali"], **m_int},
            "zscore_1_5": {"model": best_nama, "n_terdeteksi": res_z["n_terdeteksi"], "bulan_anomali": res_z["bulan_anomali"], **m_z},
        }
        print(
            f"    {nama_arah} ({best_nama}, Interval ~80%): terdeteksi={res_int['bulan_anomali']} | "
            f"P={m_int['precision']:.2f}, R={m_int['recall']:.2f}, F1={m_int['f1']:.2f}"
        )

    ov_p = tot_tp / (tot_tp + tot_fp) if (tot_tp + tot_fp) > 0 else 0.0
    ov_r = tot_tp / (tot_tp + tot_fn) if (tot_tp + tot_fn) > 0 else 0.0
    ov_f1 = 2 * ov_p * ov_r / (ov_p + ov_r) if (ov_p + ov_r) > 0 else 0.0
    anomaly_summary["overall_interval"] = {
        "tp": tot_tp,
        "fp": tot_fp,
        "fn": tot_fn,
        "tn": tot_tn,
        "precision": round(ov_p, 4),
        "recall": round(ov_r, 4),
        "f1": round(ov_f1, 4),
    }

    with open(ANOMALY_EVAL_JSON, "w", encoding="utf-8") as f:
        json.dump(anomaly_summary, f, indent=2)
    print(f"    Disimpan: {ANOMALY_EVAL_JSON}")

    tulis_tabel_laporan_md(df_hasil, anomaly_summary, generated_at)
    print("\nARTIFACTS SELESAI DIGENERATE.")


if __name__ == "__main__":
    main()
