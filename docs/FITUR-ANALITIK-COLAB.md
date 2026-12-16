# Analitik Surat + Google Colab

Menu **Analitik** menampilkan tren surat per bulan, komposisi jenis/kategori, dan prediksi 3 bulan ke depan. Model prediksi dikembangkan dan dievaluasi di Google Colab, lalu hasilnya dipasang kembali ke aplikasi.

## Alur kerja
1. (Demo) isi data contoh: `cd server && npm run seed-demo` — hapus lagi dengan `npm run seed-demo -- --remove` (hanya menyentuh surat berkode `DEMO/...`).
2. Buka **Analitik** → (Admin) **Unduh data untuk Colab** → `surat_desa_tebalo.csv` (hanya tanggal, arah, jenis, kategori; tanpa nama/kode surat; tanpa surat Rahasia).
3. Buka https://colab.research.google.com → *Upload* `notebooks/analitik_surat_desa_tebalo.ipynb`. Ubah `SUMBER = "unggah"` pada sel data, lalu *Runtime → Run all*. Tanpa perubahan, notebook memakai data sintetis.
4. Notebook mengunduh `forecast.json`. Simpan di `server/data/forecast.json`, muat ulang halaman Analitik → kartu prediksi berlabel **Model Colab**.

## Isi notebook
EDA (tren, komposisi, musiman) → perbandingan 6 model dengan *rolling-origin cross-validation* (Naive, rata-rata 3 bulan, musiman naive, perkiraan sederhana aplikasi, Holt-Winters, SARIMAX; metrik MAE/RMSE/MAPE) → prediksi final + selang ~80% → ekspor `forecast.json` → evaluasi akurasi fitur *Isi otomatis AI* per field.

## Perilaku aplikasi
- `GET /api/v1/analytics/summary` (semua pengguna login) dan `GET /api/v1/analytics/export.csv` (Admin; dicatat di `audit_logs`).
- Tanpa `server/data/forecast.json`, aplikasi memakai **perkiraan sederhana** (campuran rata-rata 3 bulan dan pola musiman bila data ≥ 24 bulan; selain itu rata-rata 12 bulan).
- Hasil Colab otomatis dianggap kedaluwarsa bila bulan pertamanya sudah terlewat; aplikasi kembali ke perkiraan sederhana dan menampilkan peringatan.
- Bulan berjalan belum lengkap, sehingga tidak ikut dimodelkan; di grafik ia ditampilkan bersama batang prediksi putus-putus.


## Fitur Multi-Seri, Deteksi Anomali, & Data Demo (48 Bulan)
- Endpoint `GET /api/v1/analytics/summary?series=total|masuk|keluar&horizon=1..6` mendukung pilihan seri (`total`, `masuk`, `keluar`) dan horizon 1–6 bulan sambil mempertahankan seluruh field lama untuk kompatibilitas mundur.
- Deteksi anomali 1-langkah ke depan mengevaluasi bulan lengkap (bulan berjalan yang `partial` dan surat `Rahasia` dikecualikan). Jika terjadi lonjakan pada bulan lengkap terakhir, banner dan notifikasi muncul untuk peran berhak (`admin`/`staff`) hanya dengan angka agregat.
- Untuk demo/pengujian lokal dengan data sintetis 48 bulan (`DEMO-...`):
  - Isi data demo (hanya development, menolak `NODE_ENV=production`): `node server/scripts/seed_demo_surat.js`
  - Hapus bersih data demo: `node server/scripts/seed_demo_surat.js --clean`
  - Untuk mencoba file `forecast.json` demo terpisah tanpa menimpa `server/data/`, jalankan server dengan `DEMO_FORECAST=1` (membaca `server/data/demo/forecast.json`).
