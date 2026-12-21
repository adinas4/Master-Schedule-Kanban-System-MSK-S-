# Spesifikasi Cycle Supplier X-Y-Z

Status: Tahap 1 disepakati 19 November 2026  
Zona waktu operasional: Asia/Jakarta

## Tujuan

Dokumen ini menjadi sumber aturan untuk perhitungan cycle supplier di
`monitoring-supplier`. Cycle menghasilkan rencana waktu kedatangan dari waktu
order. Cycle tidak menggantikan schedule PO, Delivery Note, appointment dock,
atau transaksi receiving.

## Definisi resmi

Format cycle adalah `X-Y-Z` dan ketiganya wajib berupa bilangan bulat positif.

- **X**: jumlah hari kerja dalam satu putaran siklus.
- **Y**: jumlah slot pengiriman dalam satu hari operasional. Nilainya dinamis,
  misalnya 1, 2, 4, atau 8.
- **Z**: jumlah slot yang dilalui dari slot order sampai slot kedatangan.

Nomor rit adalah label operasional dan tidak wajib berurutan dari 1 sampai Y.
Contohnya, cycle `2-1-1` tetap valid bila satu-satunya slot diberi label rit 2.
Slot diurutkan berdasarkan rit, kemudian jam delivery. Ketika perhitungan
melewati rit terakhir, perhitungan kembali ke rit pertama dan tanggal maju
sebanyak X hari kerja.

Rumus konseptual:

```text
arrival_slot = order_slot + Z
```

Penambahan dilakukan pada urutan slot supplier, bukan dengan menambahkan jam
secara langsung.

## Contoh yang disepakati

### Cycle 1-1-1

Jadwal:

| Rit | Jam |
| --- | --- |
| 1 | 10:00 |

Order Kamis 19 November 2026 pukul 10:00 menghasilkan kedatangan Jumat
20 November 2026 pukul 10:00.

### Cycle 1-2-1

Jadwal:

| Rit | Jam |
| --- | --- |
| 1 | 10:00 |
| 2 | 14:00 |

- Order pukul 10:00 datang pada hari yang sama pukul 14:00.
- Order pukul 14:00 datang pada hari kerja berikutnya pukul 10:00.

### Cycle 1-2-2

Dengan jadwal 10:00 dan 14:00, order pukul 10:00 melewati dua slot dan datang
pada hari kerja berikutnya pukul 10:00.

## Banyak rit dan interval per rit

Satu vendor harus memakai keluarga X-Y yang konsisten. Nilai Z boleh berbeda
per rit apabila proses bisnis supplier memang menetapkan interval berbeda.

Contoh yang valid:

```json
[
  { "rit": 1, "time": "08:00", "cycle": "1-4-1" },
  { "rit": 2, "time": "10:00", "cycle": "1-4-2" },
  { "rit": 3, "time": "13:00", "cycle": "1-4-3" },
  { "rit": 4, "time": "15:00", "cycle": "1-4-4" }
]
```

Semua baris memakai X=1 dan Y=4. Masing-masing rit mempunyai interval Z yang
eksplisit.

## Hari kerja dan hari libur

- Default hari kerja adalah Senin sampai Jumat.
- Sabtu dan Minggu dilewati.
- Tanggal libur perusahaan/nasional harus diberikan sebagai kalender eksplisit.
- Perhitungan menggunakan tanggal saja dalam zona operasional Asia/Jakarta dan
  tidak bergantung pada zona waktu host server.
- Konfigurasi `working_days` existing berisi jumlah hari kerja bulanan; data
  tersebut belum cukup untuk menentukan tanggal libur tertentu.

Contoh: order Jumat pukul 10:00 dengan cycle 1-1-1 seharusnya datang Senin.
Jika Senin adalah hari libur, kedatangan bergeser ke Selasa pukul 10:00.

## Aturan validasi master vendor

Konfigurasi dinyatakan valid jika:

1. Format setiap cycle adalah X-Y-Z.
2. X, Y, dan Z lebih besar dari nol.
3. Semua baris mempunyai X dan Y yang sama.
4. Jumlah baris slot sama dengan Y.
5. Label rit berupa bilangan bulat positif dan tidak duplikat; nilainya tidak
   wajib berada dalam rentang 1 sampai Y.
6. Jam delivery valid dalam format HH:MM dan tidak duplikat.
7. Z tidak melebihi X × Y.

Data yang belum lengkap tidak dihapus dan tidak diperbaiki otomatis. Audit hanya
melaporkan vendor yang valid, belum diisi, atau perlu koreksi.

## Batas Tahap 1

Tahap 1 menyediakan spesifikasi, mesin hitung murni, test otomatis, dan audit
read-only. Tahap ini belum:

- mengubah master vendor;
- membuat appointment;
- menambah dock, shift, atau kendaraan;
- mengubah Portal Supplier;
- menampilkan menu baru;
- mengaktifkan cycle sebagai penentu transaksi produksi.

## Verifikasi teknis

Jalankan test mesin cycle:

```powershell
npm --prefix server run test:cycle
```

Audit cycle vendor tanpa mengubah database:

```powershell
npm --prefix server run audit:cycles
```

Gunakan `-- --strict` bila audit perlu menghasilkan exit code gagal ketika ada
vendor yang belum konsisten.

