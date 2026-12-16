# Migrasi PostgreSQL ke MySQL (Laragon)

Versi ini telah mengubah backend dari driver `pg` ke `mysql2/promise`, menyesuaikan schema menjadi MySQL, menyesuaikan query PostgreSQL yang dipakai aplikasi, dan menambahkan dump MySQL hasil konversi dari backup yang diberikan.

## Import data backup

1. Jalankan MySQL di Laragon.
2. Buka HeidiSQL atau phpMyAdmin.
3. Jalankan/import `database/tebalo_desa.sql`. File tersebut membuat database `tebalo_desa`, tabel, 3 akun yang ada pada backup, dan 8 berita acara. Tabel `letters` dan `audit_logs` kosong pada backup asal.
4. Password akun lama hanya tersedia sebagai bcrypt hash. Buat akun admin baru melalui perintah `npm run create-admin`.

## Menjalankan

- Salin `server/.env.example` ke `server/.env` dan atur kredensial MySQL.
- Dari `server`: `npm install` lalu `npm run create-admin -- "Admin Lokal" admin-lokal@desatebalo.id "PasswordKuat123!"`.
- Dari `client`: `npm install` lalu `npm run dev`.
- Buka `http://localhost:5173`.

Jika ingin database kosong, buat database `tebalo_desa` di Laragon tanpa mengimport SQL. Server akan membuat schema dan bootstrap admin dari `BOOTSTRAP_ADMIN_*` saat startup pertama.

## Perubahan implementasi

- MySQL driver `mysql2/promise`; database environment menggunakan `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`.
- ID disimpan sebagai UUID string `CHAR(36)`; insert aplikasi menghasilkan UUID sebelum insert.
- `INET` PostgreSQL menjadi `VARCHAR(45)` untuk alamat IP.
- `ILIKE`, `FILTER`, `to_char`, `RETURNING`, `NULLS LAST`, dan operator concat PostgreSQL disesuaikan ke MySQL.
- File `.env` asli yang ada di arsip sumber tidak dibawa ke hasil konversi. Buat file `.env` lokal sendiri dari template.
