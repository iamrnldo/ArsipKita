"""Halaman 4: Deteksi Anomali Lonjakan — rolling out-of-sample + evaluasi Precision/Recall/F1."""

from __future__ import annotations

import sys
from pathlib import Path

import plotly.graph_objects as go
import streamlit as st

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.config import (  # noqa: E402
    ARAH_KELUAR,
    ARAH_MASUK,
    WARNA_AKTUAL,
    WARNA_ANOMALI,
    WARNA_PREDIKSI,
)
from capstone_forecast.core.data import pivot_per_arah  # noqa: E402
from capstone_forecast.core.ui import (  # noqa: E402
    cached_anomaly_detection,
    get_best_models,
    render_privacy_banner,
    render_sidebar_and_get_data,
    render_table,
)

st.set_page_config(page_title="4. Deteksi Anomali — Capstone Forecast", page_icon="🚨", layout="wide")

df_active, is_custom, sumber_label = render_sidebar_and_get_data()
masuk, keluar = pivot_per_arah(df_active)

st.header("4. Deteksi Anomali Lonjakan Volume Surat")
render_privacy_banner(sumber_label, is_custom)
st.markdown(
    "Setiap bulan pada jendela evaluasi diuji secara **out-of-sample (rolling 1-step-ahead)**: "
    "model hanya dilatih pada data sebelum bulan tersebut, lalu membandingkan realisasi terhadap "
    "batas atas interval prediksi **~80%** (atau ambang residual *Z-Score*)."
)

if len(masuk) < 16:
    st.error("Minimal 16 bulan data diperlukan untuk menjalankan deteksi anomali rolling.")
    st.stop()

best_masuk, best_keluar = get_best_models(df_active, is_custom)

c1, c2, c3 = st.columns([1, 1, 1])
with c1:
    arah_pilihan = st.selectbox("Pilih seri:", options=[ARAH_MASUK, ARAH_KELUAR])
with c2:
    metode_ui = st.radio(
        "Aturan deteksi:",
        options=["Interval ~80% (aktual > batas atas)", "Residual Z-Score"],
        horizontal=False,
    )
    metode_key = "interval" if metode_ui.startswith("Interval") else "zscore"
with c3:
    z_thr = st.slider(
        "Ambang Z-Score (jika mode Z-Score):",
        min_value=1.0,
        max_value=3.0,
        value=1.5,
        step=0.1,
        disabled=(metode_key == "interval"),
    )

model_nama = best_masuk if arah_pilihan == ARAH_MASUK else best_keluar
payload = df_active.to_csv(index=False)
res = cached_anomaly_detection(
    csv_payload=payload,
    arah=arah_pilihan,
    model_name=model_nama,
    metode=metode_key,
    z_threshold=z_thr,
    include_labels=(not is_custom),
)
df_det = res["detail"]

# Grafik Deteksi Anomali
st.subheader(f"Grafik Deteksi Anomali — Seri {arah_pilihan} (Model Basis: {model_nama})")
fig = go.Figure()

fig.add_trace(
    go.Scatter(
        x=df_det["bulan"].tolist() + df_det["bulan"].tolist()[::-1],
        y=df_det["upper_80"].tolist() + df_det["lower_80"].tolist()[::-1],
        fill="toself",
        fillcolor="rgba(124, 95, 196, 0.18)",
        line=dict(color="rgba(255,255,255,0)"),
        name="Rentang Prediksi ~80%",
    )
)
fig.add_trace(
    go.Scatter(
        x=df_det["bulan"],
        y=df_det["prediksi"],
        mode="lines",
        name="Prediksi 1-step",
        line=dict(color=WARNA_PREDIKSI, width=2, dash="dash"),
    )
)
fig.add_trace(
    go.Scatter(
        x=df_det["bulan"],
        y=df_det["aktual"],
        mode="lines+markers",
        name="Realisasi Aktual",
        line=dict(color=WARNA_AKTUAL, width=2.2),
        marker=dict(size=6),
    )
)

anom_rows = df_det[df_det["is_anomali"]]
if len(anom_rows) > 0:
    fig.add_trace(
        go.Scatter(
            x=anom_rows["bulan"],
            y=anom_rows["aktual"],
            mode="markers",
            name="Anomali Terdeteksi",
            marker=dict(color=WARNA_ANOMALI, size=13, symbol="diamond", line=dict(color="white", width=1.5)),
        )
    )

if not is_custom:
    gt_rows = df_det[df_det["ground_truth"]]
    if len(gt_rows) > 0:
        fig.add_trace(
            go.Scatter(
                x=gt_rows["bulan"],
                y=gt_rows["aktual"],
                mode="markers",
                name="Label Lonjakan Sintetis",
                marker=dict(color="rgba(0,0,0,0)", size=19, symbol="circle-open", line=dict(color="#f59e0b", width=2.5)),
            )
        )

fig.update_layout(
    height=430,
    xaxis_title="Bulan (Jendela Evaluasi Rolling)",
    yaxis_title="Jumlah Surat",
    xaxis_tickangle=-45,
    legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
)
st.plotly_chart(fig, use_container_width=True)

# Metrik Evaluasi terhadap anomaly_labels.csv (untuk dataset sintetis)
if res["metrik"] is not None:
    m = res["metrik"]
    st.subheader("Evaluasi Deteksi terhadap `anomaly_labels.csv`")
    k1, k2, k3, k4 = st.columns(4)
    k1.metric("Precision", f"{m['precision']:.2f}")
    k2.metric("Recall", f"{m['recall']:.2f}")
    k3.metric("F1-Score", f"{m['f1']:.2f}")
    k4.metric("TP / FP / FN", f"{m['tp']} / {m['fp']} / {m['fn']}")

st.subheader(f"Daftar Bulan Anomali Terdeteksi ({len(anom_rows)} bulan)")
if len(anom_rows) > 0:
    render_table(anom_rows, hide_index=True)
else:
    st.info("Tidak ada bulan yang melewati ambang anomali pada konfigurasi ini.")

with st.expander("Lihat seluruh tabel evaluasi rolling per bulan"):
    render_table(df_det, hide_index=True)
