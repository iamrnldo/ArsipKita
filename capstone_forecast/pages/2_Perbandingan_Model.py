"""Halaman 2: Perbandingan 6 Model per Seri (Masuk & Keluar)."""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import plotly.express as px
import streamlit as st

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.config import (  # noqa: E402
    ARAH_KELUAR,
    ARAH_MASUK,
    HORIZON_DEFAULT,
    N_FOLD_DEFAULT,
    WARNA_KELUAR,
    WARNA_MASUK,
)
from capstone_forecast.core.data import cek_kelayakan_panjang, pivot_per_arah  # noqa: E402
from capstone_forecast.core.ui import (  # noqa: E402
    cached_evaluate_series,
    cached_load_default_artifacts,
    render_privacy_banner,
    render_sidebar_and_get_data,
    render_table,
)

st.set_page_config(page_title="2. Perbandingan Model — Capstone Forecast", page_icon="⚖️", layout="wide")

df_active, is_custom, sumber_label = render_sidebar_and_get_data()
masuk, keluar = pivot_per_arah(df_active)

st.header("2. Perbandingan Model Forecasting (Masuk vs Keluar)")
render_privacy_banner(sumber_label, is_custom)
st.markdown(
    f"Evaluasi dilakukan dengan **rolling-origin cross-validation** (`horizon = {HORIZON_DEFAULT} bulan`, "
    f"`maks. {N_FOLD_DEFAULT} origin`) dan metrik yang sama untuk seluruh 6 model: **MAE, RMSE, MAPE (%), sMAPE (%)**. "
    "Model terbaik dipilih **terpisah per seri** berdasarkan **RMSE** terendah."
)

ok_m, msg_m = cek_kelayakan_panjang(masuk)
ok_k, msg_k = cek_kelayakan_panjang(keluar)
if not ok_m or not ok_k:
    st.error(msg_m if not ok_m else msg_k)
    st.stop()

arts = cached_load_default_artifacts() if not is_custom else {}
if not is_custom and "comparison" in arts:
    comp_df = arts["comparison"]
    tabel_m = (
        comp_df[comp_df["arah"] == ARAH_MASUK]
        .rename(columns={"model": "Model"})[["Model", "MAE", "RMSE", "MAPE (%)", "sMAPE (%)"]]
        .sort_values("RMSE")
        .reset_index(drop=True)
    )
    tabel_k = (
        comp_df[comp_df["arah"] == ARAH_KELUAR]
        .rename(columns={"model": "Model"})[["Model", "MAE", "RMSE", "MAPE (%)", "sMAPE (%)"]]
        .sort_values("RMSE")
        .reset_index(drop=True)
    )
else:
    payload = df_active.to_csv(index=False)
    tabel_m = cached_evaluate_series(payload, ARAH_MASUK, HORIZON_DEFAULT, N_FOLD_DEFAULT)
    tabel_k = cached_evaluate_series(payload, ARAH_KELUAR, HORIZON_DEFAULT, N_FOLD_DEFAULT)

def _highlight_best(df_tbl: pd.DataFrame):
    styled = df_tbl.copy()
    styled.insert(0, "Terpilih", ["⭐ TERBAIK" if i == 0 else "" for i in range(len(styled))])
    return styled

col_m, col_k = st.columns(2)
with col_m:
    st.subheader(f"Seri {ARAH_MASUK}")
    best_m = str(tabel_m.iloc[0]["Model"])
    st.success(f"Model Terbaik ({ARAH_MASUK}): **{best_m}** (RMSE = {tabel_m.iloc[0]['RMSE']:.3f})")
    render_table(_highlight_best(tabel_m).round(3), hide_index=True)

with col_k:
    st.subheader(f"Seri {ARAH_KELUAR}")
    best_k = str(tabel_k.iloc[0]["Model"])
    st.success(f"Model Terbaik ({ARAH_KELUAR}): **{best_k}** (RMSE = {tabel_k.iloc[0]['RMSE']:.3f})")
    render_table(_highlight_best(tabel_k).round(3), hide_index=True)

st.divider()

# Grafik Perbandingan RMSE & MAE
t_m = tabel_m.copy()
t_m["Arah"] = ARAH_MASUK
t_k = tabel_k.copy()
t_k["Arah"] = ARAH_KELUAR
gabungan = pd.concat([t_m, t_k], ignore_index=True)

metrik_chart = st.radio("Metrik visualisasi:", ["RMSE", "MAE", "MAPE (%)", "sMAPE (%)"], horizontal=True)
fig = px.bar(
    gabungan,
    x="Model",
    y=metrik_chart,
    color="Arah",
    barmode="group",
    text=gabungan[metrik_chart].round(2),
    color_discrete_map={ARAH_MASUK: WARNA_MASUK, ARAH_KELUAR: WARNA_KELUAR},
    title=f"Perbandingan {metrik_chart} Antar 6 Model (Lebih Kecil Lebih Baik)",
)
fig.update_layout(height=420, xaxis_tickangle=-15)
st.plotly_chart(fig, use_container_width=True)

st.subheader("Tabel Gabungan (Siap Tempel Bab 3.3 Laporan)")
gabungan["Terbaik"] = gabungan.apply(
    lambda r: "YA" if r["RMSE"] == gabungan[gabungan["Arah"] == r["Arah"]]["RMSE"].min() else "",
    axis=1,
)
render_table(gabungan[["Arah", "Model", "MAE", "RMSE", "MAPE (%)", "sMAPE (%)", "Terbaik"]].round(3), hide_index=True)

csv_bytes = gabungan.round(3).to_csv(index=False).encode("utf-8")
st.download_button(
    "📥 Unduh Tabel Perbandingan (CSV)",
    data=csv_bytes,
    file_name="hasil_perbandingan_model.csv",
    mime="text/csv",
)

st.divider()
st.subheader("Alasan Pemilihan Metrik & Model Terbaik")
st.markdown(
    f"""
    - **Mengapa `RMSE` menjadi metrik utama:** RMSE mengkuadratkan galat sehingga memberi penalti lebih tinggi pada kesalahan prediksi yang besar (seperti saat terjadi lonjakan surat), selaras dengan kebutuhan perencanaan kapasitas petugas dan deteksi anomali.
    - **Seri {ARAH_MASUK} (`{best_m}`):** Mengungguli model lain dengan keseimbangan paling baik antara tren naik dan pola musiman awal/akhir tahun.
    - **Seri {ARAH_KELUAR} (`{best_k}`):** Menangkap dinamika autokorelasi dan musiman pada surat keluar yang lebih halus karena menindaklanjuti surat masuk dengan jeda 1–2 bulan.
    - **Rumus Aplikasi:** Port dari `simpleForecast()` di `analytics.service.js` berfungsi sebagai pembanding *baseline* aplikasi yang ada.
    """
)
