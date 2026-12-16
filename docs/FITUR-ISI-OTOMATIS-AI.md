# Fitur Isi Otomatis Surat dengan AI (Gemini)

Saat mencatat surat, petugas mengunggah berkas lalu klik **Isi otomatis dengan AI**. Nama surat, kode, jenis, arah, tanggal, dan kategori terisi sebagai *usulan*; petugas memeriksa lalu menyimpan sendiri.

## Aktivasi (gratis)
1. Buka https://aistudio.google.com/apikey → **Create API key** (akun Google biasa, tanpa kartu kredit).
2. Di `server/.env` isi `GEMINI_API_KEY=...` (contoh ada di `.env.example`). `GEMINI_MODEL` bisa diganti bila Google mengubah nama model.
3. `cd server && npm install` (menambah paket `mammoth` untuk membaca DOCX), lalu jalankan ulang server.

Tanpa `GEMINI_API_KEY`, aplikasi tetap berjalan normal; tombol akan menampilkan pesan bahwa fitur belum aktif.

## Cara kerja
`POST /api/v1/surat/extract` (multipart, field `file`) → `server/src/controllers/ai.controller.js` → `server/src/services/gemini.service.js`.
- PDF dan gambar (JPG/PNG/WebP) dikirim langsung ke Gemini; DOCX dan TXT diubah ke teks dulu.
- Berkas hanya diproses di memori, **tidak** disimpan ke disk/database oleh endpoint ini.
- Balasan AI divalidasi ulang (daftar nilai yang diizinkan, format tanggal, panjang teks) sebelum dikirim ke form.
- Dibatasi 10 permintaan/menit per pengguna, berkas maks. 15 MB.
- Hanya pemakaian yang dicatat di `audit_logs` (aksi `ai_extract`), bukan isi surat.

## Privasi
Di free tier, Google dapat memakai data yang dikirim untuk meningkatkan produknya. Karena itu:
- Surat **Rahasia** tidak pernah dikirim (tombol dinonaktifkan di form, dan server menolak dengan 403).
- Jangan gunakan fitur ini untuk surat yang memuat data pribadi sensitif (NIK, data kesehatan, dll.).

## Ide evaluasi (untuk laporan)
Kumpulkan 50–100 surat, isi data benar secara manual, lalu hitung akurasi per field (kode, nama, jenis, tanggal, arah, kategori) dari hasil AI.
