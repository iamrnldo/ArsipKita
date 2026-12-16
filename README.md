# Sistem Persuratan Desa Tebalo, Kabupaten Gresik — MySQL/Laragon

Project ini menggunakan React + Vite (frontend), Express.js (backend), dan MySQL (database). Versi ini telah disesuaikan untuk MySQL/Laragon; tidak membutuhkan PostgreSQL.

## Persiapan

1. Install Node.js LTS.
2. Install Laragon dan klik **Start All** (pastikan MySQL berjalan; port default 3306).
3. Buka folder project di VS Code.
4. Buat database bernama `tebalo_desa` di HeidiSQL/phpMyAdmin dengan collation `utf8mb4_unicode_ci`.
5. Import `database/tebalo_desa.sql` jika ingin menggunakan data backup yang disertakan. Jika ingin database kosong, cukup buat database dan lewati import.
6. Salin `server/.env.example` menjadi `server/.env`. Untuk Laragon default isi `DB_HOST=127.0.0.1`, `DB_PORT=3306`, `DB_USER=root`, `DB_PASSWORD=` (kosong jika root Laragon tidak memakai password), `DB_NAME=tebalo_desa`. Atur `JWT_SECRET` dan `BOOTSTRAP_ADMIN_PASSWORD`.
7. Dari terminal VS Code:

   ```powershell
   cd server
   npm install
   npm run create-admin -- "Admin Lokal" admin-lokal@desatebalo.id "PasswordKuat123!"
   ```

   Jika database hasil import sudah berisi Admin, perintah di atas tetap menambahkan akun Admin baru. Gunakan password kuat dan simpan sendiri.
8. Buka terminal kedua:

   ```powershell
   cd client
   npm install
   npm run dev
   ```

   Script client akan menjalankan backend otomatis. Buka `http://localhost:5173`.

## Alternatif: mulai database kosong

Jangan import SQL backup. Buat database `tebalo_desa`, konfigurasi `.env`, lalu jalankan client. Server akan membuat tabel dan akun bootstrap Admin berdasarkan nilai `BOOTSTRAP_ADMIN_*`.

## Catatan

- `server/.env` tidak disertakan dan tidak boleh diupload ke GitHub.
- Berkas unggahan lama berada di `server/uploads` dan dipertahankan dalam project hasil konversi.
- Database SQL konversi membawa akun pengguna lama beserta password hash, bukan password teks. Buat akun Admin lokal baru dengan perintah `npm run create-admin`.
- Backend membuat schema MySQL otomatis saat startup.

## Fitur Isi Otomatis Surat (AI)

Form surat memiliki tombol **Isi otomatis dengan AI** (Gemini, gratis). Panduan aktivasi, cara kerja, dan catatan privasi ada di `docs/FITUR-ISI-OTOMATIS-AI.md`.

## Analitik Surat + Google Colab

Menu **Analitik** (grafik tren, komposisi, prediksi) dan notebook Colab di `notebooks/`. Panduan: `docs/FITUR-ANALITIK-COLAB.md`.


## Panduan Masuk & Semua Fitur Web

Panduan lengkap cara menjalankan web, akun & password login, hak akses Admin vs Staff, serta seluruh fitur ArsipKita dan Streamlit tersedia di `docs/PANDUAN-PENGGUNAAN-WEB.md`.
