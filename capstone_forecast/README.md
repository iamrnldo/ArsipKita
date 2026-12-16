# Capstone Track A — Prediksi Volume Surat Masuk vs Keluar + Deteksi Anomali

Modul *Predictive Modeling* berbasis **Python + Streamlit** yang ditambahkan ke proyek **Sistem Persuratan Desa (ArsipKita)** tanpa mengubah kode aplikasi utama (`client/`, `server/`, `database/`).

> ⚠️ **Catatan Privasi & Data:** Seluruh data bawaan pada modul ini adalah **data sintetis / fiktif (48 bulan)** yang dihasilkan oleh `data/generate_synthetic.py`. Tidak ada data surat asli desa yang dibaca atau disalin, dan kategori `Rahasia` dikecualikan sepenuhnya.

---

## 1. Deskripsi Dataset
- **Rentang waktu:** 48 bulan lengkap (`2022-12` s.d. `2026-11`, 96 baris bulanan untuk arah `Masuk` dan `Keluar`; 3.039 surat fiktif).
- **Alasan 48 bulan:** Model musiman tahunan (*Musiman Naive*, *Holt-Winters*, dan *SARIMAX*) memerlukan minimal 2 siklus tahunan (24 bulan) agar parameter musiman terestimasi dan *rolling-origin cross-validation* pada sisa bulan berikutnya bermakna.
- **Karakteristik data:** Tren naik perlahan, pola musiman tahunan (puncak awal tahun saat perencanaan/Musrenbang dan akhir tahun saat pelaporan), surat `Keluar` mengikuti `Masuk` dengan jeda (*lag*) 1–2 bulan, *noise* Poisson, serta 5 lonjakan anomali terkontrol yang dicatat dalam `data/anomaly_labels.csv`.
- Dokumentasi lengkap kolom tersedia di [`data/data_dictionary.md`](data/data_dictionary.md).

## 2. Tahapan Project
1. **Eksplorasi & Preprocessing (`core/data.py`):** Validasi format CSV (`bulan, arah, jumlah`), normalisasi periode `YYYY-MM`, pengisian bulan kosong, dan pemisahan seri `Masuk` vs `Keluar`.
2. **EDA (`notebooks/capstone_forecast.ipynb`, `pages/1_Data_dan_EDA.py`):** Analisis tren bulanan, pola musiman per bulan kalender, korelasi silang *lag* `Masuk → Keluar`, dan komposisi jenis/kategori.
3. **Modeling & Cross-Validation (`core/models.py`, `core/evaluation.py`):** Evaluasi 6 model (*Naive*, *Moving Average 3*, *Musiman Naive*, *Rumus Aplikasi* hasil port dari `simpleForecast` di `analytics.service.js`, *Holt-Winters*, *SARIMAX*) menggunakan *rolling-origin CV* (9 origin × horizon 3 bulan) dengan metrik seragam `MAE`, `RMSE`, `MAPE (%)`, dan `sMAPE (%)`.
4. **Pemilihan Model Terbaik per Seri & Prediksi (`pages/3_Prediksi.py`):** Memilih model dengan `RMSE` terkecil secara terpisah untuk `Masuk` dan `Keluar`, memprediksi horizon 1–6 bulan (default 3 bulan) lengkap dengan interval ~80%.
5. **Deteksi Anomali Lonjakan (`core/anomaly.py`, `pages/4_Deteksi_Anomali.py`):** Deteksi *out-of-sample rolling 1-step-ahead* apabila realisasi melampaui batas atas interval prediksi ~80% (atau *Z-Score* residual), dievaluasi terhadap `data/anomaly_labels.csv` dengan `Precision`, `Recall`, dan `F1-Score`.

## 3. Tools dan Teknologi
- **Bahasa & Runtime:** Python 3.12
- **Pengolahan Data & Pemodelan:** `pandas==2.2.2`, `numpy==1.26.4`, `statsmodels==0.14.4` (Holt-Winters & SARIMAX), `scikit-learn==1.4.2`
- **Visualisasi & Aplikasi Web:** `streamlit==1.37.1`, `plotly==5.22.0`, `matplotlib==3.9.2` (di notebook)
- **Notebook Eksperimen:** Google Colab / Jupyter (`notebooks/capstone_forecast.ipynb`)

## 4. Ringkasan Hasil Perbandingan Model & Anomali
Tabel siap tempel untuk Bab 3.3 laporan tersedia di [`docs/tabel_perbandingan_model.md`](docs/tabel_perbandingan_model.md) dan [`artifacts/hasil_perbandingan_model.csv`](artifacts/hasil_perbandingan_model.csv).

- **Seri `Masuk` (Terpilih: `Holt-Winters`):** `MAE = 8.458`, `RMSE = 13.730`, `MAPE = 19.55%`, `sMAPE = 20.07%`
- **Seri `Keluar` (Terpilih: `SARIMAX`):** `MAE = 12.337`, `RMSE = 15.617`, `MAPE = 39.31%`, `sMAPE = 34.83%`
- **Deteksi Anomali Gabungan (Interval ~80%):** `TP = 5`, `FP = 5`, `FN = 0`, `Precision = 0.50`, `Recall = 1.00`, `F1-Score = 0.67`

> **Alasan pemilihan `RMSE`:** RMSE memberi penalti lebih besar pada kesalahan prediksi bernilai besar (lonjakan), sehingga lebih sesuai untuk perencanaan beban kerja administrasi dan deteksi anomali.

## 5. Cara Menjalankan Lokal
```powershell
# Dari root proyek desa-tebalo-app
pip install -r capstone_forecast/requirements.txt

# (Opsional) Regenerasi data sintetis & artefak
python capstone_forecast/data/generate_synthetic.py
python -m capstone_forecast.generate_artifacts

# Jalankan aplikasi Streamlit
streamlit run capstone_forecast/app.py
```
Aplikasi terbuka di `http://localhost:8501`.

## 6. Cara Deploy ke Streamlit Cloud
1. Push repositori ke GitHub (pastikan `.gitignore` aktif dan tidak ada file rahasia/data asli).
2. Buka [share.streamlit.io](https://share.streamlit.io) → **New app**.
3. Isi konfigurasi:
   - **Repository:** `<akun>/<repo-anda>`
   - **Branch:** `main`
   - **Main file path:** `capstone_forecast/app.py`
4. Klik **Deploy**. Streamlit Cloud otomatis menginstal `capstone_forecast/requirements.txt` (atau `requirements.txt` jika diletakkan di root saat deploy terpisah).

## 7. Daftar Screenshot untuk Lampiran Laporan
1. **Beranda (`app.py`):** KPI ringkas, disclaimer data sintetis, dan model terbaik per seri.
2. **Halaman 1 (`1_Data_dan_EDA.py`):** Grafik tren Masuk vs Keluar, pola musiman Jan–Des, dan grafik korelasi *lag* 1–2 bulan.
3. **Halaman 2 (`2_Perbandingan_Model.py`):** Tabel metrik 6 model per seri dengan model terbaik tersorot + grafik perbandingan RMSE.
4. **Halaman 3 (`3_Prediksi.py`):** Grafik prediksi Masuk & Keluar dengan pita interval ~80% dan tabel hasil unduhan CSV.
5. **Halaman 4 (`4_Deteksi_Anomali.py`):** Grafik penanda titik merah anomali lonjakan beserta metrik `Precision`, `Recall`, dan `F1-Score`.

## 8. Integrasi Opsional dengan Aplikasi Web Utama (Fase 6)
File `artifacts/forecast_web_compat.json` diekspor dalam format yang sama persis dengan `server/data/forecast.json` yang dibaca oleh fungsi `readColabForecast()` di `server/src/services/analytics.service.js` (`generated_at`, `model`, `series`, `metric`, `forecast[]`).

Untuk menampilkan prediksi gabungan pada menu **Analitik** di aplikasi web utama di kemudian hari, salin file kompatibel tersebut ke `server/data/forecast.json` (tanpa mengubah controller atau `AnalyticsPage.jsx`). Saat ini file di `server/data/` sengaja tidak ditimpa.

## 9. Asumsi Modul
- Kolom CSV unggahan eksternal minimal berisi `bulan` (`YYYY-MM`), `arah` (`Masuk`/`Keluar`), dan `jumlah` (numerik `>= 0`).
- Panjang deret minimal untuk evaluasi CV adalah 18 bulan; bila lebih pendek dari 24 bulan, *Holt-Winters* dan *SARIMAX* otomatis menggunakan *fallback* non-musiman/MA-3 agar tidak gagal.
