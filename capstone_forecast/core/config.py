"""Konfigurasi global modul capstone forecast — Simulasi Persuratan Desa (data sintetis).

Istilah yang digunakan sama persis dengan aplikasi ArsipKita:
- Arah surat: 'Masuk' / 'Keluar'
- Kategori: 'Umum' / 'Penting' (Rahasia dikecualikan dari analitik)
- Jenis surat: Undangan, Permohonan, Laporan, Berita acara, Lainnya
"""

import os

# ---- Kolom data mentah (skema tabel surat di aplikasi) ----
COL_CODE = "code"
COL_NAME = "name"
COL_TYPE = "type"
COL_CATEGORY = "category"
COL_LETTER_DATE = "letter_date"
COL_DIRECTION = "direction"
COL_SUMMARY = "summary"

# ---- Kolom agregasi bulanan ----
COL_BULAN = "bulan"       # format 'YYYY-MM'
COL_ARAH = "arah"         # 'Masuk' / 'Keluar'
COL_JUMLAH = "jumlah"     # integer

# ---- Arah surat (sama persis dengan aplikasi) ----
ARAH_MASUK = "Masuk"
ARAH_KELUAR = "Keluar"
SEMUA_ARAH = [ARAH_MASUK, ARAH_KELUAR]

# ---- Kategori (surat 'Rahasia' tidak ikut analitik) ----
KATEGORI_UMUM = "Umum"
KATEGORI_PENTING = "Penting"
KATEGORI_RAHASIA = "Rahasia"
KATEGORI_PUBLIK = [KATEGORI_UMUM, KATEGORI_PENTING]

# ---- Jenis surat (sama persis dengan aplikasi) ----
JENIS_SURAT = ["Undangan", "Permohonan", "Laporan", "Berita acara", "Lainnya"]

# ---- Data sintetis ----
DEFAULT_END_MONTH = "2026-11"
SYNTHETIC_MONTHS = 48
SYNTHETIC_SEED = 2026

# ---- Forecast ----
HORIZON_DEFAULT = 3   # bulan (sama dengan aplikasi)
HORIZON_MIN = 1
HORIZON_MAX = 6
N_FOLD_DEFAULT = 9    # jumlah origin rolling-origin CV (sama dengan notebook lama)
MIN_MONTHS_FOR_MODEL = 18
CONFIDENCE_LEVEL = 0.80   # ~80% interval (z ≈ 1.28)
Z_SCORE_80 = 1.2816
PRIMARY_METRIC = "RMSE"
ANOMALY_MIN_TRAIN = 24

# ---- Warna (selaras dengan AnalyticsPage.jsx & notebook lama) ----
WARNA_MASUK = "#245c43"
WARNA_KELUAR = "#8fbf9f"
WARNA_PREDIKSI = "#7c5fc4"
WARNA_AKTUAL = "#20332b"
WARNA_ANOMALI = "#d9483b"

# ---- Nama model (sama dengan notebook lama) ----
MODEL_NAIVE = "Naive"
MODEL_MA3 = "Moving Average 3"
MODEL_SEASONAL_NAIVE = "Musiman Naive"
MODEL_APLIKASI = "Rumus Aplikasi"
MODEL_HOLTWINTERS = "Holt-Winters"
MODEL_SARIMAX = "SARIMAX"

SEMUA_MODEL = [
    MODEL_NAIVE,
    MODEL_MA3,
    MODEL_SEASONAL_NAIVE,
    MODEL_APLIKASI,
    MODEL_HOLTWINTERS,
    MODEL_SARIMAX,
]

# ---- Path folder (relatif terhadap root capstone_forecast/) ----
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
ARTIFACTS_DIR = os.path.join(ROOT, "artifacts")
DOCS_DIR = os.path.join(ROOT, "docs")
NOTEBOOKS_DIR = os.path.join(ROOT, "notebooks")

CSV_BULANAN = os.path.join(DATA_DIR, "surat_bulanan_sintetis.csv")
CSV_DETAIL = os.path.join(DATA_DIR, "surat_sintetis_detail.csv")
CSV_LABEL_ANOMALI = os.path.join(DATA_DIR, "anomaly_labels.csv")
DATA_DICTIONARY = os.path.join(DATA_DIR, "data_dictionary.md")

HASIL_PERBANDINGAN = os.path.join(ARTIFACTS_DIR, "hasil_perbandingan_model.csv")
FORECAST_MASUK = os.path.join(ARTIFACTS_DIR, "forecast_masuk.json")
FORECAST_KELUAR = os.path.join(ARTIFACTS_DIR, "forecast_keluar.json")
FORECAST_WEB_COMPAT = os.path.join(ARTIFACTS_DIR, "forecast_web_compat.json")
ANOMALY_EVAL_JSON = os.path.join(ARTIFACTS_DIR, "anomaly_evaluation.json")

TABEL_PERBANDINGAN_MD = os.path.join(DOCS_DIR, "tabel_perbandingan_model.md")
DIAGRAM_ALUR_MD = os.path.join(DOCS_DIR, "diagram_alur_sistem.md")
