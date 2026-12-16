# Draf Laporan Tugas Akhir Capstone (Outline Bab 1–4)

> Dokumen ini disusun mengikuti struktur **Bab 1–4** pada *Briefing Capstone Project* (Data Science & Generative AI — Track A: Predictive Modeling). Seluruh metrik dan angka di bawah berasal dari hasil eksekusi aktual pada modul `capstone_forecast/`.

---

## BAB 1 — PENDAHULUAN

### 1.1 Latar Belakang
Pengelolaan administrasi persuratan di tingkat desa melibatkan pencatatan surat masuk dan surat keluar setiap hari dengan variasi beban kerja antarbulan (misalnya lonjakan pada periode musyawarah perencanaan desa di awal tahun maupun pelaporan di akhir tahun). Pada aplikasi arsip surat desa (**ArsipKita**), modul analitik yang sudah ada baru menyediakan prediksi untuk **total** gabungan surat menggunakan satu rumus sederhana (`simpleForecast` di `server/src/services/analytics.service.js`), sehingga belum memisahkan karakteristik surat `Masuk` dan `Keluar` serta belum memiliki mekanisme deteksi dini apabila terjadi lonjakan surat yang tidak wajar (*anomali*).

### 1.2 Tujuan
1. Membangun modul prediktif **multi-seri** yang memisahkan peramalan volume surat **`Masuk`** dan **`Keluar`** dengan memilih model terbaik untuk masing-masing seri.
2. Membandingkan performa **6 model deret waktu** menggunakan skema *rolling-origin cross-validation* dan metrik evaluasi yang seragam (`MAE`, `RMSE`, `MAPE`, `sMAPE`).
3. Mengimplementasikan fitur **deteksi anomali lonjakan** berbasis interval prediksi ~80% dan mengevaluasinya menggunakan *Precision*, *Recall*, serta *F1-Score*.
4. Menyajikan aplikasi interaktif berbasis **Python + Streamlit** yang siap di-deploy ke **Streamlit Cloud** dan dapat dicoba oleh pengguna di luar tim melalui unggahan CSV.

### 1.3 Manfaat
- **Bagi perangkat desa:** Membantu perencanaan beban kerja administrasi untuk 1–6 bulan ke depan secara terpisah antara surat masuk dan surat keluar, serta memberi peringatan dini saat volume surat melonjak di luar pola normal.
- **Bagi pengembang/penilai:** Menyediakan arsitektur modular (`capstone_forecast/`) yang terpisah dari data asli/rahasia desa namun tetap kompatibel dengan format JSON aplikasi utama.

### 1.4 Ruang Lingkup
- Seluruh data bawaan bersifat **sintetis/fiktif (48 bulan: `2022-12` s.d. `2026-11`)** dan tidak membaca database asli desa.
- Sesuai aturan privasi sistem, surat berkategori **`Rahasia`** dikecualikan sepenuhnya; analitik hanya mencakup kategori **`Umum`** dan **`Penting`**.
- Horizon prediksi default adalah **3 bulan** (dapat diatur **1–6 bulan** di aplikasi Streamlit).

---

## BAB 2 — METODOLOGI

### 2.1 Deskripsi Dataset
- **Sumber & Sifat Data:** Dataset sintetis dihasilkan oleh `capstone_forecast/data/generate_synthetic.py` yang meniru skema tabel `letters` (`code`, `name`, `type`, `category`, `letter_date`, `direction`, `summary`), kemudian diagregasi ke `data/surat_bulanan_sintetis.csv` (`96` baris untuk `48` bulan × `2` arah: `Masuk` dan `Keluar`; total `3.039` surat fiktif: `1.596` Masuk dan `1.443` Keluar).
- **Alasan Pemilihan 48 Bulan:** Model musiman tahunan (*Musiman Naive*, *Holt-Winters*, *SARIMAX*) membutuhkan minimal dua siklus tahunan penuh (`24` bulan) untuk mengestimasi pola musiman sehingga sisa `24` bulan berikutnya cukup untuk *rolling-origin cross-validation* dan evaluasi anomali.
- **Pola Data & Ground-Truth Anomali:** Tren naik bertahap, musiman tahunan (puncak awal tahun dan akhir tahun), keterkaitan *lag* 1–2 bulan dari `Masuk` ke `Keluar`, *noise* Poisson, serta **5 lonjakan anomali** terkontrol pada paruh evaluasi (`data/anomaly_labels.csv`). Rincian kolom terdokumentasi di `data/data_dictionary.md`.

### 2.2 Tahapan Project
1. **Persiapan & Preprocessing (`core/data.py`):** Validasi kolom wajib (`bulan`, `arah`, `jumlah`), format `YYYY-MM`, pengisian bulan kosong menjadi `0`, dan pemisahan seri `Masuk` serta `Keluar`.
2. **Eksplorasi Data (`notebooks/capstone_forecast.ipynb`, `pages/1_Data_dan_EDA.py`):** Analisis tren, musiman, korelasi *lag* `Masuk → Keluar`, dan komposisi jenis/kategori.
3. **Eksperimen & Evaluasi Model (`core/models.py`, `core/evaluation.py`):** Pengujian 6 model dengan antarmuka seragam `fit`/`predict(horizon)` via *rolling-origin CV* (`9` origin × horizon `3` bulan = `27` titik uji per seri).
4. **Deteksi Anomali (`core/anomaly.py`):** Pengujian *out-of-sample rolling 1-step-ahead* (melatih model terbaik hanya pada data masa lalu `series[:t]`, memprediksi bulan `t`, dan menandai anomali bila `aktual > upper_80`).
5. **Pengembangan & Deployment Aplikasi (`app.py`, `pages/`):** Aplikasi multi-halaman Streamlit dengan `@st.cache_data`, unggahan CSV eksternal, dan ekspor artefak JSON/CSV.

### 2.3 Tools dan Teknologi
- **Bahasa Pemrograman:** Python 3.12
- **Manipulasi Data & Numerik:** `pandas==2.2.2`, `numpy==1.26.4`
- **Pemodelan Deret Waktu & Evaluasi:** `statsmodels==0.14.4` (*Holt-Winters*, *SARIMAX*), `scikit-learn==1.4.2`
- **Visualisasi & Web App:** `streamlit==1.37.1`, `plotly==5.22.0`, `matplotlib==3.9.2` (notebook), `pyarrow==17.0.0`
- **Eksperimen:** Google Colab / Jupyter (`notebooks/capstone_forecast.ipynb`)

---

## BAB 3 — IMPLEMENTASI & HASIL

### 3.1 Preprocessing Data
- Pemeriksaan nilai hilang pada `3.039` surat fiktif menunjukkan `0` nilai kosong di seluruh kolom.
- Verifikasi aturan privasi memastikan `0` baris kategori `Rahasia` (hanya `Umum = 2.346` dan `Penting = 693`).
- Agregasi bulanan kontinu menghasilkan `48` titik waktu (`2022-12` s.d. `2026-11`) per arah tanpa celah bulan kosong.

### 3.2 Analisis & Insight EDA
1. **Tren Pertumbuhan:** Kedua seri menunjukkan tren kenaikan bertahap selama 48 bulan (`Masuk` rata-rata `33.2` surat/bulan, maks `68`; `Keluar` rata-rata `30.1` surat/bulan, maks `63`).
2. **Pola Musiman Tahunan:** Surat `Masuk` memuncak pada awal tahun (Januari–Februari) dan akhir tahun (November–Desember), sedangkan `Keluar` memuncak sedikit bergeser pada Februari–Maret dan Desember.
3. **Korelasi *Lag* `Masuk → Keluar`:** Grafik korelasi silang memperlihatkan hubungan positif antara surat `Masuk` pada bulan `t - 1` dan `t - 2` terhadap volume surat `Keluar` pada bulan `t`, mencerminkan surat keluar sebagai tindak lanjut surat masuk.
4. **Komposisi Jenis & Kategori:** Surat didominasi kategori `Umum` dibanding `Penting`, dengan jenis terbanyak `Permohonan` dan `Undangan`.

### 3.3 Hasil Pemodelan & Tabel Perbandingan Model
Evaluasi dilakukan dengan *rolling-origin cross-validation* (`9` origin × `3` bulan = `27` titik uji per seri). Metrik utama pemilihan adalah **`RMSE`** karena memberi penalti lebih besar pada kesalahan prediksi besar/lonjakan.

| Arah | Model | MAE | RMSE | MAPE (%) | sMAPE (%) | Terpilih |
|---|---|---:|---:|---:|---:|:---:|
| Masuk | **Holt-Winters** | **8.458** | **13.730** | **19.55** | **20.07** | **YA** |
| Masuk | Rumus Aplikasi | 8.687 | 13.995 | 19.97 | 21.11 | - |
| Masuk | Moving Average 3 | 11.210 | 14.980 | 28.36 | 27.09 | - |
| Masuk | SARIMAX | 12.387 | 16.826 | 29.37 | 28.17 | - |
| Masuk | Musiman Naive | 11.444 | 16.917 | 25.67 | 29.49 | - |
| Masuk | Naive | 13.630 | 18.671 | 34.21 | 31.21 | - |
| Keluar | **SARIMAX** | **12.337** | **15.617** | **39.31** | **34.83** | **YA** |
| Keluar | Holt-Winters | 12.809 | 15.977 | 43.63 | 35.82 | - |
| Keluar | Rumus Aplikasi | 14.124 | 17.002 | 46.57 | 39.91 | - |
| Keluar | Naive | 14.407 | 18.374 | 48.99 | 38.96 | - |
| Keluar | Musiman Naive | 12.852 | 18.723 | 38.44 | 33.75 | - |
| Keluar | Moving Average 3 | 17.049 | 19.826 | 58.54 | 47.32 | - |

**Alasan pemilihan model:**
- **Seri `Masuk` → Holt-Winters (`RMSE = 13.730`):** Menang karena menangkap komponen tren teredam + musiman aditif 12 bulan dengan stabil meski terdapat beberapa lonjakan historis, sedikit mengungguli *Rumus Aplikasi* (`RMSE = 13.995`).
- **Seri `Keluar` → SARIMAX (`RMSE = 15.617`):** Menang karena struktur autokorelasi dan musiman deret surat keluar lebih halus sehingga model ARIMA musiman `(1,1,1)(1,0,0,12)` menghasilkan kesalahan terkecil.

**Hasil Deteksi Anomali (Out-of-Sample Rolling, Interval ~80%):**
- **Masuk (`Holt-Winters`):** `TP=3, FP=2, FN=0, TN=19` → `Precision = 0.60`, `Recall = 1.00`, `F1 = 0.75`
- **Keluar (`SARIMAX`):** `TP=2, FP=3, FN=0, TN=19` → `Precision = 0.40`, `Recall = 1.00`, `F1 = 0.57`
- **Gabungan:** `TP=5, FP=5, FN=0, TN=38` → `Precision = 0.50`, `Recall = 1.00`, `F1 = 0.67`

### 3.4 Desain Sistem & Aplikasi Streamlit
- Diagram alur sistem dari input data hingga antarmuka web tersedia di `capstone_forecast/docs/diagram_alur_sistem.md`.
- Aplikasi Streamlit (`capstone_forecast/app.py` + `pages/1_Data_dan_EDA.py` s.d. `4_Deteksi_Anomali.py`) menyediakan visualisasi interaktif Plotly, slider horizon `1–6` bulan, tombol unduh CSV hasil prediksi/evaluasi, serta fitur **Unggah CSV Sendiri** (`bulan, arah, jumlah`) agar penilai di luar tim dapat menguji langsung dengan data lain.

---

## BAB 4 — PENUTUP & LAMPIRAN

### 4.1 Kesimpulan
1. Pemodelan terpisah per seri terbukti bermanfaat karena model terbaik untuk `Masuk` (**Holt-Winters**, `RMSE = 13.730`) berbeda dengan model terbaik untuk `Keluar` (**SARIMAX**, `RMSE = 15.617`).
2. Deteksi anomali berbasis batas atas interval prediksi ~80% secara *rolling out-of-sample* berhasil menangkap seluruh 5 lonjakan sintetis yang disisipkan (`Recall = 1.00`, `F1 = 0.67`).

### 4.2 Saran Pengembangan
- Menguji penambahan variabel eksogen jadwal kegiatan desa (seperti Musrenbang dan penyaluran bantuan) ke dalam SARIMAX ketika data riwayat non-rahasia sudah terkumpul lebih panjang.
- Menghubungkan keluaran `artifacts/forecast_web_compat.json` ke `server/data/forecast.json` pada aplikasi web utama ArsipKita bila siap digunakan di lingkungan produksi.

### 4.3 Daftar Lampiran yang Disertakan
1. Tautan Google Colab (`capstone_forecast/notebooks/capstone_forecast.ipynb`) dan tautan publik Streamlit Cloud (`Main file path: capstone_forecast/app.py`).
2. Screenshot 5 halaman Streamlit (Beranda, Data & EDA, Perbandingan Model, Prediksi, Deteksi Anomali).
3. Kode sumber (`capstone_forecast/`) dan berkas artefak (`artifacts/`).
