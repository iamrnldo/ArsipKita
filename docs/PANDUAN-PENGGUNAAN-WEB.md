# Panduan Masuk & Fitur Lengkap Web — ArsipKita (Sistem Persuratan Desa Tebalo)

Dokumen ini merangkum cara menjalankan dan masuk ke aplikasi web **ArsipKita** (`http://localhost:5173`), informasi akun & kata sandi login, cara menggunakan data demo, serta penjelasan seluruh fitur yang tersedia di aplikasi web (termasuk modul **Analitik Multi-Seri & Deteksi Anomali** dan aplikasi pelengkap **Streamlit Capstone**).

---

## 1. Cara Menjalankan & Masuk ke Web Utama (`http://localhost:5173`)

### A. Prasyarat Lokal
1. Pastikan **Laragon** berjalan dan layanan **MySQL** aktif pada port `3306` (`DB_NAME=tebalo_desa` sesuai `server/.env`).
2. Pastikan dependensi sudah terpasang:
   ```powershell
   cd server
   npm install
   cd ..\client
   npm install
   ```

### B. Menyalakan Aplikasi Web
Dari folder `client/` (script `npm run dev` di `client` otomatis menjalankan backend Express di port `5000` sekaligus frontend Vite di port `5173`):

```powershell
cd c:\Users\User\Downloads\desa-tebalo-app\desa-tebalo-app\client
npm run dev
```

Setelah berjalan, buka browser dan kunjungi:
- **Web Utama ArsipKita:** `http://localhost:5173`

> **Catatan:** Jangan menjalankan `npm run dev` di folder root proyek karena `package.json` berada di dalam folder `client/` dan `server/`.

---

## 2. Akun dan Password Login Web

Aplikasi ArsipKita menggunakan autentikasi berbasis email, kata sandi (`bcryptjs`), dan JWT dengan dua peran: **`admin`** dan **`staff`**.

### A. Akun Bootstrap Admin Lokal (`server/.env`)
Jika database masih kosong saat server pertama kali dijalankan, server otomatis membuat akun Admin berdasarkan nilai di `server/.env`:
- **Email:** `admin-lokal@desatebalo.id`
- **Password:** `tebalojaya12`
- **Role:** `admin`

### B. Jika Database Hasil Import (`database/tebalo_desa.sql`)
Jika Anda mengimpor backup SQL lama yang sudah berisi akun Admin, proses *bootstrap* otomatis dilewati oleh server (karena akun Admin sudah ada di database dan kata sandi tersimpan dalam bentuk *hash*). Untuk membuat akun Admin baru dengan email dan password pilihan Anda sendiri (password minimal 10 karakter):

```powershell
cd c:\Users\User\Downloads\desa-tebalo-app\desa-tebalo-app\server
npm run create-admin -- "Admin Lokal" emailanda@desatebalo.id "PasswordKuat123!"
```

Setelah berhasil login sebagai **Admin**, Anda dapat menambahkan akun **Staff** (atau Admin lain) langsung dari halaman web melalui menu **Pengguna → Tambah pengguna**.

### C. Ringkasan Hak Akses (Admin vs Staff)

| Fitur / Menu | Admin | Staff |
|---|---|---|
| Dashboard & Notifikasi | Ya (termasuk notif surat Rahasia baru) | Ya (tanpa info surat Rahasia) |
| Catat / Unggah Surat (`Umum` & `Penting`) | Ya | Ya |
| Edit & Hapus Surat | Ya | Tidak |
| Isi Otomatis Surat dengan AI (Gemini) | Ya (nonaktif untuk `Rahasia`) | Ya (nonaktif untuk `Rahasia`) |
| Pratinjau & Unduh Surat (`Umum` & `Penting`) | Ya | Ya |
| **Arsip Rahasia** (akses & password per surat) | Ya | **Tidak** |
| **Analitik Multi-Seri & Deteksi Anomali** | Ya + tombol **Unduh data untuk Colab (CSV)** | Ya (tanpa ekspor CSV) |
| Kalender Acara & Broadcasting Berita | Ya | Ya |
| **Berita Desa** (buat, edit, hapus, publish) | Ya | Tidak |
| **Pengguna** (tambah akun, ubah role) | Ya | Tidak |

---

## 3. Penjelasan Semua Fitur di Web Utama ArsipKita

### 1. Dashboard (`Menu Utama → Dashboard`)
- **Kartu Statistik Real-time:** Menampilkan jumlah **Surat keluar**, **Surat masuk**, dan **Total arsip umum & penting** dari server (surat `Rahasia` tidak pernah dihitung).
- **Banner Peringatan Lonjakan (Baru):** Muncul otomatis apabila bulan lengkap terakhir mengalami lonjakan volume surat (`spike`) di atas batas atas interval prediksi ~80%. Banner hanya menampilkan angka agregat (tanpa judul/isi surat) dan menyediakan tombol **Buka Analitik →**.
- **Surat Terbaru:** Menampilkan 5 surat terbaru lengkap dengan pencarian (`nama` atau `kode surat`), filter kategori (`Semua`, `Umum`, `Penting`), tombol **Pratinjau**, **Unduh**, serta **Edit/Hapus** (khusus Admin).
- **Agenda Mendatang & Berita Terbaru:** Menampilkan ringkasan agenda terdekat dari Google Calendar dan kabar desa yang sudah berstatus `published`.
- **Akses Cepat:** Pintasan untuk mencatat surat baru atau membuka manajemen pengguna.

### 2. Panel Notifikasi (`Ikon Lonceng di Pojok Kanan Atas`)
Menggabungkan pemberitahuan terbaru dengan tombol **Tandai dibaca**:
- **Agenda:** Acara Google Calendar dalam 7 hari ke depan.
- **Berita:** Berita desa baru yang dipublikasikan dalam 7 hari terakhir.
- **Surat:** Surat `Umum`/`Penting` yang dicatat dalam 7 hari terakhir.
- **Analitik (Baru):** Notifikasi bila bulan lengkap terakhir mengalami lonjakan volume surat (angka agregat, klik untuk langsung menuju halaman **Analitik**).
- **Rahasia:** Hanya tampil untuk Admin bila ada surat Rahasia baru dalam 7 hari terakhir.

### 3. Daftar Surat & Form Pencatatan (`Menu Utama → Daftar Surat`)
- Menampilkan seluruh arsip surat non-Rahasia (`Umum` dan `Penting`).
- **Form Catat / Edit Surat:**
  - Kolom metadata: `Nama surat`, `Kode surat`, `Jenis surat` (`Undangan`, `Permohonan`, `Berita acara`, `Laporan`, `Lainnya`), `Kategori` (`Umum`, `Penting`), `Arah surat` (`Masuk`, `Keluar`), `Tanggal surat`, dan unggah dokumen (maks. 25 MB).
  - **Isi Otomatis dengan AI (Google Gemini):** Setelah memilih berkas PDF, JPG/PNG/WebP, DOCX, atau TXT, klik **Isi otomatis dengan AI** agar sistem mengusulkan `nama`, `kode`, `jenis`, `arah`, `tanggal`, `kategori`, dan ringkasan isi surat. Petugas wajib memeriksa sebelum menyimpan. Fitur ini dinonaktifkan dan diblokir server untuk surat `Rahasia`.
- **Pratinjau Dokumen di Browser:** Mendukung pratinjau langsung untuk **PDF**, **DOCX** (Word), **XLSX/XLS/XLSM** (Excel), gambar, audio, video, dan teks tanpa perlu mengunduh dulu.

### 4. Analitik Multi-Seri & Deteksi Anomali (`Menu Utama → Analitik`)
Fitur analitik surat non-Rahasia yang terhubung langsung ke database MySQL (serta mendukung `server/data/forecast.json` hasil Google Colab):
- **Pemilih Seri:** Beralih antara grafik dan prediksi untuk **`Total`**, **`Masuk`**, atau **`Keluar`**.
- **Pemilih Horizon Prediksi:** Pilih rentang peramalan **`1` sampai `6` bulan ke depan** (default `3` bulan).
- **Grafik Tren, Prediksi, & Penanda Anomali:**
  - Menampilkan data historis 24 bulan terakhir (bulan berjalan ditandai *partial* dan tidak dipakai untuk melatih model atau menilai anomali).
  - Menampilkan batang prediksi beserta **whisker/pita interval ~80%**.
  - Menampilkan penanda anomali langsung pada grafik: segitiga merah (**▲ Lonjakan**) bila aktual di atas batas atas interval, dan segitiga jingga (**▼ Penurunan**) bila aktual di bawah batas bawah.
- **Kartu Sumber Model:** Menampilkan sumber model aktif (`Perkiraan server` otomatis dari database atau `Model Colab` dari `forecast.json`), nama metode aktif, dan perbandingan RMSE *backtest* antara rumus aplikasi dan pembanding musiman (bila data `>= 24` bulan).
- **Tabel "Bulan Anomali":** Daftar bulan yang terdeteksi melonjak/menurun lengkap dengan nilai aktual, rentang normal ~80%, tingkat keparahan (`Rendah` / `Sedang` / `Tinggi`), dan persentase selisih. Bila riwayat belum cukup (`< 13` bulan lengkap), tampil pesan `Data belum cukup`.
- **Komposisi Jenis & Kategori Surat:** Grafik batang horizontal proporsi `Undangan`, `Permohonan`, `Laporan`, `Berita acara`, `Lainnya`, serta `Umum` vs `Penting`.
- **Unduh Data untuk Colab (Khusus Admin):** Mengekspor CSV teranonimkan (`letter_date, direction, type, category`, tanpa nama/kode surat dan tanpa surat `Rahasia`).
- **Label `Data demo (sintetis)`:** Muncul otomatis jika database sedang berisi surat demo berkode `DEMO-...` atau `DEMO/...`.

### 5. Kalender Acara (`Menu Utama → Kalender Acara`)
- Tersambung dengan **Google Calendar** via Service Account (`server/.env`).
- Menampilkan daftar acara mendatang lengkap dengan tanggal, jam, lokasi, deskripsi, dan tautan buka di Google Calendar, serta indikator status koneksi.

### 6. Berita Desa & Broadcasting (`Manajemen → Berita Desa` & `Menu Utama → Broadcasting`)
- **Berita Desa (Khusus Admin):** Membuat, mengedit, mengunggah foto sampul (maks. 5 MB), dan memublikasikan berita atau **Berita Acara** kegiatan (tempat, pemimpin kegiatan, notulis, peserta, agenda, hasil, catatan, status `Draft` / `Published`). Tersedia dropdown **Ambil data agenda dari Google Calendar** untuk mengisi draf otomatis.
- **Broadcasting (Semua Petugas):** Halaman baca untuk seluruh artikel/berita acara yang sudah berstatus `Published`.

### 7. Manajemen Pengguna (`Manajemen → Pengguna`, Khusus Admin)
- Melihat daftar seluruh petugas terdaftar, menambahkan akun baru (`admin` atau `staff`, password min. 10 karakter), dan mengubah peran pengguna (Admin tidak dapat menurunkan role akunnya sendiri).

### 8. Arsip Rahasia (`Manajemen → Arsip Rahasia`, Khusus Admin)
- Menyimpan surat berkategori **`Rahasia`** secara terpisah total dari dashboard, daftar umum, notifikasi non-admin, analitik, ekspor CSV, dan AI.
- Setiap surat Rahasia wajib memiliki **password surat** minimal 10 karakter (disimpan sebagai hash bcrypt) yang diminta ulang setiap kali Admin melakukan **Pratinjau** atau **Unduh**.

---

## 4. Pengujian Data Demo Sintetis (Opsional untuk Development)

Untuk menguji grafik multi-seri, horizon 1–6 bulan, dan banner anomali di web utama saat database masih sedikit:

```powershell
# 1. Isi data demo sintetis 48 bulan (kode "DEMO-...", menolak berjalan di NODE_ENV=production)
cd c:\Users\User\Downloads\desa-tebalo-app\desa-tebalo-app\server
node scripts/seed_demo_surat.js

# 2. (Opsional) Jalankan backend dengan file forecast demo terpisah tanpa menyentuh server/data/
$env:DEMO_FORECAST="1"
node src/server.js

# 3. Hapus bersih seluruh data demo setelah selesai pengujian (tidak menyentuh data asli)
node scripts/seed_demo_surat.js --clean
```

---

## 5. Web Pelengkap Capstone (Streamlit — `http://localhost:8501`)

Selain web utama ArsipKita, proyek ini menyertakan modul Python + Streamlit terpisah (`capstone_forecast/`) yang memakai data sintetis 48 bulan untuk keperluan evaluasi & deployment **Streamlit Cloud** (tanpa perlu login):

```powershell
cd c:\Users\User\Downloads\desa-tebalo-app\desa-tebalo-app
streamlit run capstone_forecast/app.py
```

Halaman yang tersedia di `http://localhost:8501`:
1. **Beranda:** Ringkasan KPI, *disclaimer* data sintetis, model terbaik per seri (`Masuk: Holt-Winters`, `Keluar: SARIMAX`).
2. **1 Data dan EDA:** Tren 48 bulan, pola musiman Jan–Des, korelasi *lag* `Masuk → Keluar`, dan komposisi kategori/jenis.
3. **2 Perbandingan Model:** Evaluasi 6 model (`Naive`, `MA-3`, `Musiman Naive`, `Rumus Aplikasi`, `Holt-Winters`, `SARIMAX`) dengan metrik `MAE`, `RMSE`, `MAPE`, `sMAPE` + unduh CSV.
4. **3 Prediksi:** Prediksi `Masuk`/`Keluar` 1–6 bulan + interval ~80% + unduh CSV.
5. **4 Deteksi Anomali:** Evaluasi *out-of-sample rolling* terhadap `anomaly_labels.csv` (`Precision`, `Recall`, `F1-Score`) serta opsi **Unggah CSV Sendiri** (`bulan, arah, jumlah`) di sidebar.
