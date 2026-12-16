"""Halaman 3: Prediksi Volume Surat — pilih seri, horizon 1-6 bulan, interval ~80%, unduh CSV."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go
import streamlit as st

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.config import (  # noqa: E402
    ARAH_KELUAR,
    ARAH_MASUK,
    HORIZON_DEFAULT,
    HORIZON_MAX,
    HORIZON_MIN,
    WARNA_AKTUAL,
    WARNA_KELUAR,
    WARNA_MASUK,
    WARNA_PREDIKSI,
)
from capstone_forecast.core.data import pivot_per_arah  # noqa: E402
from capstone_forecast.core.models import daftar_model, get_model  # noqa: E402
from capstone_forecast.core.ui import get_best_models, render_privacy_banner, render_sidebar_and_get_data, render_table  # noqa: E402

st.set_page_config(page_title="3. Prediksi — Capstone Forecast", page_icon="🔮", layout="wide")


def _add_months(ym: str, delta: int) -> str:
    y, m = ym.split("-")
    t = int(y) * 12 + (int(m) - 1) + delta
    return f"{t // 12:04d}-{t % 12 + 1:02d}"


@st.cache_data(show_spinner=False)
def _run_forecast(values_tuple: tuple[float, ...], index_tuple: tuple[str, ...], model_name: str, horizon: int):
    idx = pd.to_datetime([f"{m}-01" for m in index_tuple])
    s = pd.Series(list(values_tuple), index=idx)
    model = get_model(model_name)
    model.fit(s)
    vals, low, up = model.predict(horizon)
    return vals, low, up


df_active, is_custom, sumber_label = render_sidebar_and_get_data()
masuk, keluar = pivot_per_arah(df_active)
last_ym = masuk.index[-1].strftime("%Y-%m")
best_masuk, best_keluar = get_best_models(df_active, is_custom)

st.header("3. Prediksi Volume Surat (Multi-Seri)")
render_privacy_banner(sumber_label, is_custom)

st.info(
    f"Model otomatis terpilih berdasarkan evaluasi CV (RMSE): "
    f"**{ARAH_MASUK} = `{best_masuk}`** · **{ARAH_KELUAR} = `{best_keluar}`**"
)

c1, c2, c3 = st.columns([1.2, 1.2, 1])
with c1:
    seri_pilihan = st.multiselect(
        "Pilih seri untuk diprediksi:",
        options=[ARAH_MASUK, ARAH_KELUAR],
        default=[ARAH_MASUK, ARAH_KELUAR],
    )
with c2:
    horizon = st.slider(
        "Horizon prediksi (bulan ke depan):",
        min_value=HORIZON_MIN,
        max_value=HORIZON_MAX,
        value=HORIZON_DEFAULT,
    )
with c3:
    override = st.checkbox("Pilih model manual", value=False)

if not seri_pilihan:
    st.warning("Pilih minimal satu seri (`Masuk` atau `Keluar`).")
    st.stop()

all_rows = []
idx_str = tuple(masuk.index.strftime("%Y-%m"))
bulan_pred = [_add_months(last_ym, i + 1) for i in range(horizon)]

for nama_arah in seri_pilihan:
    series = masuk if nama_arah == ARAH_MASUK else keluar
    default_model = best_masuk if nama_arah == ARAH_MASUK else best_keluar
    model_list = daftar_model()

    if override:
        model_nama = st.selectbox(
            f"Pilih model untuk {nama_arah}:",
            options=model_list,
            index=model_list.index(default_model),
            key=f"sel_model_{nama_arah}",
        )
    else:
        model_nama = default_model

    vals, low, up = _run_forecast(tuple(series.values.tolist()), idx_str, model_nama, horizon)
    warna_seri = WARNA_MASUK if nama_arah == ARAH_MASUK else WARNA_KELUAR

    st.subheader(f"Seri {nama_arah} — Model: {model_nama}")
    hist_tail = series.tail(24)

    fig = go.Figure()
    fig.add_trace(
        go.Scatter(
            x=hist_tail.index.strftime("%Y-%m"),
            y=hist_tail.values,
            mode="lines+markers",
            name="Aktual (24 bln terakhir)",
            line=dict(color=warna_seri, width=2.4),
            marker=dict(size=6),
        )
    )
    # Sambungkan titik terakhir aktual ke titik pertama prediksi agar kurva kontinu
    fig.add_trace(
        go.Scatter(
            x=[hist_tail.index[-1].strftime("%Y-%m")] + bulan_pred,
            y=[float(hist_tail.iloc[-1])] + vals.tolist(),
            mode="lines+markers",
            name=f"Prediksi ({model_nama})",
            line=dict(color=WARNA_PREDIKSI, width=2.4, dash="dash"),
            marker=dict(size=8, symbol="diamond"),
        )
    )
    fig.add_trace(
        go.Scatter(
            x=bulan_pred + bulan_pred[::-1],
            y=np.concatenate([up, low[::-1]]),
            fill="toself",
            fillcolor="rgba(124, 95, 196, 0.20)",
            line=dict(color="rgba(255,255,255,0)"),
            name="Interval ~80%",
        )
    )
    fig.update_layout(
        height=390,
        xaxis_title="Bulan",
        yaxis_title="Jumlah Surat",
        xaxis_tickangle=-45,
        legend=dict(orientation="h", yanchor="bottom", y=1.02, xanchor="right", x=1),
    )
    st.plotly_chart(fig, use_container_width=True)

    df_pred = pd.DataFrame(
        {
            "arah": nama_arah,
            "model": model_nama,
            "bulan": bulan_pred,
            "prediksi": np.round(vals, 1),
            "batas_bawah_80": np.round(low, 1),
            "batas_atas_80": np.round(up, 1),
        }
    )
    all_rows.append(df_pred)
    render_table(df_pred, hide_index=True)

df_export = pd.concat(all_rows, ignore_index=True)
st.divider()
st.download_button(
    label=f"📥 Unduh Hasil Prediksi ({horizon} Bulan) — CSV",
    data=df_export.to_csv(index=False).encode("utf-8"),
    file_name=f"prediksi_surat_{horizon}bulan.csv",
    mime="text/csv",
)
