# Tahap 3 — API Logistik

Tanggal: 19 November 2026  
Status: aktif pada backend lokal port 4000  
Frontend/menu: belum ditambahkan

## Tempat pemeriksaan

Tahap 3 diperiksa melalui Postman karena belum dimasukkan ke menu web utama.

1. Import `docs/postman-logistics-stage3.json` ke Postman.
2. Pastikan variable `baseUrl` bernilai `http://localhost:4000`.
3. Jalankan request **Login** memakai akun existing.
4. Token login otomatis disimpan ke variable collection.
5. Jalankan request read-only terlebih dahulu:
   - Logistics Config;
   - List Docks;
   - List Shifts;
   - List Trucks;
   - List Appointments;
   - List Operations.

Endpoint logistik tanpa token akan menghasilkan HTTP 401. Ini sudah diverifikasi
setelah backend PM2 direstart.

## Endpoint

### Cycle

| Method | Path | Fungsi |
| --- | --- | --- |
| POST | `/api/logistics/cycle/preview` | Menghitung order → arrival berdasarkan cycle vendor |

### Konfigurasi dan master

| Method | Path | Fungsi |
| --- | --- | --- |
| GET/PUT | `/api/logistics/config` | Konfigurasi slot, buffer, toleransi, durasi, kalender |
| GET/POST | `/api/logistics/docks` | Daftar/tambah dock |
| PUT/DELETE | `/api/logistics/docks/:id` | Ubah/hapus dock |
| GET/POST | `/api/logistics/shifts` | Daftar/tambah shift beserta break |
| PUT/DELETE | `/api/logistics/shifts/:id` | Ubah/hapus shift |
| GET/POST | `/api/logistics/trucks` | Daftar/tambah armada |
| PUT/DELETE | `/api/logistics/trucks/:id` | Ubah/hapus armada |

### Slot dan appointment

| Method | Path | Fungsi |
| --- | --- | --- |
| GET | `/api/logistics/slots` | Slot tersedia berdasarkan dock, shift, break, buffer, dan kapasitas |
| GET/POST | `/api/logistics/appointments` | Daftar/buat appointment |
| PUT/DELETE | `/api/logistics/appointments/:id` | Ubah/hapus appointment yang masih diizinkan |

### Antrean dan operasi

| Method | Path | Fungsi |
| --- | --- | --- |
| GET | `/api/logistics/operations` | Antrean dan proses kendaraan |
| POST | `/api/logistics/operations/register` | Registrasi kedatangan dan nomor antrean |
| POST | `/api/logistics/operations/:id/transition` | Call, start, finish, exit, hold, cancel |

Total: 23 kombinasi method/path.

## Hak akses

- Semua endpoint memerlukan login existing.
- Admin atau `manageMaster` mengatur config, dock, dan shift.
- User internal dengan `editSchedules` mengatur appointment dan operasi.
- Supplier hanya melihat data supplier sendiri.
- Supplier dapat mengelola armada sendiri dan mengajukan appointment sendiri.
- Supplier tidak dapat menjalankan call/start/finish kendaraan.
- Tidak ada role/login baru.

## Validasi backend

- Cycle dinamis X-Y-Z.
- Supplier DN dan schedule harus sama dengan supplier appointment.
- Tipe dock harus sesuai loading/unloading.
- Appointment harus berada dalam shift.
- Appointment tidak boleh melintasi break.
- Buffer antarkendaraan diterapkan.
- Kapasitas dock lebih dari satu didukung.
- Kendaraan yang sama tidak boleh mempunyai slot bertabrakan.
- Penyimpanan bersamaan dilindungi advisory lock per dock, kendaraan, dan tanggal.
- Nomor appointment aman dari penyimpanan bersamaan.
- Nomor antrean unik per tanggal dan dilindungi advisory lock.
- Waktu operasional memakai Asia/Jakarta.
- Over-limit membutuhkan alasan.
- Hold membutuhkan alasan.

## Hasil pengujian

- 15 unit test cycle dan slot: lulus.
- Smoke test 23 route: lulus.
- Smoke test membuat dock, shift, break, armada, appointment, antrean, CALL, dan
  START di dalam transaksi yang kemudian di-rollback.
- Setelah test, seluruh tabel transaksi/master logistik tetap kosong; hanya
  `logistics_config` yang memiliki satu baris default.
- Backend health: HTTP 200, database `ok`.
- Endpoint `/api/logistics/config` tanpa token: HTTP 401.

Jalankan ulang test:

```powershell
npm --prefix server run test:logistics
npm --prefix server run test:logistics:api
```

## Batas Tahap 3

API urgent approval, KPI, Andon, email/notification appointment, dan UI belum
termasuk dalam tahap ini. Tidak ada data master dock/shift/armada nyata yang
diisi otomatis.

