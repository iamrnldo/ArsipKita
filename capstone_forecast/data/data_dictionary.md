# Data Dictionary — Data Sintetis Surat Desa (Capstone Track A)

Semua data dalam folder `capstone_forecast/data/` adalah **sintetis / fiktif**. Tidak ada data asli dari Desa Tebalo yang dibaca, disalin, atau digunakan. Seluruh nama orang, instansi, desa simulasi, kode surat, dan ringkasan adalah buatan.

## 1. Data Level Dokumen (`surat_sintetis_detail.csv`)
Merepresentasikan skema tabel `letters` pada `server/src/config/schema.sql`, tanpa kategori `Rahasia`.

| Kolom | Tipe | Contoh | Keterangan |
|---|---|---|---|
| `code` | string | `SIM/005/0001/2022` | Kode surat fiktif (`SIM/<kode_jenis>/<urut>/<tahun>`). |
| `name` | string | `Undangan Musyawarah Perencanaan Desa - Kecamatan Harapan (Fiktif)` | Perihal surat fiktif. |
| `type` | string (kategorik) | `Undangan` | Jenis surat: `Undangan`, `Permohonan`, `Laporan`, `Berita acara`, `Lainnya`. |
| `category` | string (kategorik) | `Umum` | Kategori surat: `Umum`, `Penting` (`Rahasia` dikecualikan). |
| `letter_date` | date (`YYYY-MM-DD`) | `2022-12-08` | Tanggal surat fiktif. |
| `direction` | string (kategorik) | `Masuk` | Arah surat: `Masuk` atau `Keluar`. |
| `summary` | string | `Undangan fiktif terkait ...` | Ringkasan isi surat 1 kalimat (fiktif). |

**Aturan privasi:** Surat berkategori `Rahasia` tidak pernah dibangkitkan dan tidak masuk analitik.

---

## 2. Data Agregasi Bulanan (`surat_bulanan_sintetis.csv`)
Hasil agregasi bulanan per arah surat untuk **48 bulan lengkap** (`2022-12` s.d. `2026-11`, total 96 baris: 2 baris per bulan).

| Kolom | Tipe | Wajib saat Upload CSV | Contoh | Keterangan |
|---|---|---|---|---|
| `bulan` | string (`YYYY-MM`) | **Ya** | `2025-01` | Periode bulan pencatatan surat. |
| `arah` | string (`Masuk`/`Keluar`) | **Ya** | `Masuk` | Arah aliran surat. |
| `jumlah` | integer (`>= 0`) | **Ya** | `69` | Total volume surat pada bulan dan arah tersebut. |
| `umum` | integer (`>= 0`) | Opsional | `54` | Cacah surat kategori `Umum`. |
| `penting` | integer (`>= 0`) | Opsional | `15` | Cacah surat kategori `Penting`. |
| `undangan` | integer (`>= 0`) | Opsional | `19` | Cacah surat berjenis `Undangan`. |
| `permohonan` | integer (`>= 0`) | Opsional | `23` | Cacah surat berjenis `Permohonan`. |
| `berita_acara` | integer (`>= 0`) | Opsional | `10` | Cacah surat berjenis `Berita acara`. |
| `laporan` | integer (`>= 0`) | Opsional | `7` | Cacah surat berjenis `Laporan`. |
| `lainnya` | integer (`>= 0`) | Opsional | `10` | Cacah surat berjenis `Lainnya`. |

> Untuk mencoba dengan data eksternal di Streamlit, unggah CSV dengan minimal 3 kolom wajib: `bulan`, `arah`, dan `jumlah`.

---

## 3. Label Anomali (`anomaly_labels.csv`)
Label *ground-truth* lonjakan yang sengaja disisipkan pada paruh evaluasi (indeks bulan `>= 24`) untuk mengukur *Precision*, *Recall*, dan *F1-Score* pada `core/anomaly.py`.

| Kolom | Tipe | Contoh | Keterangan |
|---|---|---|---|
| `bulan` | string (`YYYY-MM`) | `2025-01` | Bulan tempat lonjakan disisipkan. |
| `arah` | string (`Masuk`/`Keluar`) | `Masuk` | Seri arah yang mengalami lonjakan. |
| `is_anomaly` | integer (`1`) | `1` | Penanda bahwa bulan tersebut adalah lonjakan sengaja. |
| `baseline_harapan` | float | `38.9` | Nilai rata-rata harapan ($\lambda$) sebelum lonjakan. |
| `lonjakan_tambahan` | integer | `30` | Penambahan jumlah surat sintetis untuk simulasi lonjakan. |
| `jumlah_aktual` | integer | `69` | Jumlah surat akhir setelah lonjakan disisipkan. |
| `keterangan` | string | `Lonjakan undangan rapat koordinasi...` | Deskripsi skenario simulasi lonjakan. |

---

## 4. Alasan Panjang Data 48 Bulan & Pola Pembangkitan
- **48 bulan (4 tahun):** Model musiman tahunan (*Musiman Naive*, *Holt-Winters*, dan *SARIMAX*) memerlukan minimal 2 siklus tahunan (24 bulan) sebagai jendela latih awal agar *rolling-origin cross-validation* pada sisa bulan berikutnya bermakna.
- **Pola realistis:** Tren naik perlahan, musiman tahunan (lonjakan awal tahun untuk perencanaan/Musrenbang dan akhir tahun untuk pelaporan), `Keluar` mengikuti `Masuk` dengan jeda 1–2 bulan, noise Poisson, dan 5 lonjakan anomali terkontrol.
