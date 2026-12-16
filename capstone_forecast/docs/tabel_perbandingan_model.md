# Tabel Perbandingan Model & Evaluasi (Siap Tempel Bab 3.3)

- **Tanggal generasi:** 2026-11-28
- **Metode evaluasi forecasting:** *Rolling-origin cross-validation* (9 origin × horizon 3 bulan = 27 titik uji per seri).
- **Metrik utama pemilihan model:** `RMSE` (dipilih karena memberi penalti lebih besar terhadap galat besar/lonjakan sehingga relevan bagi perencanaan beban kerja dan deteksi anomali).

## 1. Perbandingan 6 Model per Seri (Masuk & Keluar)

| Arah | Model | MAE | RMSE | MAPE (%) | sMAPE (%) | Terpilih |
|---|---|---:|---:|---:|---:|:---:|
| Masuk | Holt-Winters | 8.458 | 13.730 | 19.55 | 20.07 | **YA** |
| Masuk | Rumus Aplikasi | 8.687 | 13.995 | 19.97 | 21.11 | - |
| Masuk | Moving Average 3 | 11.210 | 14.980 | 28.36 | 27.09 | - |
| Masuk | SARIMAX | 12.387 | 16.826 | 29.37 | 28.17 | - |
| Masuk | Musiman Naive | 11.444 | 16.917 | 25.67 | 29.49 | - |
| Masuk | Naive | 13.630 | 18.671 | 34.21 | 31.21 | - |
| Keluar | SARIMAX | 12.337 | 15.617 | 39.31 | 34.83 | **YA** |
| Keluar | Holt-Winters | 12.809 | 15.977 | 43.63 | 35.82 | - |
| Keluar | Rumus Aplikasi | 14.124 | 17.002 | 46.57 | 39.91 | - |
| Keluar | Naive | 14.407 | 18.374 | 48.99 | 38.96 | - |
| Keluar | Musiman Naive | 12.852 | 18.723 | 38.44 | 33.75 | - |
| Keluar | Moving Average 3 | 17.049 | 19.826 | 58.54 | 47.32 | - |

## 2. Alasan Pemilihan Model Terbaik per Seri

- **Seri Masuk → Holt-Winters** (`RMSE = 13.730`, `MAE = 8.458`, `MAPE = 19.55%`): Model terpilih menghasilkan galat RMSE terkecil di antara enam kandidat pada jendela *rolling-origin CV* karena mampu meredam fluktuasi lonjakan musiman tanpa *overfitting*.
- **Seri Keluar → SARIMAX** (`RMSE = 15.617`, `MAE = 12.337`, `MAPE = 39.31%`): Model terpilih menghasilkan RMSE paling rendah pada deret surat keluar yang relatif lebih halus karena mengikuti surat masuk dengan jeda 1–2 bulan.

### Ringkasan Karakteristik Tiap Model Pembanding
- **Naive:** Baseline sederhana (`y_t+h = y_t`); cepat dan kuat bila deret berfluktuasi acak, namun tidak menangkap musiman.
- **Moving Average 3:** Merata-ratakan 3 bulan terakhir; efektif meredam noise jangka pendek tetapi lambat merespons perubahan musiman tajam.
- **Musiman Naive:** Mengulang nilai bulan yang sama tahun lalu (`t - 12`); menangkap siklus tahunan secara langsung namun sensitif bila tahun lalu terdapat anomali.
- **Rumus Aplikasi:** Port langsung dari `simpleForecast()` di `server/src/services/analytics.service.js` (campuran 50% MA-3 + 50% level 12 bulan × indeks musiman).
- **Holt-Winters:** Pemulusan eksponensial dengan tren teredam (*damped additive trend*) dan musiman aditif 12 bulan.
- **SARIMAX:** Model ARIMA musiman `(1,1,1)(1,0,0,12)` dengan interval kepercayaan statistik langsung (`alpha = 0.20`).

## 3. Hasil Evaluasi Deteksi Anomali Lonjakan (Out-of-Sample Rolling)

| Arah | Model Basis | Metode | TP | FP | FN | TN | Precision | Recall | F1-Score |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| Masuk | Holt-Winters | Interval ~80% (`aktual > upper_80`) | 3 | 2 | 0 | 19 | 0.60 | 1.00 | 0.75 |
| Keluar | SARIMAX | Interval ~80% (`aktual > upper_80`) | 2 | 3 | 0 | 19 | 0.40 | 1.00 | 0.57 |
| **Gabungan** | Best per seri | Interval ~80% (`aktual > upper_80`) | **5** | **5** | **0** | **38** | **0.50** | **1.00** | **0.67** |
