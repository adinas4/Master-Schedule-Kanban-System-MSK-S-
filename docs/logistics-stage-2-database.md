# Tahap 2 — Fondasi Database Logistik

Tanggal penerapan: 19 November 2026  
Status: diterapkan dan diverifikasi  
Sifat perubahan: additive

## Pengamanan sebelum migration

Backup dibuat sebelum migration:

```text
C:\Users\matra\monitoring-supplier\backups\monitoring_supplier_20261119_095103.dump
```

Ukuran backup: 436.512.032 byte.

Migration terlebih dahulu dijalankan dalam transaksi dry-run dan di-rollback.
Migration baru diterapkan setelah delapan tabel berhasil diverifikasi di dalam
transaksi tersebut.

## Tabel baru

| Tabel | Fungsi | Sumber data existing yang dipakai |
| --- | --- | --- |
| `logistics_config` | Interval slot, buffer, toleransi, durasi, timezone, kalender kerja | Tidak mengganti `master_config` |
| `logistics_docks` | Master dock loading/unloading | User existing untuk audit pembuat |
| `logistics_shifts` | Master shift termasuk lintas tengah malam | User existing |
| `logistics_shift_breaks` | Banyak break per shift | `logistics_shifts` |
| `logistics_trucks` | Armada supplier/carrier | `master_vendors` dan `users` |
| `logistics_appointments` | Header booking kendaraan | `master_vendors`, `delivery_notes`, dock, shift, truck, dan user |
| `logistics_appointment_schedules` | Relasi banyak schedule ke satu appointment | `schedules` existing |
| `logistics_operations` | Antrean dan waktu aktual kendaraan | Appointment, dock, truck, dan user |

Tidak ada tabel login, supplier, schedule PO, Delivery Note, receiving, atau
audit versi baru.

## Kondisi setelah migration

- `logistics_config`: 1 baris default.
- Tujuh tabel master/transaksi lainnya: 0 baris.
- Tidak ada data contoh LOGITRUCK yang diimpor.
- Semua tabel transaksi utama memiliki `created_at` dan `updated_at`.
- Perubahan berikutnya akan dicatat oleh `audit_trigger_fn()` existing.
- Migration bersifat idempotent dan berhasil dijalankan kembali dalam dry-run.

## Constraint penting

- Dock hanya menerima `loading`, `unloading`, atau `both`.
- Nomor dock unik.
- Plat kendaraan yang telah dinormalisasi unik.
- Appointment wajib menunjuk supplier existing.
- Cycle X, Y, dan Z harus terisi bersama atau semuanya kosong.
- Status appointment dan operasi dibatasi ke state yang disepakati.
- Nomor antrean unik per tanggal operasi.
- Satu appointment hanya mempunyai satu record operasi aktif.
- Relasi appointment-schedule tidak dapat diduplikasi.
- Foreign key memakai `restrict`, `set null`, atau `cascade` sesuai kepemilikan
  data; tidak ada cascade yang dapat menghapus master supplier, DN, schedule,
  atau user existing.

## Berkas teknis

- Migration: `server/migrations/20261119_logistics_core.sql`
- Runner: `server/scripts/migrate-logistics-core.mjs`
- Rollback skema: `server/migrations/20261119_logistics_core_rollback.sql`

Rollback bersifat destruktif terhadap tabel logistik baru dan tidak boleh
dijalankan setelah transaksi riil mulai digunakan tanpa backup dan persetujuan.

## Yang perlu diperiksa sebelum Tahap 3

1. Nama master: Dock, Shift, Break, Armada.
2. Aktivitas awal appointment: default saat ini `unloading`.
3. Status appointment yang akan ditampilkan kepada supplier.
4. Apakah satu plat kendaraan boleh dimiliki lebih dari satu supplier.
5. Nilai default:
   - interval slot 15 menit;
   - buffer kendaraan 15 menit;
   - toleransi kedatangan 30 menit;
   - loading maksimal 120 menit;
   - unloading maksimal 120 menit;
   - timezone Asia/Jakarta;
   - hari kerja Senin–Jumat.

Tahap 3 baru akan membuat API. Belum ada menu atau halaman web yang menggunakan
tabel ini.

