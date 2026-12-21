# Baseline Audit Cycle Supplier

Tanggal audit: 19 November 2026  
Mode: read-only  
Jumlah master vendor: 43

## Ringkasan

| Status | Jumlah | Keterangan |
| --- | ---: | --- |
| Valid | 12 | Format dan jumlah slot sesuai aturan X-Y-Z |
| Belum diisi | 27 | Belum mempunyai konfigurasi cycle/rit/jam |
| Perlu koreksi | 4 | Cycle menyatakan dua slot, tetapi baru satu slot tersimpan |

Audit ini tidak mengubah data master vendor.

## Vendor valid

- FT — CV. FACHRUL TEKNIK
- ISTW — PT. Indonesia Steel Tube Works
- SPS — PT. SRIREJEKI PERDANA STEEL
- SSWP — PT. SUMIDEN SERASI WIRE PRODUCT
- DKM — PT. DUTA KARYA MANDIRI
- IWWI — PT. IRON WIRE WORK INDONESIA
- MHK — CV. MAHKOTA
- MPF — PT. MEGA PRATAMA FERINDO
- MSD — PT MULTI STEEL DILUCT
- RIM — PT RAVALIA INTI MANDIRI
- TTI — PT TOYOTA TSUSHO INDONESIA
- WAI — PT WANMEI ABADI INDUSTRI

Nomor rit adalah label operasional. Karena itu cycle seperti `2-1-1` atau
`5-1-1` dengan label rit selain 1 tetap valid selama hanya memiliki satu slot
dan konfigurasi waktunya lengkap.

## Vendor perlu koreksi

| Vendor | Temuan |
| --- | --- |
| BTI | Cycle menyatakan 2 pengiriman, tetapi baru satu slot tersimpan |
| BTI ADJ | Cycle menyatakan 2 pengiriman, tetapi baru satu slot tersimpan |
| MLP | Cycle menyatakan 2 pengiriman, tetapi baru satu slot tersimpan |
| TBINA GTPI | Cycle menyatakan 2 pengiriman, tetapi baru satu slot tersimpan |

## Vendor belum memiliki konfigurasi

ADIKU, AOYAMA, CHI, FCT, GIN, HPI, INA, ISA, MMI, MRP, MRP P1, MRP P2,
PDW, PLN-1, PLN-2, PLN-3, RMP, SAGA, SCI, SHT, STEP, SUGIN, TCF, TCF3, TKI,
TMM, dan TTMI.

## Tindak lanjut

Data tidak boleh diperbaiki otomatis karena setiap rit dan jam harus dikonfirmasi
oleh pemilik proses. Sebelum Tahap 2, minimal vendor yang akan dipakai dalam pilot
appointment perlu berstatus valid.

Audit dapat dijalankan kembali dengan:

```powershell
npm --prefix server run audit:cycles
```

