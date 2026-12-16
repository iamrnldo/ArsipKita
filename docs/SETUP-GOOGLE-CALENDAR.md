# Menghubungkan Google Calendar (Desa Tebalo)

Aplikasi membaca agenda dari sebuah Google Calendar memakai **Service Account** (akun robot milik project Google Cloud). Hanya perlu dilakukan sekali.

1. **Buat project:** https://console.cloud.google.com → pilih/buat project (mis. "ArsipKita Tebalo").
2. **Aktifkan API:** menu *APIs & Services → Library* → cari **Google Calendar API** → *Enable*.
3. **Buat Service Account:** *APIs & Services → Credentials → Create credentials → Service account* → beri nama → *Done*.
4. **Buat kunci JSON:** buka service account tadi → tab *Keys → Add key → Create new key → JSON*. File JSON terunduh.
   Pindahkan ke folder `server/` dan ubah namanya menjadi `google-service-account.json`. **Rahasia — jangan dibagikan atau diunggah ke GitHub.**
5. **Bagikan kalender:** buka https://calendar.google.com → arahkan kursor ke kalender desa → ⋮ → *Settings and sharing* → *Share with specific people* → *Add people* → tempel **email service account** (nilai `client_email` di file JSON, berakhiran `.iam.gserviceaccount.com`) → izin **See all event details** → *Send*.
6. **Ambil Calendar ID:** di halaman *Settings* kalender yang sama, bagian *Integrate calendar* → salin **Calendar ID**.
7. **Isi `server/.env`:**
   ```
   GOOGLE_CALENDAR_ID=ID-yang-disalin
   GOOGLE_SERVICE_ACCOUNT_FILE=google-service-account.json
   ```
8. **Uji:** `cd server && npm run test-calendar`. Bila berhasil tampil nama kalender dan beberapa agenda. Lalu jalankan ulang `npm run dev`.

## Masalah umum
| Pesan | Penyebab |
|---|---|
| Kalender tidak ditemukan | Calendar ID salah, atau kalender belum dibagikan ke email service account |
| Akses ditolak | Google Calendar API belum di-*Enable* di project yang sama dengan service account |
| Kunci tidak valid | File JSON diubah/terpotong; unduh ulang kunci baru |
| Agenda kosong | Tidak ada agenda dari hari ini ke depan di kalender itu |
