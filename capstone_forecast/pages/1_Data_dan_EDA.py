"""Halaman 1: Data dan EDA — visualisasi interaktif tren, musiman, korelasi lag, dan komposisi."""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd
import plotly.express as px
import plotly.graph_objects as go
import streamlit as st

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.config import WARNA_AKTUAL, WARNA_KELUAR, WARNA_MASUK, WARNA_PREDIKSI  # noqa: E402
from capstone_forecast.core.data import pivot_per_arah  # noqa: E402
from capstone_forecast.core.ui import render_privacy_banner, render_sidebar_and_get_data, render_table  # noqa: E402

st.set_page_config(page_title="1. Data dan EDA — Capstone Forecast", page_icon="📈", layout="wide")

df_active, is_custom, sumber_label = render_sidebar_and_get_data()
masuk, keluar = pivot_per_arah(df_active)

st.header("1. Data dan Eksplorasi Data (EDA)")
render_privacy_banner(sumber_label, is_custom)

# KPI ringkas
c1, c2, c3, c4 = st.columns(4)
with c1:
    st.metric("Total Bulan", len(masuk))
with c2:
    st.metric("Rentang Periode", f"{masuk.index.min().strftime('%Y-%m')} s.d. {masuk.index.max().strftime('%Y-%m')}")
with c3:
    st.metric("Total Surat Masuk", f"{int(masuk.sum()):,}")
with c4:
    st.metric("Total Surat Keluar", f"{int(keluar.sum()):,}")

st.divider()

# Grafik 1: Tren Bulanan Masuk vs Keluar
st.subheader("1. Tren Volume Surat per Bulan (Masuk vs Keluar)")
df_plot = pd.DataFrame(
    {
        "bulan": masuk.index.strftime("%Y-%m"),
        "Masuk": masuk.values,
        "Keluar": keluar.values,
    }
)
df_plot["Total"] = df_plot["Masuk"] + df_plot["Keluar"]

fig1 = go.Figure()
fig1.add_trace(go.Bar(x=df_plot["bulan"], y=df_plot["Masuk"], name="Masuk", marker_color=WARNA_MASUK))
fig1.add_trace(go.Bar(x=df_plot["bulan"], y=df_plot["Keluar"], name="Keluar", marker_color=WARNA_KELUAR))
fig1.add_trace(
    go.Scatter(
        x=df_plot["bulan"],
        y=df_plot["Total"],
        name="Total",
        mode="lines",
        line=dict(color=WARNA_AKTUAL, width=1.8, dash="dot"),
    )
)
fig1.update_layout(
    barmode="stack",
    xaxis_title="Bulan",
    yaxis_title="Jumlah Surat",
    height=420,
    xaxis_tickangle=-45,
    legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
)
st.plotly_chart(fig1, use_container_width=True)

# Grafik 2 & 3 berdampingan: Pola Musiman & Korelasi Lag
col_a, col_b = st.columns(2)

with col_a:
    st.subheader("2. Pola Musiman per Bulan Kalender")
    musiman_m = masuk.groupby(masuk.index.month).mean().reindex(range(1, 13))
    musiman_k = keluar.groupby(keluar.index.month).mean().reindex(range(1, 13))
    nama_bulan = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]

    fig2 = go.Figure()
    fig2.add_trace(go.Bar(x=nama_bulan, y=musiman_m.values, name="Masuk", marker_color=WARNA_MASUK))
    fig2.add_trace(go.Bar(x=nama_bulan, y=musiman_k.values, name="Keluar", marker_color=WARNA_KELUAR))
    fig2.update_layout(barmode="group", xaxis_title="Bulan", yaxis_title="Rata-rata Surat", height=380)
    st.plotly_chart(fig2, use_container_width=True)

with col_b:
    st.subheader("3. Korelasi Lag: Masuk (t - k) → Keluar (t)")
    korelasi = []
    for lag in range(7):
        corr_val = masuk.corr(keluar) if lag == 0 else masuk.shift(lag).corr(keluar)
        korelasi.append({"Lag (bulan)": lag, "Korelasi": 0.0 if pd.isna(corr_val) else float(corr_val)})
    df_kor = pd.DataFrame(korelasi)

    fig3 = px.bar(
        df_kor,
        x="Lag (bulan)",
        y="Korelasi",
        color_discrete_sequence=[WARNA_PREDIKSI],
        text=df_kor["Korelasi"].round(2),
    )
    fig3.update_layout(height=380, yaxis_range=[-0.2, 1.0])
    st.plotly_chart(fig3, use_container_width=True)

# Grafik 4: Komposisi Kategori & Jenis Surat (jika kolom opsional tersedia)
has_cat_cols = {"umum", "penting"}.issubset(df_active.columns)
has_type_cols = {"undangan", "permohonan", "berita_acara", "laporan", "lainnya"}.issubset(df_active.columns)

if has_cat_cols or has_type_cols:
    st.subheader("4. Komposisi Kategori dan Jenis Surat (Non-Rahasia)")
    c_left, c_right = st.columns(2)
    if has_cat_cols:
        with c_left:
            cat_totals = pd.DataFrame(
                {
                    "Kategori": ["Umum", "Penting"],
                    "Jumlah": [int(df_active["umum"].sum()), int(df_active["penting"].sum())],
                }
            )
            fig_cat = px.pie(
                cat_totals,
                values="Jumlah",
                names="Kategori",
                title="Proporsi Kategori Surat",
                color="Kategori",
                color_discrete_map={"Umum": "#cfe3d5", "Penting": WARNA_PREDIKSI},
            )
            fig_cat.update_layout(height=360)
            st.plotly_chart(fig_cat, use_container_width=True)

    if has_type_cols:
        with c_right:
            type_totals = pd.DataFrame(
                {
                    "Jenis": ["Undangan", "Permohonan", "Berita acara", "Laporan", "Lainnya"],
                    "Jumlah": [
                        int(df_active["undangan"].sum()),
                        int(df_active["permohonan"].sum()),
                        int(df_active["berita_acara"].sum()),
                        int(df_active["laporan"].sum()),
                        int(df_active["lainnya"].sum()),
                    ],
                }
            ).sort_values("Jumlah", ascending=True)
            fig_type = px.bar(
                type_totals,
                x="Jumlah",
                y="Jenis",
                orientation="h",
                title="Komposisi Jenis Surat",
                color_discrete_sequence=[WARNA_MASUK],
            )
            fig_type.update_layout(height=360)
            st.plotly_chart(fig_type, use_container_width=True)
else:
    st.info("CSV yang diunggah hanya berisi 3 kolom wajib (`bulan, arah, jumlah`), sehingga grafik rincian kategori/jenis dilewati.")

st.subheader("Pratinjau Data Bulanan")
render_table(df_active, hide_index=True)
