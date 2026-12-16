"""Loader, validasi, dan agregasi data surat bulanan per arah (Masuk / Keluar).

Semua fungsi bekerja pada data SINTETIS atau CSV unggahan pengguna.
Tidak ada pembacaan database atau data surat asli desa.
"""

from __future__ import annotations

import os
import re
from typing import IO, Tuple, Union

import pandas as pd

from .config import (
    ARAH_KELUAR,
    ARAH_MASUK,
    COL_ARAH,
    COL_BULAN,
    COL_JUMLAH,
    CSV_BULANAN,
    MIN_MONTHS_FOR_MODEL,
)

MONTH_PATTERN = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


class DataValidationError(ValueError):
    """Error validasi format CSV agar tampil ramah di antarmuka Streamlit."""


def validasi_format_upload(df: pd.DataFrame) -> Tuple[bool, str]:
    """Validasi CSV bulanan (kolom wajib: bulan, arah, jumlah)."""
    if df is None or df.empty:
        return False, "Berkas CSV kosong. Pastikan terdapat baris data."

    df = df.rename(columns={c: str(c).strip().lower() for c in df.columns})
    required = [COL_BULAN, COL_ARAH, COL_JUMLAH]
    missing = [c for c in required if c not in df.columns]
    if missing:
        return False, (
            f"Kolom wajib tidak ditemukan: {', '.join(missing)}. "
            "Format CSV harus memiliki kolom: bulan, arah, jumlah."
        )

    bulan_vals = df[COL_BULAN].astype(str).str.strip()
    bad_bulan = bulan_vals[~bulan_vals.str.match(MONTH_PATTERN)]
    if len(bad_bulan) > 0:
        contoh = bad_bulan.iloc[0]
        return False, (
            f"Format kolom '{COL_BULAN}' harus YYYY-MM (contoh: 2025-01). "
            f"Ditemukan nilai tidak valid: '{contoh}'."
        )

    arah_vals = df[COL_ARAH].astype(str).str.strip()
    bad_arah = arah_vals[~arah_vals.isin([ARAH_MASUK, ARAH_KELUAR])]
    if len(bad_arah) > 0:
        return False, (
            f"Kolom '{COL_ARAH}' hanya boleh berisi '{ARAH_MASUK}' atau '{ARAH_KELUAR}'. "
            f"Ditemukan: {bad_arah.unique().tolist()}"
        )

    jumlah_num = pd.to_numeric(df[COL_JUMLAH], errors="coerce")
    if jumlah_num.isna().any():
        return False, f"Kolom '{COL_JUMLAH}' harus berisi bilangan numerik."
    if (jumlah_num < 0).any():
        return False, f"Kolom '{COL_JUMLAH}' tidak boleh bernilai negatif."

    return True, ""


def normalisasi_bulanan(df: pd.DataFrame) -> pd.DataFrame:
    """Bersihkan tipe data, gabungkan duplikat (bulan, arah), dan urutkan kronologis."""
    clean = df.copy()
    clean.columns = [str(c).strip().lower() for c in clean.columns]

    ok, msg = validasi_format_upload(clean)
    if not ok:
        raise DataValidationError(msg)

    clean[COL_BULAN] = clean[COL_BULAN].astype(str).str.strip()
    clean[COL_ARAH] = clean[COL_ARAH].astype(str).str.strip()
    clean[COL_JUMLAH] = pd.to_numeric(clean[COL_JUMLAH], errors="coerce").round().astype(int)

    optional_num_cols = [
        c for c in ["umum", "penting", "undangan", "permohonan", "berita_acara", "laporan", "lainnya"]
        if c in clean.columns
    ]
    for col in optional_num_cols:
        clean[col] = pd.to_numeric(clean[col], errors="coerce").fillna(0).round().astype(int)

    agg_dict = {COL_JUMLAH: "sum", **{c: "sum" for c in optional_num_cols}}
    clean = (
        clean.groupby([COL_BULAN, COL_ARAH], as_index=False)
        .agg(agg_dict)
        .sort_values([COL_BULAN, COL_ARAH])
        .reset_index(drop=True)
    )
    return clean


def load_bulanan(source: Union[str, os.PathLike, IO] = CSV_BULANAN) -> pd.DataFrame:
    """Baca CSV agregasi bulanan dari path lokal atau stream file upload."""
    if isinstance(source, (str, os.PathLike)) and not os.path.exists(source):
        raise FileNotFoundError(f"File data bulanan tidak ditemukan: {source}")

    df = pd.read_csv(source, dtype={COL_BULAN: str, COL_ARAH: str})
    return normalisasi_bulanan(df)


def pivot_per_arah(df: pd.DataFrame) -> Tuple[pd.Series, pd.Series]:
    """Ubah format panjang menjadi dua Series waktu (Masuk & Keluar) berindeks bulanan MS.

    Bulan yang hilang di tengah rentang diisi 0 agar selaras dengan buildMonthlySeries().
    """
    if df.empty:
        empty = pd.Series(dtype=float)
        return empty.rename(ARAH_MASUK), empty.rename(ARAH_KELUAR)

    tmp = df.copy()
    tmp["_ts"] = pd.to_datetime(tmp[COL_BULAN] + "-01", format="%Y-%m-%d")

    masuk = (
        tmp[tmp[COL_ARAH] == ARAH_MASUK]
        .set_index("_ts")[COL_JUMLAH]
        .sort_index()
        .astype(float)
        .rename(ARAH_MASUK)
    )
    keluar = (
        tmp[tmp[COL_ARAH] == ARAH_KELUAR]
        .set_index("_ts")[COL_JUMLAH]
        .sort_index()
        .astype(float)
        .rename(ARAH_KELUAR)
    )

    full_range = pd.date_range(tmp["_ts"].min(), tmp["_ts"].max(), freq="MS")
    masuk = masuk.reindex(full_range, fill_value=0.0)
    keluar = keluar.reindex(full_range, fill_value=0.0)
    return masuk, keluar


def cek_kelayakan_panjang(series: pd.Series, min_months: int = MIN_MONTHS_FOR_MODEL) -> Tuple[bool, str]:
    """Pastikan panjang deret cukup untuk evaluasi rolling-origin CV."""
    n = len(series)
    if n < min_months:
        return False, (
            f"Data hanya memiliki {n} bulan untuk seri '{series.name}'. "
            f"Minimal diperlukan {min_months} bulan agar evaluasi model bermakna."
        )
    return True, ""


def gabungkan_total(masuk: pd.Series, keluar: pd.Series) -> pd.Series:
    """Gabungkan dua seri menjadi total per bulan."""
    return (masuk + keluar).rename("Total")
