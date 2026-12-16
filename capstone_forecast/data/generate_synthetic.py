"""Generator data surat sintetis 48 bulan untuk modul Capstone Track A.

Semua nama desa, instansi, pengirim, kode surat, dan konten adalah FIKTIF.
Data ini tidak membaca atau menyalin database asli aplikasi ArsipKita,
serta mengecualikan kategori 'Rahasia' sepenuhnya.

Skema data mentah (selaras dengan tabel 'letters' di schema.sql):
    code, name, type, category, letter_date, direction, summary

Output:
    - data/surat_sintetis_detail.csv   : data level dokumen fiktif (48 bulan)
    - data/surat_bulanan_sintetis.csv  : agregasi bulanan per arah (bulan, arah, jumlah, rincian)
    - data/anomaly_labels.csv          : label ground-truth bulan lonjakan untuk evaluasi
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import timedelta
from pathlib import Path

import numpy as np
import pandas as pd

# Pastikan bisa dijalankan langsung via `python capstone_forecast/data/generate_synthetic.py`
_REPO_ROOT = Path(__file__).resolve().parent.parent.parent
if str(_REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(_REPO_ROOT))

from capstone_forecast.core.config import (  # noqa: E402
    ARAH_KELUAR,
    ARAH_MASUK,
    COL_ARAH,
    COL_BULAN,
    COL_CATEGORY,
    COL_CODE,
    COL_LETTER_DATE,
    COL_NAME,
    COL_SUMMARY,
    COL_TYPE,
    CSV_BULANAN,
    CSV_DETAIL,
    CSV_LABEL_ANOMALI,
    DATA_DIR,
    DEFAULT_END_MONTH,
    JENIS_SURAT,
    KATEGORI_PENTING,
    KATEGORI_UMUM,
    SYNTHETIC_MONTHS,
    SYNTHETIC_SEED,
)

# Seluruh entitas di bawah ini fiktif
PENGIRIM_FIKTIF = [
    "Andi Pratama", "Sari Wulandari", "Rudi Hartono", "Nina Kartika",
    "Bayu Nugroho", "Tika Permata", "Fajar Hidayat", "Wulan Safitri",
    "Eko Saputra", "Rani Kusuma",
]

INSTANSI_FIKTIF = [
    "Kecamatan Harapan (Fiktif)",
    "BPD Desa Mekarsari",
    "Posyandu Melati Simulasi",
    "Karang Taruna Nusantara",
    "Dinas Pemberdayaan Daerah",
    "Kelompok Tani Sejahtera",
    "Panitia Pembangunan RW 02",
    "Puskesmas Harapan Jaya",
]

TOPIK_BY_TYPE = {
    "Undangan": [
        "Undangan Musyawarah Perencanaan Desa",
        "Undangan Rapat Koordinasi Pembangunan",
        "Undangan Sosialisasi Kesehatan Lingkungan",
        "Undangan Evaluasi Program Triwulan",
    ],
    "Permohonan": [
        "Permohonan Data Kependudukan Agregat",
        "Permohonan Fasilitasi Balai Pertemuan",
        "Permohonan Bantuan Sarana Pertanian",
        "Permohonan Surat Pengantar Kegiatan",
    ],
    "Laporan": [
        "Laporan Bulanan Pelayanan Administrasi",
        "Laporan Kegiatan Posyandu Terpadu",
        "Laporan Realisasi Anggaran Simulasi",
        "Laporan Monitoring Kebersihan Lingkungan",
    ],
    "Berita acara": [
        "Berita Acara Serah Terima Pekerjaan",
        "Berita Acara Musyawarah Dusun",
        "Berita Acara Penyaluran Bantuan Pangan",
        "Berita Acara Verifikasi Lapangan",
    ],
    "Lainnya": [
        "Pemberitahuan Jadwal Kerja Bakti",
        "Edaran Kebersihan Lingkungan Permukiman",
        "Surat Tugas Pendampingan Lapangan",
        "Keterangan Domisili Kegiatan Sosial",
    ],
}

SUMMARY_TEMPLATE = {
    "Undangan": "Undangan fiktif terkait {topik} bersama {instansi}.",
    "Permohonan": "Permohonan fiktif mengenai {topik} untuk koordinasi dengan {instansi}.",
    "Laporan": "Laporan fiktif pelaksanaan {topik} yang disampaikan kepada {instansi}.",
    "Berita acara": "Berita acara fiktif hasil kesepakatan {topik} bersama {instansi}.",
    "Lainnya": "Surat administrasi fiktif mengenai {topik} terkait {instansi}.",
}

# Indeks musiman 12 bulan (Jan..Des)
# Masuk memuncak di awal tahun (Musrenbang/perencanaan) dan akhir tahun (pelaporan).
MUSIMAN_MASUK = {
    1: 1.32, 2: 1.18, 3: 1.10, 4: 0.94, 5: 0.88, 6: 0.86,
    7: 0.88, 8: 1.02, 9: 0.96, 10: 1.04, 11: 1.16, 12: 1.30,
}
# Keluar sedikit bergeser karena sebagian menindaklanjuti surat masuk.
MUSIMAN_KELUAR = {
    1: 1.08, 2: 1.24, 3: 1.18, 4: 1.02, 5: 0.92, 6: 0.88,
    7: 0.88, 8: 0.96, 9: 1.00, 10: 1.05, 11: 1.14, 12: 1.26,
}

# 5 lonjakan anomali terkontrol pada paruh evaluasi (indeks bulan >= 24)
# Disisipkan sebelum 4 bulan terakhir agar prediksi akhir tetap bersih dari efek spike sesaat.
ANOMALY_SCENARIOS = [
    (25, ARAH_MASUK, 30, "Lonjakan undangan rapat koordinasi & usulan Musrenbang mendadak"),
    (29, ARAH_KELUAR, 25, "Penerbitan massal surat pengantar dan edaran bantuan pangan"),
    (34, ARAH_MASUK, 32, "Gelombang permohonan administrasi & verifikasi program lintas instansi"),
    (39, ARAH_KELUAR, 27, "Pengiriman serentak laporan triwulan dan surat keterangan warga"),
    (43, ARAH_MASUK, 34, "Lonjakan mendadak permohonan data program pemberdayaan desa"),
]


def generate_monthly_counts_and_anomalies(
    n_bulan: int = SYNTHETIC_MONTHS,
    end_month: str = DEFAULT_END_MONTH,
    seed: int = SYNTHETIC_SEED,
) -> tuple[pd.PeriodIndex, np.ndarray, np.ndarray, pd.DataFrame]:
    """Bangkitkan cacah surat Masuk & Keluar 48 bulan + sisipkan 5 lonjakan anomali."""
    rng = np.random.default_rng(seed)
    periods = pd.period_range(end=pd.Period(end_month, freq="M"), periods=n_bulan, freq="M")

    masuk_base = np.zeros(n_bulan, dtype=int)
    masuk_expected = np.zeros(n_bulan, dtype=float)
    for i, per in enumerate(periods):
        faktor_tren = 1.0 + 0.009 * i
        lam_m = 24.0 * MUSIMAN_MASUK[per.month] * faktor_tren
        masuk_expected[i] = lam_m
        masuk_base[i] = max(5, int(rng.poisson(lam_m)))

    # Surat Keluar mengikuti Surat Masuk dengan jeda 1-2 bulan + komponen musiman mandiri
    keluar_base = np.zeros(n_bulan, dtype=int)
    keluar_expected = np.zeros(n_bulan, dtype=float)
    for i, per in enumerate(periods):
        faktor_tren = 1.0 + 0.007 * i
        lag1 = masuk_base[i - 1] if i >= 1 else masuk_expected[0]
        lag2 = masuk_base[i - 2] if i >= 2 else masuk_expected[0]
        lam_k = 0.36 * lag1 + 0.24 * lag2 + 8.5 * MUSIMAN_KELUAR[per.month] * faktor_tren
        keluar_expected[i] = lam_k
        keluar_base[i] = max(4, int(rng.poisson(lam_k)))

    masuk_final = masuk_base.copy()
    keluar_final = keluar_base.copy()
    label_rows = []

    for idx, arah, spike, keterangan in ANOMALY_SCENARIOS:
        if 0 <= idx < n_bulan:
            if arah == ARAH_MASUK:
                baseline = round(float(masuk_expected[idx]), 1)
                masuk_final[idx] += spike
                aktual = int(masuk_final[idx])
            else:
                baseline = round(float(keluar_expected[idx]), 1)
                keluar_final[idx] += spike
                aktual = int(keluar_final[idx])
            label_rows.append(
                {
                    COL_BULAN: str(periods[idx]),
                    COL_ARAH: arah,
                    "is_anomaly": 1,
                    "baseline_harapan": baseline,
                    "lonjakan_tambahan": int(spike),
                    "jumlah_aktual": aktual,
                    "keterangan": keterangan,
                }
            )

    df_label = pd.DataFrame(label_rows).sort_values([COL_BULAN, COL_ARAH]).reset_index(drop=True)
    return periods, masuk_final, keluar_final, df_label


def generate_letters_detail(
    periods: pd.PeriodIndex,
    masuk_counts: np.ndarray,
    keluar_counts: np.ndarray,
    seed: int = SYNTHETIC_SEED,
) -> pd.DataFrame:
    """Bangkitkan catatan surat individual fiktif yang konsisten dengan cacah bulanan."""
    rng = np.random.default_rng(seed + 1)
    p_type_masuk = np.array([0.28, 0.34, 0.14, 0.10, 0.14])
    p_type_keluar = np.array([0.28, 0.18, 0.24, 0.18, 0.12])
    code_prefix_map = {
        "Undangan": "005",
        "Permohonan": "400",
        "Laporan": "141",
        "Berita acara": "094",
        "Lainnya": "470",
    }

    baris = []
    seq = 1
    for i, per in enumerate(periods):
        for arah, n_surat, p_type in (
            (ARAH_MASUK, int(masuk_counts[i]), p_type_masuk),
            (ARAH_KELUAR, int(keluar_counts[i]), p_type_keluar),
        ):
            for _ in range(n_surat):
                tipe = str(rng.choice(JENIS_SURAT, p=p_type))
                p_penting = 0.40 if tipe == "Laporan" else (0.26 if tipe == "Permohonan" else 0.15)
                kategori = KATEGORI_PENTING if rng.random() < p_penting else KATEGORI_UMUM
                hari = int(rng.integers(0, per.days_in_month))
                tgl = per.to_timestamp() + timedelta(days=hari)
                instansi = str(rng.choice(INSTANSI_FIKTIF))
                pengirim = str(rng.choice(PENGIRIM_FIKTIF))
                topik = str(rng.choice(TOPIK_BY_TYPE[tipe]))
                prefix = code_prefix_map[tipe]
                code = f"SIM/{prefix}/{seq:04d}/{per.year}"
                seq += 1
                name = f"{topik} - {instansi if arah == ARAH_MASUK else pengirim}"
                summary = SUMMARY_TEMPLATE[tipe].format(topik=topik.lower(), instansi=instansi)
                baris.append(
                    {
                        COL_CODE: code,
                        COL_NAME: name,
                        COL_TYPE: tipe,
                        COL_CATEGORY: kategori,
                        COL_LETTER_DATE: tgl.strftime("%Y-%m-%d"),
                        "direction": arah,
                        COL_SUMMARY: summary,
                    }
                )

    df_detail = pd.DataFrame(baris).sort_values([COL_LETTER_DATE, COL_CODE]).reset_index(drop=True)
    return df_detail


def agregasi_bulanan(df_detail: pd.DataFrame) -> pd.DataFrame:
    """Agregasi data surat detail menjadi CSV bulanan per arah (bulan, arah, jumlah, rincian)."""
    df = df_detail.copy()
    df[COL_BULAN] = pd.to_datetime(df[COL_LETTER_DATE]).dt.strftime("%Y-%m")
    periods = sorted(df[COL_BULAN].unique())

    rows = []
    for ym in periods:
        for arah in (ARAH_MASUK, ARAH_KELUAR):
            sub = df[(df[COL_BULAN] == ym) & (df["direction"] == arah)]
            rows.append(
                {
                    COL_BULAN: ym,
                    COL_ARAH: arah,
                    "jumlah": int(len(sub)),
                    "umum": int((sub[COL_CATEGORY] == KATEGORI_UMUM).sum()),
                    "penting": int((sub[COL_CATEGORY] == KATEGORI_PENTING).sum()),
                    "undangan": int((sub[COL_TYPE] == "Undangan").sum()),
                    "permohonan": int((sub[COL_TYPE] == "Permohonan").sum()),
                    "berita_acara": int((sub[COL_TYPE] == "Berita acara").sum()),
                    "laporan": int((sub[COL_TYPE] == "Laporan").sum()),
                    "lainnya": int((sub[COL_TYPE] == "Lainnya").sum()),
                }
            )
    return pd.DataFrame(rows)


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate 48 bulan data surat sintetis.")
    parser.add_argument("--months", type=int, default=SYNTHETIC_MONTHS)
    parser.add_argument("--end-month", type=str, default=DEFAULT_END_MONTH)
    parser.add_argument("--seed", type=int, default=SYNTHETIC_SEED)
    args = parser.parse_args()

    os.makedirs(DATA_DIR, exist_ok=True)
    print(f">>> Menghasilkan data surat sintetis ({args.months} bulan, akhir {args.end_month})...")

    periods, masuk_cnt, keluar_cnt, df_label = generate_monthly_counts_and_anomalies(
        n_bulan=args.months, end_month=args.end_month, seed=args.seed
    )
    df_detail = generate_letters_detail(periods, masuk_cnt, keluar_cnt, seed=args.seed)
    df_bulanan = agregasi_bulanan(df_detail)

    df_detail.to_csv(CSV_DETAIL, index=False)
    df_bulanan.to_csv(CSV_BULANAN, index=False)
    df_label.to_csv(CSV_LABEL_ANOMALI, index=False)

    print(f"    Disimpan: {CSV_DETAIL} ({len(df_detail)} surat fiktif)")
    print(f"    Disimpan: {CSV_BULANAN} ({len(df_bulanan)} baris bulanan)")
    print(f"    Disimpan: {CSV_LABEL_ANOMALI} ({len(df_label)} label anomali)")
    for arah in (ARAH_MASUK, ARAH_KELUAR):
        sub = df_bulanan[df_bulanan[COL_ARAH] == arah]
        print(f"    {arah}: total={int(sub['jumlah'].sum())}, rata-rata={sub['jumlah'].mean():.1f}/bulan")


if __name__ == "__main__":
    main()
