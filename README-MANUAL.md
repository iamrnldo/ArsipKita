# ArsipKita — panduan manual backend Vercel

Target: https://vercel.com/sony-aecf/arsip-kita (proyek arsip-kita, bukan arsipkita).

## 1. Buka akses produksi
Di Settings > Deployment Protection, pilih Standard Protection (bukan All Deployments) dan simpan. Saat ini URL produksi mengembalikan 401 dari Vercel sebelum masuk API.

## 2. Perbaiki TLS Aiven
DNS hostname kini sudah ditemukan. Node.js menolak sertifikat Aiven dengan `self-signed certificate in certificate chain` jika CA tidak disertakan. Di Aiven Console, unduh CA certificate dari informasi koneksi service, lalu buat Environment Variable `DB_CA_CERT` di Vercel (Sensitive, Production/Preview) dan tempel seluruh isi PEM, termasuk `-----BEGIN CERTIFICATE-----` dan `-----END CERTIFICATE-----`. Pertahankan `DB_SSL=true` dan `DB_SSL_REJECT_UNAUTHORIZED=true`. Jangan menonaktifkan verifikasi sertifikat.

## 3. Pasang kode backend ini
Ekstrak ZIP ke root checkout GitHub `iamrnldo/ArsipKita` sehingga folder `server/` menimpa folder `server/` yang ada. Commit dan push ke branch `master`, lalu redeploy proyek `arsip-kita` di Vercel. Root Directory tetap `server`, Framework tetap Express. Deployment Git terakhir yang terlihat masih memakai commit asli `3aad2178cfd6f6a01ce9e93d4b1884296c541ec5` dan belum berisi adaptasi ini.

Kode ini menambahkan TLS/CA Aiven, inisialisasi schema tanpa membuat database `mysql`, endpoint health, CORS, dan penyimpanan unggahan persisten di MySQL (chunk 1 MiB). Jangan menyimpan file produksi di filesystem Vercel.

## 4. Password admin
`BOOTSTRAP_ADMIN_NAME` dan `BOOTSTRAP_ADMIN_EMAIL` sudah diisi di Vercel. Tambahkan `BOOTSTRAP_ADMIN_PASSWORD` baru (Sensitive, Production), minimal 12 karakter. Jangan pakai ulang password lokal yang dibagikan di chat. Jika database sudah memiliki admin, seed tidak menimpa akun tersebut.

## 5. Tes
Setelah redeploy, buka https://arsip-kita-lemon.vercel.app/api/health. Hasil yang diharapkan: HTTP 200, JSON `status: ok`, `database: connected`. Lalu uji POST `/api/v1/auth/login` dengan akun admin. Jika database kosong, schema dan admin dibuat saat request API pertama; health hanya menguji koneksi.

## 6. Opsional
Gemini: kunci sudah disimpan sebagai Sensitive, tetapi belum divalidasi; rotasi kunci yang dibagikan. Calendar: `GOOGLE_CALENDAR_ID` sudah diisi; kredensial service account masih diperlukan (`GOOGLE_CLIENT_EMAIL` dan `GOOGLE_PRIVATE_KEY`, atau file JSON yang tidak boleh dipush). Frontend lama `arsipkita` tidak diubah; jika frontend dipakai terpisah, set `VITE_API_BASE_URL=https://arsip-kita-lemon.vercel.app/api/v1` pada proyek frontend dan build ulang.
