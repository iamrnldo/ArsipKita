"""Entry point aplikasi Streamlit — Capstone Track A.

Prediksi Volume Surat Masuk vs Keluar (Multi-Seri) + Deteksi Anomali Lonjakan.
Main file path untuk Streamlit Cloud: capstone_forecast/app.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import streamlit as st

_REPO_ROOT = Path(__file__).resolve().parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.config import ARAH_KELUAR, ARAH_MASUK  # noqa: E402
from capstone_forecast.core.data import pivot_per_arah  # noqa: E402
from capstone_forecast.core.ui import (  # noqa: E402
    cached_load_default_artifacts,
    get_best_models,
    render_privacy_banner,
    render_sidebar_and_get_data,
)

st.set_page_config(
    page_title="Capstone Forecast — Prediksi & Anomali Surat",
    page_icon="📊",
    layout="wide",
    initial_sidebar_state="expanded",
)

df_active, is_custom, sumber_label = render_sidebar_and_get_data()
masuk, keluar = pivot_per_arah(df_active)

st.title("📊 Prediksi Volume Surat Masuk vs Keluar + Deteksi Anomali")
st.caption("Capstone Track A — Predictive Modeling | Sistem Persuratan Desa (Simulasi Data Sintetis)")
render_privacy_banner(sumber_label, is_custom)

# Ringkasan KPI Cepat
col1, col2, col3, col4 = st.columns(4)
with col1:
    st.metric("Panjang Deret", f"{len(masuk)} bulan")
with col2:
    st.metric("Total Surat Masuk", f"{int(masuk.sum()):,}")
with col3:
    st.metric("Total Surat Keluar", f"{int(keluar.sum()):,}")
with col4:
    st.metric("Rata-rata Gabungan", f"{(masuk + keluar).mean():.1f}/bln")

st.divider()

best_m, best_k = get_best_models(df_active, is_custom)
arts = cached_load_default_artifacts() if not is_custom else {}

col_left, col_right = st.columns([1.25, 1])

with col_left:
    st.subheader("Gambaran Modul Capstone")
    st.markdown(
        """
        Modul ini memperluas fitur analitik aplikasi persuratan desa (**ArsipKita**) dari prediksi
        agregat tunggal menjadi **prediksi multi-seri terpisah (`Masuk` dan `Keluar`)** serta
        **deteksi anomali lonjakan**.

        #### Halaman di Sidebar Kiri
        1. **1 Data dan EDA** — Eksplorasi tren bulanan, pola musiman Jan–Des, korelasi jeda *lag* `Masuk → Keluar`, dan komposisi kategori/jenis.
        2. **2 Perbandingan Model** — Evaluasi 6 model (*Naive*, *MA-3*, *Musiman Naive*, *Rumus Aplikasi*, *Holt-Winters*, *SARIMAX*) via *rolling-origin cross-validation*.
        3. **3 Prediksi** — Prediksi interaktif `Masuk`, `Keluar`, atau `Keduanya` untuk horizon **1–6 bulan** beserta pita interval **~80%** dan tombol unduh CSV.
        4. **4 Deteksi Anomali** — Identifikasi bulan lonjakan *out-of-sample* dan evaluasi *Precision / Recall / F1* terhadap `anomaly_labels.csv`.
        """
    )

with col_right:
    st.subheader("Model Terpilih per Seri (Metrik RMSE)")
    st.success(f"**Seri {ARAH_MASUK}:** `{best_m}`")
    if "fc_masuk" in arts:
        st.caption(f"RMSE CV: {arts['fc_masuk']['metric']['value']} · diuji pada {arts['fc_masuk']['metric']['test_months']} titik")

    st.success(f"**Seri {ARAH_KELUAR}:** `{best_k}`")
    if "fc_keluar" in arts:
        st.caption(f"RMSE CV: {arts['fc_keluar']['metric']['value']} · diuji pada {arts['fc_keluar']['metric']['test_months']} titik")

    if "anomaly_eval" in arts:
        ov = arts["anomaly_eval"]["overall_interval"]
        st.info(
            f"**Evaluasi Anomali Gabungan (Interval ~80%):** "
            f"Precision = `{ov['precision']:.2f}`, Recall = `{ov['recall']:.2f}`, F1 = `{ov['f1']:.2f}`"
        )

st.markdown("---")
st.markdown(
    "**Ingin mencoba dengan data Anda sendiri?** Pilih **Unggah CSV Sendiri** di sidebar kiri "
    "dengan kolom minimal `bulan` (`YYYY-MM`), `arah` (`Masuk`/`Keluar`), dan `jumlah`."
)
