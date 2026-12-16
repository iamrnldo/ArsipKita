# Diagram Alur Sistem — Modul Capstone Track A

Diagram di bawah menggambarkan alur lengkap sistem dari input data, *preprocessing*, evaluasi 6 model *forecasting*, pemilihan model terbaik per seri (`Masuk` dan `Keluar`), prediksi dengan interval ~80%, hingga deteksi anomali lonjakan dan penyajian di aplikasi Streamlit.

```mermaid
flowchart TD
    A["Input Data: CSV Sintetis 48 Bulan atau Unggahan CSV Pengguna (bulan, arah, jumlah)"] --> B["Preprocessing & Validasi (core/data.py)"]
    B --> B1["Validasi kolom wajib, format YYYY-MM, arah Masuk/Keluar, jumlah >= 0"]
    B1 --> B2["Filter kategori non-Rahasia & pengisian bulan kosong (0)"]
    B2 --> C1["Seri Waktu Surat Masuk (48 bln)"]
    B2 --> C2["Seri Waktu Surat Keluar (48 bln)"]

    C1 --> D["Rolling-Origin CV (9 origin x horizon 3 bln) (core/evaluation.py)"]
    C2 --> D

    D --> E["Pelatihan 6 Model (core/models.py): Naive, MA-3, Musiman Naive, Rumus Aplikasi, Holt-Winters, SARIMAX"]
    E --> F["Hitung Metrik Seragam: MAE, RMSE, MAPE, sMAPE"]
    F --> G["Pilih Model Terbaik per Seri (RMSE Terendah): Masuk = Holt-Winters | Keluar = SARIMAX"]

    G --> H1["Prediksi Horizon 1-6 Bulan + Interval ~80% (artifacts/forecast_masuk.json & forecast_keluar.json)"]
    G --> H2["Deteksi Anomali Rolling 1-Step-Ahead: aktual > upper_80 atau Z-Score (core/anomaly.py)"]
    H2 --> H3["Evaluasi vs anomaly_labels.csv (Precision, Recall, F1-Score)"]

    H1 --> I["Antarmuka Web Streamlit (app.py & pages/)"]
    H3 --> I
    B2 --> I
    F --> I

    H1 -.->|"Opsional (Fase 6): Ekspor format total"| J["artifacts/forecast_web_compat.json (Kompatibel server/data/forecast.json)"]
```
