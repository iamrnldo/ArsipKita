"""Helper UI bersama, caching (@st.cache_data), dan manajemen dataset upload untuk Streamlit."""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Tuple

import pandas as pd
import streamlit as st

_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.anomaly import run_deteksi_dan_evaluasi  # noqa: E402
from capstone_forecast.core.config import (  # noqa: E402
    ANOMALY_EVAL_JSON,
    ARAH_KELUAR,
    ARAH_MASUK,
    COL_ARAH,
    COL_BULAN,
    COL_JUMLAH,
    CSV_BULANAN,
    CSV_LABEL_ANOMALI,
    FORECAST_KELUAR,
    FORECAST_MASUK,
    HASIL_PERBANDINGAN,
    HORIZON_DEFAULT,
    N_FOLD_DEFAULT,
)
from capstone_forecast.core.data import (  # noqa: E402
    DataValidationError,
    cek_kelayakan_panjang,
    load_bulanan,
    pivot_per_arah,
)
from capstone_forecast.core.evaluation import evaluasi_model_semua  # noqa: E402
from capstone_forecast.core.models import get_model  # noqa: E402


@st.cache_data(show_spinner=False)
def cached_load_default() -> pd.DataFrame:
    return load_bulanan(CSV_BULANAN)


@st.cache_data(show_spinner=False)
def cached_load_anomaly_labels() -> pd.DataFrame:
    if os.path.exists(CSV_LABEL_ANOMALI):
        return pd.read_csv(CSV_LABEL_ANOMALI)
    return pd.DataFrame()


@st.cache_data(show_spinner=False)
def cached_load_default_artifacts() -> dict:
    """Muat artefak pra-komputasi untuk waktu muat instan pada data default."""
    out = {}
    if os.path.exists(HASIL_PERBANDINGAN):
        out["comparison"] = pd.read_csv(HASIL_PERBANDINGAN)
    if os.path.exists(FORECAST_MASUK):
        with open(FORECAST_MASUK, encoding="utf-8") as f:
            out["fc_masuk"] = json.load(f)
    if os.path.exists(FORECAST_KELUAR):
        with open(FORECAST_KELUAR, encoding="utf-8") as f:
            out["fc_keluar"] = json.load(f)
    if os.path.exists(ANOMALY_EVAL_JSON):
        with open(ANOMALY_EVAL_JSON, encoding="utf-8") as f:
            out["anomaly_eval"] = json.load(f)
    return out


@st.cache_data(show_spinner="Menjalankan evaluasi rolling-origin CV untuk 6 model...")
def cached_evaluate_series(csv_payload: str, arah: str, horizon: int = HORIZON_DEFAULT, n_fold: int = N_FOLD_DEFAULT) -> pd.DataFrame:
    from io import StringIO
    df = load_bulanan(StringIO(csv_payload))
    masuk, keluar = pivot_per_arah(df)
    series = masuk if arah == ARAH_MASUK else keluar
    tabel, _ = evaluasi_model_semua(series, horizon=horizon, n_fold=n_fold)
    return tabel


@st.cache_data(show_spinner="Menjalankan deteksi anomali out-of-sample...")
def cached_anomaly_detection(
    csv_payload: str,
    arah: str,
    model_name: str,
    metode: str,
    z_threshold: float,
    include_labels: bool,
) -> dict:
    from io import StringIO
    df = load_bulanan(StringIO(csv_payload))
    masuk, keluar = pivot_per_arah(df)
    series = masuk if arah == ARAH_MASUK else keluar
    label_df = cached_load_anomaly_labels() if include_labels else pd.DataFrame()
    return run_deteksi_dan_evaluasi(
        series=series,
        model_name=model_name,
        arah=arah,
        label_df=label_df,
        metode=metode,
        z_threshold=z_threshold,
    )


def get_best_models(df: pd.DataFrame, is_custom: bool) -> Tuple[str, str]:
    """Kembalikan (best_model_masuk, best_model_keluar)."""
    if not is_custom:
        arts = cached_load_default_artifacts()
        if "fc_masuk" in arts and "fc_keluar" in arts:
            return arts["fc_masuk"]["model"], arts["fc_keluar"]["model"]

    payload = df.to_csv(index=False)
    tbl_m = cached_evaluate_series(payload, ARAH_MASUK)
    tbl_k = cached_evaluate_series(payload, ARAH_KELUAR)
    best_m = str(tbl_m.iloc[0]["Model"]) if len(tbl_m) else "Naive"
    best_k = str(tbl_k.iloc[0]["Model"]) if len(tbl_k) else "Naive"
    return best_m, best_k


def render_sidebar_and_get_data() -> Tuple[pd.DataFrame, bool, str]:
    """Tampilkan kontrol sumber data di sidebar dan kembalikan (df, is_custom, label_sumber)."""
    with st.sidebar:
        st.subheader("Sumber Data")
        mode = st.radio(
            "Pilih dataset:",
            options=["Data Sintetis (48 bulan)", "Unggah CSV Sendiri"],
            key="dataset_mode_radio",
        )

        if mode == "Unggah CSV Sendiri":
            uploaded = st.file_uploader(
                "Unggah CSV bulanan (kolom: bulan, arah, jumlah)",
                type=["csv"],
                key="csv_uploader_widget",
                help="Format wajib: bulan (YYYY-MM), arah (Masuk/Keluar), jumlah (angka >= 0).",
            )
            if uploaded is not None:
                try:
                    df_up = load_bulanan(uploaded)
                    masuk, keluar = pivot_per_arah(df_up)
                    ok_m, msg_m = cek_kelayakan_panjang(masuk)
                    ok_k, msg_k = cek_kelayakan_panjang(keluar)
                    if not ok_m or not ok_k:
                        st.warning(msg_m if not ok_m else msg_k)
                    st.session_state["custom_df"] = df_up
                    st.session_state["custom_name"] = uploaded.name
                    st.success(f"Berhasil memuat `{uploaded.name}` ({len(df_up)} baris).")
                except DataValidationError as err:
                    st.error(f"Format CSV tidak valid: {err}")
                except Exception as err:
                    st.error(f"Gagal membaca CSV: {err}")

            if "custom_df" in st.session_state:
                df_active = st.session_state["custom_df"]
                name = st.session_state.get("custom_name", "Unggahan pengguna")
                st.caption(f"Aktif: **{name}**")
                return df_active, True, name

            st.info("Belum ada CSV valid diunggah. Menampilkan data sintetis sementara.")

        # Template CSV untuk diunduh pengguna eksternal
        df_default = cached_load_default()
        template_csv = df_default[[COL_BULAN, COL_ARAH, COL_JUMLAH]].head(24).to_csv(index=False).encode("utf-8")
        st.download_button(
            "Unduh contoh format CSV",
            data=template_csv,
            file_name="contoh_surat_bulanan.csv",
            mime="text/csv",
            use_container_width=True,
        )
        st.divider()
        st.caption(
            "Aturan privasi: Data pada modul ini sepenuhnya sintetis/publik. "
            "Kategori **Rahasia** dikecualikan dari seluruh analitik."
        )

    return df_default, False, "Data Sintetis 48 Bulan (2022-12 s.d. 2026-11)"


def render_privacy_banner(sumber_label: str, is_custom: bool) -> None:
    if is_custom:
        st.info(f"Sumber data aktif: **Unggahan Pengguna ({sumber_label})**. Pastikan tidak mengunggah data sensitif/Rahasia.")
    else:
        st.warning(
            "**Disclaimer Data Sintetis:** Seluruh data default adalah data simulasi/fiktif 48 bulan "
            "(`generate_synthetic.py`). Tidak ada data surat asli desa yang digunakan."
        )


def _pyarrow_ready() -> bool:
    try:
        import pyarrow  # noqa: F401
        return True
    except Exception:
        return False


def render_table(df: pd.DataFrame, hide_index: bool = True) -> None:
    """Tampilkan DataFrame via st.dataframe bila pyarrow kompatibel, atau fallback HTML bersih."""
    if _pyarrow_ready():
        st.dataframe(df, use_container_width=True, hide_index=hide_index)
        return
    html_table = df.to_html(index=(not hide_index), border=0, classes="cap-tbl")
    st.markdown(
        f"""
        <div style="overflow-x:auto; border:1px solid #e2e8f0; border-radius:8px; max-height:420px; overflow-y:auto;">
          <style>
            .cap-tbl {{ width:100%; border-collapse:collapse; font-size:0.9rem; }}
            .cap-tbl th {{ background:#f8fafc; text-align:left; padding:8px 12px; border-bottom:1px solid #e2e8f0; position:sticky; top:0; }}
            .cap-tbl td {{ padding:7px 12px; border-bottom:1px solid #f1f5f9; }}
            .cap-tbl tr:hover td {{ background:#f8fafc; }}
          </style>
          {html_table}
        </div>
        """,
        unsafe_allow_html=True,
    )
