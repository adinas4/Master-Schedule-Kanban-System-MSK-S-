# Logistics Integration — Tahap 5 Andon, KPI, Urgent & Override

Status: selesai di halaman preview tersembunyi.

## Lokasi pemeriksaan

Login lalu buka menu utama **Logistics** atau `http://localhost:3000/logistics`, kemudian pilih **Andon TV** atau **KPI**. Untuk akun supplier, data otomatis dibatasi ke supplier pada session.

## Penambahan

- Snapshot Andon per tanggal dan status setiap dock.
- Antrean aktif, kendaraan yang sedang diproses, kendaraan berikutnya, dan jumlah selesai.
- Alert `LATE`, `URGENT`, `HOLD`, dan `OVER_LIMIT`.
- KPI on-time arrival, rata-rata tunggu, rata-rata proses, turnaround, dan over-limit.
- Ringkasan KPI per supplier untuk periode tanggal.
- Kontrol appointment `urgent`, `hold`, `release`, dan `reject`.
- Alasan wajib untuk setiap urgent/override; perubahan hanya untuk admin atau user dengan permission `editSchedules`.
- Perubahan appointment dan operation tetap dicatat audit trigger existing.

## API

- `GET /api/logistics/andon?date=YYYY-MM-DD`
- `GET /api/logistics/kpi?dateFrom=YYYY-MM-DD&dateTo=YYYY-MM-DD&supplierId=...`
- `POST /api/logistics/appointments/:id/priority`

Payload priority:

```json
{
  "action": "urgent",
  "reason": "Material kritis untuk line produksi"
}
```

Action yang tersedia: `urgent`, `hold`, `release`, dan `reject`.

## Verifikasi

```powershell
npm --prefix server run test:logistics
npm --prefix server run test:logistics:api
npm run lint -- --quiet
npm run build
npm run uat:logistics
```

Smoke test API mencakup urgent → release, Andon, dan KPI dalam transaksi database yang di-rollback.
Screenshot UAT terbaru tersimpan di `artifacts/logistics-concept-andon.png`.
