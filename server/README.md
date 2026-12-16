# REST API — Desa Tebalo (MySQL)

Server Express.js menggunakan MySQL via `mysql2`. Jalankan MySQL Laragon pada port 3306 dan buat database `tebalo_desa` (atau sesuaikan `DB_NAME`). Salin `.env.example` ke `.env`, lalu isi kredensial database serta JWT secret.

Schema MySQL diterapkan otomatis saat server start. Dari folder server jalankan `npm install` lalu `npm run dev`. Untuk membuat Admin: `npm run create-admin -- "Nama Admin" email@example.id "password-minimal-10"`.

Endpoint health: `GET /api/health`. API frontend menggunakan `/api/v1`; Vite proxy meneruskan ke port 5000.
