const cleanFilePart = (value, fallback = 'NA') => {
  const cleaned = String(value || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || fallback;
};

const formatLocalTimestamp = (date = new Date()) => {
  const pad = (value) => String(value).padStart(2, '0');
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
};

const stringifyDetails = (value) => {
  if (value == null || value === '') return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const getErrorDetails = (error) => {
  const response = error?.response && typeof error.response === 'object' ? error.response : null;
  return response?.details
    ?? response?.detail
    ?? response?.errorDetails
    ?? error?.details
    ?? '';
};

const getBomCycle = (error) => {
  const source = [
    error?.message,
    error?.response?.error,
    error?.response?.message,
    stringifyDetails(getErrorDetails(error)),
  ];
  for (const value of source) {
    const match = String(value || '').match(/BOM cycle detected\s*:\s*([^\r\n]+)/i);
    if (match) return match[1].trim();
  }
  return '';
};

/** Downloads an actionable workbook when a PRL release or forecast request fails. */
export const downloadPrlFailureReport = async ({
  operation,
  year,
  month,
  monthLabel,
  supplier,
  error,
  failedRows = [],
  warnings = [],
  status = 'GAGAL',
  releaseSummary = null,
  occurredAt = new Date(),
}) => {
  const xlsxModule = await import('xlsx');
  const XLSX = xlsxModule.default || xlsxModule;
  const message = String(error?.message || 'Unknown error').trim();
  const cyclePath = getBomCycle(error);
  const details = stringifyDetails(getErrorDetails(error));
  const operationLabel = String(operation || 'PRL').trim();
  const periodLabel = [monthLabel || month, year].filter(Boolean).join(' ');

  const summaryRows = [
    { Informasi: 'Proses', Nilai: operationLabel },
    { Informasi: 'Status', Nilai: status },
    { Informasi: 'Periode', Nilai: periodLabel || '-' },
    { Informasi: 'Supplier', Nilai: String(supplier || 'All Suppliers') },
    { Informasi: 'Waktu Laporan', Nilai: occurredAt.toLocaleString('id-ID') },
    { Informasi: 'HTTP Status', Nilai: error?.status || '-' },
    { Informasi: 'Kode Error', Nilai: error?.code || '-' },
    { Informasi: 'Pesan Error', Nilai: message },
    { Informasi: 'BOM Cycle', Nilai: cyclePath || '-' },
    { Informasi: 'Detail', Nilai: details || '-' },
    ...(releaseSummary ? [
      { Informasi: 'Item diproses', Nilai: releaseSummary.total ?? '-' },
      { Informasi: 'Rilis baru', Nilai: releaseSummary.released ?? '-' },
      { Informasi: 'Rilis ulang', Nilai: releaseSummary.replaced ?? '-' },
      { Informasi: 'Item gagal', Nilai: releaseSummary.failed ?? '-' },
      { Informasi: 'Tanggal rilis', Nilai: releaseSummary.releasedAt ? new Date(releaseSummary.releasedAt).toLocaleString('id-ID') : '-' },
    ] : []),
  ];
  const actionRows = cyclePath
    ? [{
      Masalah: 'BOM cycle terdeteksi',
      Detail: cyclePath,
      'Tindak Lanjut': 'Periksa Master BOM pada item di jalur cycle, hapus relasi parent-child yang kembali ke item sebelumnya, lalu ulangi proses.',
      'Status Review': '',
      'Catatan Perbaikan': '',
    }]
    : failedRows.length > 0
      ? failedRows.map((row) => ({
        Masalah: String(row.itemCode || row.uniq || 'Item'),
        Detail: String(row.reason || 'Gagal dirilis.'),
        'Tindak Lanjut': 'Perbaiki data item/BOM sesuai pesan, lalu ulangi rilis PRL.',
        'Status Review': '',
        'Catatan Perbaikan': '',
      }))
      : warnings.length === 0 && releaseSummary
        ? [{
            Masalah: 'Rilis PRL',
            Detail: 'Tidak ada item gagal atau peringatan.',
            'Tindak Lanjut': 'Tidak ada tindak lanjut.',
            'Status Review': '',
            'Catatan Perbaikan': '',
          }]
        : warnings.length > 0
          ? []
          : [{
            Masalah: message,
            Detail: details || '-',
            'Tindak Lanjut': 'Periksa data PRL/BOM dan koneksi server, lakukan perbaikan sesuai pesan error, lalu ulangi proses.',
            'Status Review': '',
            'Catatan Perbaikan': '',
          }];
  const warningRows = warnings.map((warning) => ({
    Masalah: 'BOM cycle dilewati saat kalkulasi Kanban',
    Detail: String(warning || ''),
    'Tindak Lanjut': 'Periksa Master BOM dan hapus relasi yang membentuk siklus. Rilis PRL tetap berhasil; hitung ulang Kanban setelah koreksi.',
    'Status Review': '',
    'Catatan Perbaikan': '',
  }));
  actionRows.push(...warningRows);

  const workbook = XLSX.utils.book_new();
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 22 }, { wch: 100 }];
  const actionSheet = XLSX.utils.json_to_sheet(actionRows);
  actionSheet['!cols'] = [
    { wch: 32 },
    { wch: 60 },
    { wch: 90 },
    { wch: 20 },
    { wch: 45 },
  ];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan Gagal');
  XLSX.utils.book_append_sheet(workbook, actionSheet, 'Tindak Lanjut');

  const operationSlug = cleanFilePart(operationLabel, 'PRL');
  const periodSlug = cleanFilePart(`${monthLabel || month || ''}-${year || ''}`, 'periode');
  const fileName = `${operationSlug}_Gagal_${periodSlug}_${formatLocalTimestamp(occurredAt)}.xlsx`;
  XLSX.writeFile(workbook, fileName);
  return fileName;
};
