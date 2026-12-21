import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, Download, Loader2, Mail, Printer, RefreshCw, Search, Users, X } from 'lucide-react';
import logoMatra from '../assets/logo-matra.png';
import logoPrl from '../assets/kop-mrp.png';
import { buildModelMap, formatModelCodes, parseModelCodes } from '../utils/modelUtils';
import { downloadPrlFailureReport } from '../utils/prlFailureDownload';
import { getPrlFluctuation } from '../utils/prlFluctuation';
import { buildPrlPdf, formatPrlAmount } from '../utils/prlPdf';

const monthLabelMap = {
  jan: 'JAN',
  feb: 'FEB',
  mar: 'MAR',
  apr: 'APR',
  may: 'MAY',
  jun: 'JUN',
  jul: 'JUL',
  aug: 'AUG',
  sep: 'SEP',
  oct: 'OCT',
  nov: 'NOV',
  dec: 'DEC',
};

const monthKeyToIndex = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const pad2 = (value) => String(value).padStart(2, '0');

const formatNumber = (value, digits = 0) => {
  const numeric = Number(value || 0);
  if (!Number.isFinite(numeric)) return '0';
  const fixed = numeric.toFixed(digits);
  return digits > 0 ? fixed.replace(/\.?0+$/, '') : String(Math.round(numeric));
};

const PRL_FORECAST_TIMEOUT_MS = 180000;

const getDefaultFocusPeriod = (sourceYear, sourceMonth) => {
  const now = new Date();
  const year = Number(sourceYear) || now.getFullYear();
  const month = pad2(monthKeyToIndex[String(sourceMonth || '').toLowerCase()] || now.getMonth() + 1);
  return `${year}-${month}`;
};

const TabPrlToSupplier = ({
  apiFetch,
  canEmailPrl,
  canViewPrl,
  currentYear,
  initialReport,
  masterModels,
  masterVendors,
  prlFilters,
  showToastMessage,
  onForecastFailure,
}) => {
  const [supplier, setSupplier] = useState(() => String(prlFilters?.supplier || '').trim());
  const [focusPeriod, setFocusPeriod] = useState(() => getDefaultFocusPeriod(prlFilters?.year || currentYear, prlFilters?.month));
  const [report, setReport] = useState(() => initialReport || null);
  const [loading, setLoading] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);
  const [printingPdf, setPrintingPdf] = useState(false);
  const [error, setError] = useState('');
  const [loadSummary, setLoadSummary] = useState(null);
  const [downloadingSkipped, setDownloadingSkipped] = useState(false);
  const [tablePagination, setTablePagination] = useState({ page: 1, perPage: 25 });
  const monthKeyByIndex = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const masterModelMap = useMemo(() => buildModelMap(masterModels || []), [masterModels]);
  const emailReviewRef = useRef(null);
  const loadReportSeqRef = useRef(0);
  const loadedReportKeyRef = useRef(canEmailPrl && prlFilters?.supplier && !initialReport?.email ? '' : initialReport?.__previewCacheKey || '');

  useEffect(() => {
    const currentSupplier = String(prlFilters?.supplier || '').trim();
    if (currentSupplier) {
      setSupplier(currentSupplier);
      return;
    }
  }, [prlFilters?.supplier]);

  useEffect(() => {
    const year = String(prlFilters?.year || currentYear || new Date().getFullYear());
    const month = String(prlFilters?.month || '').trim().toLowerCase();
    const monthIndex = monthKeyToIndex[month];
    if (!monthIndex) return;
    setFocusPeriod(`${year}-${pad2(monthIndex)}`);
  }, [currentYear, prlFilters?.month, prlFilters?.year]);

  const focusYear = Number(String(focusPeriod).split('-')[0]) || currentYear;
  const focusMonthIndex = Number(String(focusPeriod).split('-')[1]) - 1;
  const focusMonthKey = monthKeyByIndex[focusMonthIndex] || 'jul';
  const focusMonthLabel = monthLabelMap[focusMonthKey] || 'JUL';
  const currentPreviewCacheKey = useMemo(() => {
    const year = String(focusYear || currentYear || new Date().getFullYear()).trim();
    const month = String(focusMonthKey || '').trim().toLowerCase();
    const supplierKey = String(supplier || '').trim().toLowerCase() || 'all';
    if (!year || !month) return '';
    return `${year}:${month}:${supplierKey}`;
  }, [currentYear, focusMonthKey, focusYear, supplier]);

  const supplierOptions = useMemo(() => {
    const items = Array.isArray(masterVendors) ? masterVendors : [];
    return items
      .map((vendor) => ({ id: String(vendor.id || '').trim(), name: String(vendor.name || '').trim() }))
      .filter((vendor) => vendor.id);
  }, [masterVendors]);

  const selectedSupplierName = useMemo(() => {
    if (!supplier) return 'All Suppliers';
    const vendor = supplierOptions.find((item) => item.id.toLowerCase() === supplier.toLowerCase())
      || supplierOptions.find((item) => item.name.toLowerCase() === supplier.toLowerCase());
    return vendor ? `${vendor.id} - ${vendor.name}` : supplier;
  }, [supplier, supplierOptions]);

  useEffect(() => {
    if (!initialReport) return;
    if (initialReport.__previewCacheKey !== currentPreviewCacheKey) return;
    setReport(initialReport);
    if (!canEmailPrl || !supplier || initialReport.email) {
      loadedReportKeyRef.current = initialReport.__previewCacheKey || currentPreviewCacheKey;
    }
    setError('');
  }, [canEmailPrl, currentPreviewCacheKey, initialReport, supplier]);

  const resolveModelLabel = useCallback((rawModel) => {
    const modelText = String(rawModel || '').trim();
    if (!modelText) return '-';
    const parsedCodes = parseModelCodes(modelText);
    if (parsedCodes.length > 0) {
      const formatted = formatModelCodes(masterModelMap, parsedCodes);
      if (formatted) return formatted;
    }
    const firstToken = modelText.split(' - ')[0].trim();
    if (firstToken) {
      const mapped = masterModelMap.get(firstToken);
      if (mapped?.code) return mapped.code;
    }
    return modelText;
  }, [masterModelMap]);

  const reportRows = useMemo(() => (Array.isArray(report?.rows) ? report.rows : []), [report?.rows]);
  const monthSlots = useMemo(() => (Array.isArray(report?.monthSlots) ? report.monthSlots : []), [report?.monthSlots]);

  const buildPageSequence = (current, total) => {
    const items = [];
    const maxButtons = 5;
    let start = Math.max(1, current - 2);
    let end = Math.min(total, start + maxButtons - 1);
    if (end - start < maxButtons - 1) {
      start = Math.max(1, end - maxButtons + 1);
    }
    if (start > 1) {
      items.push({ type: 'page', value: 1 });
      if (start > 2) items.push({ type: 'ellipsis' });
    }
    for (let page = start; page <= end; page += 1) {
      items.push({ type: 'page', value: page });
    }
    if (end < total) {
      if (end < total - 1) items.push({ type: 'ellipsis' });
      items.push({ type: 'page', value: total });
    }
    return items;
  };

  const paginatedMeta = useMemo(() => {
    const total = reportRows.length;
    const perPage = Number(tablePagination.perPage || 25);
    const totalPages = Math.max(1, Math.ceil(total / perPage));
    const page = Math.min(Math.max(1, Number(tablePagination.page || 1)), totalPages);
    const startIndex = total === 0 ? 0 : (page - 1) * perPage + 1;
    const endIndex = Math.min(total, page * perPage);
    const rows = reportRows.slice((page - 1) * perPage, (page - 1) * perPage + perPage);
    return {
      page,
      perPage,
      total,
      totalPages,
      startIndex,
      endIndex,
      rows,
    };
  }, [reportRows, tablePagination.page, tablePagination.perPage]);

  useEffect(() => {
    setTablePagination((prev) => {
      const totalPages = Math.max(1, Math.ceil(reportRows.length / (prev.perPage || 25)));
      const safePage = Math.min(Math.max(1, prev.page || 1), totalPages);
      if (safePage === prev.page) return prev;
      return { ...prev, page: safePage };
    });
  }, [reportRows.length]);

  useEffect(() => {
    setTablePagination((prev) => ({ ...prev, page: 1 }));
  }, [report?.documentNumber, supplier, focusPeriod]);

  const loadReport = useCallback(async ({ force = false } = {}) => {
    if (!apiFetch) return;
    if (!force && loadedReportKeyRef.current && loadedReportKeyRef.current === currentPreviewCacheKey) {
      return;
    }
    const requestSeq = ++loadReportSeqRef.current;
    setLoading(true);
    setError('');
    setLoadSummary(null);
    try {
      const params = new URLSearchParams();
      params.set('year', String(focusYear));
      params.set('month', focusMonthKey);
      params.set('recordFailure', '1');
      if (supplier) {
        params.set('supplier', supplier);
        if (canEmailPrl) params.set('includeEmailStatus', '1');
      }
      const data = await apiFetch(`/api/prl/forecast-preview?${params.toString()}`, {
        timeoutMs: PRL_FORECAST_TIMEOUT_MS,
        suppressErrorToast: true,
      });
      if (requestSeq !== loadReportSeqRef.current) return;
      const nextReport = data ? { ...data, __previewCacheKey: currentPreviewCacheKey } : null;
      setReport(nextReport);
      loadedReportKeyRef.current = currentPreviewCacheKey;
      const fetchedRows = Array.isArray(data?.rows) ? data.rows : [];
      const focusMonthRows = fetchedRows.filter((row) => Number(row?.months?.n || 0) > 0);
      const skippedRows = fetchedRows.filter((row) => Number(row?.months?.n || 0) <= 0);
      const summaryMessage = fetchedRows.length > 0
        ? `Kalkulasi BOM selesai. Total item: ${fetchedRows.length}, qty aktif > 0: ${focusMonthRows.length}, qty 0: ${skippedRows.length}.`
        : 'Kalkulasi BOM selesai. Tidak ada item yang masuk ke BOM aktif bulan ini.';
      setLoadSummary({
        open: true,
        status: fetchedRows.length > 0 ? 'success' : 'failed',
        message: summaryMessage,
        totalItems: fetchedRows.length,
        updated: focusMonthRows.length,
        skipped: skippedRows.length,
        detailRows: skippedRows.map((row, index) => ({
          rowNumber: index + 1,
          uniq: row?.itemCode || '-',
          partNo: row?.partNo || row?.itemCode || '-',
          description: row?.description || '-',
          model: resolveModelLabel(row?.model),
          calculatedQty: Number(row?.months?.n || 0),
          reason: row?.skipReason || 'Qty periode ini 0. Periksa forecast parent, BOM aktif, dan alokasi supplier.',
          warnings: Array.isArray(row?.skipDataWarnings) ? row.skipDataWarnings : [],
          note: row?.parentPlanNote || '',
          parentTooltip: Array.isArray(row?.parentPlanParents) && row.parentPlanParents.length > 0
            ? row.parentPlanParents
              .map((parent) => `${parent.parentCode || '-'}${parent.parentName ? ` - ${parent.parentName}` : ''}: forecast ${parent.parentForecastStatus === 'missing' ? 'tidak tersedia' : formatNumber(parent.parentPlanQty || 0, 0)}, qty BOM ${formatNumber(parent.quantity || 0, 3)}`)
              .join('\n')
            : '',
        })),
      });
    } catch (requestError) {
      onForecastFailure?.();
      if (requestSeq !== loadReportSeqRef.current) return;
      const message = requestError?.message || 'Gagal memuat forecast supplier.';
      setError(message);
      loadedReportKeyRef.current = '';
      setLoadSummary({
        open: true,
        status: 'failed',
        message,
        totalItems: 0,
        updated: 0,
        skipped: 0,
        detailRows: [],
      });
      try {
        const fileName = await downloadPrlFailureReport({
          operation: 'Forecast_PRL',
          year: focusYear,
          month: focusMonthKey,
          monthLabel: focusMonthLabel,
          supplier: selectedSupplierName,
          error: requestError,
        });
        showToastMessage?.(`Forecast gagal. Laporan otomatis didownload: ${fileName}.`);
      } catch (downloadError) {
        console.error('Gagal membuat laporan error forecast PRL:', downloadError);
        showToastMessage?.(`Forecast gagal: ${message}. Laporan gagal tidak dapat didownload.`);
      }
    } finally {
      if (requestSeq === loadReportSeqRef.current) {
        setLoading(false);
      }
    }
  }, [apiFetch, canEmailPrl, currentPreviewCacheKey, focusMonthKey, focusMonthLabel, focusYear, onForecastFailure, resolveModelLabel, selectedSupplierName, showToastMessage, supplier]);

  useEffect(() => () => {
    loadReportSeqRef.current += 1;
  }, []);

  const handleDownloadSkipped = useCallback(async () => {
    const detailRows = Array.isArray(loadSummary?.detailRows) ? loadSummary.detailRows : [];
    if (detailRows.length === 0 || downloadingSkipped) return;

    setDownloadingSkipped(true);
    try {
      const xlsxModule = await import('xlsx');
      const XLSX = xlsxModule.default || xlsxModule;
      const workbook = XLSX.utils.book_new();
      const summaryRows = [
        { Informasi: 'Supplier', Nilai: selectedSupplierName },
        { Informasi: 'Periode', Nilai: `${focusMonthLabel} ${focusYear}` },
        { Informasi: 'Total Items', Nilai: Number(loadSummary?.totalItems || 0) },
        { Informasi: 'Qty aktif (>0)', Nilai: Number(loadSummary?.updated || 0) },
        { Informasi: 'Qty 0', Nilai: Number(loadSummary?.skipped || 0) },
        { Informasi: 'Waktu Download', Nilai: new Date().toLocaleString('id-ID') },
      ];
      const exportRows = detailRows.map((row, index) => ({
        Row: row.rowNumber || index + 1,
        Uniq: row.uniq || '-',
        'Part No': row.partNo || '-',
        'Part Name': row.description || '-',
        Model: row.model || '-',
        'Qty Aktif': Number(row.calculatedQty || 0),
        'Alasan Qty 0': row.reason || '-',
        'Peringatan Data Master': (row.warnings || []).join('; '),
        Catatan: row.note || '',
        'Detail Parent Production Plan': row.parentTooltip || '',
        'Status Review': '',
        'Catatan / Perbaikan': '',
      }));

      const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
      summarySheet['!cols'] = [{ wch: 20 }, { wch: 42 }];

      const detailSheet = XLSX.utils.json_to_sheet(exportRows);
      detailSheet['!cols'] = [
        { wch: 8 },
        { wch: 20 },
        { wch: 24 },
        { wch: 42 },
        { wch: 24 },
        { wch: 12 },
        { wch: 46 },
        { wch: 48 },
        { wch: 32 },
        { wch: 55 },
        { wch: 20 },
        { wch: 42 },
      ];
      detailSheet['!autofilter'] = { ref: detailSheet['!ref'] };
      detailSheet['!freeze'] = { xSplit: 0, ySplit: 1 };

      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Ringkasan');
      XLSX.utils.book_append_sheet(workbook, detailSheet, 'Detail Skipped');

      const supplierSlug = String(supplier || 'all-suppliers')
        .trim()
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'all-suppliers';
      XLSX.writeFile(
        workbook,
        `PRL_Skipped_${focusYear}_${focusMonthLabel}_${supplierSlug}.xlsx`,
      );
      showToastMessage?.(`${detailRows.length} item skipped berhasil didownload.`);
    } catch (downloadError) {
      showToastMessage?.(downloadError?.message || 'Gagal membuat file detail skipped.');
    } finally {
      setDownloadingSkipped(false);
    }
  }, [
    downloadingSkipped,
    focusMonthLabel,
    focusYear,
    loadSummary,
    selectedSupplierName,
    showToastMessage,
    supplier,
  ]);

  useEffect(() => {
    if (!canViewPrl) return;
    if (!focusMonthKey) return;
    loadReport();
  }, [canViewPrl, focusMonthKey, loadReport]);

  const currentReport = report?.__previewCacheKey === currentPreviewCacheKey && !loading && !error ? report : null;
  const emailState = canEmailPrl && supplier ? currentReport?.email : null;
  const hadPreviousEmail = Boolean(emailState?.sentAt || emailState?.sendCount > 0);
  const isEmailRevision = emailState?.status === 'revision';
  const recipientEmail = String(currentReport?.supplier?.email || '').trim();

  const preparePrlPdf = async () => {
    const code = String(currentReport.supplier?.code || 'ALL').trim().toUpperCase();
    const documents = await apiFetch('/api/prl/documents', {
      method: 'POST',
      body: {
        year: currentReport.year,
        month: currentReport.monthKey,
        suppliers: [{ code, name: currentReport.supplier?.name }],
      },
      suppressErrorToast: true,
    });
    const document = documents[code];
    const pdf = await buildPrlPdf([{
      ...currentReport,
      ...document,
      rows: currentReport.rows.map((row) => ({ ...row, model: resolveModelLabel(row.model) })),
    }], { logoUrl: logoPrl || logoMatra });
    return { pdf, document };
  };

  const sendPrlEmail = async () => {
    if (!emailState || !reportRows.length || sendingEmail || printingPdf) return;
    const resend = emailState.status === 'sent';
    setSendingEmail(true);
    try {
      const { pdf } = await preparePrlPdf();
      const result = await apiFetch('/api/prl/send-pdf-email', {
        method: 'POST',
        body: {
          supplier: currentReport.supplier.code,
          year: currentReport.year,
          month: currentReport.monthKey,
          forecastHash: emailState.forecastHash,
          sendCount: emailState.sendCount,
          resend,
          pdfBase64: pdf.output('datauristring').split(',')[1],
        },
        timeoutMs: PRL_FORECAST_TIMEOUT_MS,
        suppressErrorToast: true,
      });
      setReport((current) => current?.__previewCacheKey === currentReport.__previewCacheKey
        && current.email?.forecastHash === emailState.forecastHash ? { ...current, email: result.email } : current);
      showToastMessage?.(`Email PRL berhasil dikirim ke ${result.email.sentTo}.`);
    } catch (sendError) {
      showToastMessage?.(`Gagal mengirim email PRL: ${sendError.message}`);
    } finally {
      setSendingEmail(false);
    }
  };

  const handleEmail = () => {
    if (!emailState || !reportRows.length || sendingEmail || printingPdf) return;
    if (hadPreviousEmail) {
      emailReviewRef.current?.showModal();
      return;
    }
    if (window.confirm(`Kirim tautan PDF PRL ${currentReport.monthLabel} ke ${selectedSupplierName} melalui email Master Supplier?`)) {
      void sendPrlEmail();
    }
  };

  const handlePrint = async () => {
    if (!currentReport || !reportRows.length || printingPdf || sendingEmail) return;
    setPrintingPdf(true);
    try {
      const { pdf, document } = await preparePrlPdf();
      pdf.save(`${document.documentNumber.replace(/[^a-zA-Z0-9_-]/g, '-')}.pdf`);
    } catch (printError) {
      showToastMessage?.(`Gagal menyiapkan PDF PRL: ${printError.message}`);
    } finally {
      setPrintingPdf(false);
    }
  };

  if (!canViewPrl) {
    return (
      <div className="rounded-xl border bg-white p-6 text-sm text-slate-500">
        Anda tidak memiliki akses untuk melihat PRL to Supplier.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {hadPreviousEmail && (
        <dialog
          ref={emailReviewRef}
          aria-labelledby="prl-email-review-title"
          className="m-auto max-h-[90vh] w-[92vw] max-w-xl overflow-auto rounded-2xl border border-slate-200 bg-white text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
        >
          <form onSubmit={(event) => {
            event.preventDefault();
            emailReviewRef.current?.close();
            void sendPrlEmail();
          }}>
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 id="prl-email-review-title" className="text-base font-semibold">Ringkasan Pengiriman Forecast</h2>
              <p className="mt-1 text-sm text-slate-600">
                {isEmailRevision ? 'Forecast berubah sejak email terakhir. Tinjau PDF sebelum mengirim revisi.' : 'Versi forecast ini sudah pernah dikirim. Periksa detail sebelum mengirim ulang.'}
              </p>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 px-5 py-4 text-sm">
              <dt className="text-slate-600">Supplier</dt><dd className="font-medium">{selectedSupplierName}</dd>
              <dt className="text-slate-600">Nomor PRL</dt><dd>{currentReport.documentNumber}</dd>
              <dt className="text-slate-600">Periode / item</dt><dd>{currentReport.monthLabel} · {reportRows.length} item</dd>
              <dt className="text-slate-600">Penerima saat ini</dt>
              <dd className="break-words">{recipientEmail && recipientEmail !== '-' ? recipientEmail : 'Belum diisi di Master Supplier'}</dd>
              <dt className="text-slate-600">Pengiriman terakhir</dt>
              <dd>{emailState.sentAt ? new Date(emailState.sentAt).toLocaleString('id-ID') : '-'}</dd>
              <dt className="text-slate-600">Penerima terakhir</dt><dd className="break-words">{emailState.sentTo || '-'}</dd>
              <dt className="text-slate-600">Jumlah pengiriman</dt><dd>{emailState.sendCount || 0} kali</dd>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
              <button type="button" onClick={handlePrint} disabled={printingPdf} className="inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50">
                {printingPdf ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Unduh PDF
              </button>
              <div className="ml-auto flex gap-2">
                <button type="button" onClick={() => emailReviewRef.current?.close()} className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100">Batal</button>
                <button type="submit" disabled={printingPdf || !recipientEmail || recipientEmail === '-'} className="rounded-lg bg-blue-700 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                  {isEmailRevision ? 'Kirim Revisi' : 'Kirim Ulang'}
                </button>
              </div>
            </div>
          </form>
        </dialog>
      )}
      {loadSummary?.open && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
            <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-slate-900">Ringkasan Kalkulasi BOM</div>
                <div className={`mt-1 text-xs ${loadSummary.status === 'success' ? 'text-emerald-700' : 'text-rose-700'}`}>
                  {loadSummary.message}
                </div>
                <p className="mt-1 max-w-2xl text-xs text-slate-500">
                  Item ditandai jika qty forecast pada periode terpilih bernilai 0. Alasan menjelaskan kondisi forecast parent, BOM aktif, atau alokasi supplier; SNP kosong ditampilkan sebagai peringatan data master.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoadSummary(null)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50"
                aria-label="Tutup ringkasan"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 px-4 py-4 text-xs">
              <div className="rounded-xl bg-slate-50 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-slate-500">Total Items</div>
                <div className="mt-1 font-semibold text-slate-800">{loadSummary.totalItems || 0}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-emerald-600">Qty Aktif (&gt; 0)</div>
                <div className="mt-1 font-semibold text-emerald-700">{loadSummary.updated || 0}</div>
              </div>
              <div className="rounded-xl bg-amber-50 px-3 py-2">
                <div className="text-[10px] uppercase tracking-wide text-amber-600">Qty 0</div>
                <div className="mt-1 font-semibold text-amber-700">{loadSummary.skipped || 0}</div>
              </div>
            </div>
            <div className="border-t border-slate-100 px-4 py-3">
              <div className="mb-2 text-xs font-semibold text-slate-700">Detail item tanpa qty aktif</div>
              <div className="max-h-[42vh] overflow-auto rounded-xl border border-slate-200">
                <table className="min-w-[900px] text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="p-2 text-left">No.</th>
                      <th className="p-2 text-left">UNIQ / Part No</th>
                      <th className="p-2 text-left">Nama Part</th>
                      <th className="p-2 text-left">Model</th>
                      <th className="p-2 text-right">Qty Periode</th>
                      <th className="p-2 text-left">Penyebab qty 0</th>
                      <th className="p-2 text-left">Peringatan data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Array.isArray(loadSummary.detailRows) && loadSummary.detailRows.length > 0 ? (
                      loadSummary.detailRows.map((row, index) => (
                        <tr key={`${row.partNo || 'row'}-${index}`} className="border-t">
                          <td className="p-2">{row.rowNumber || index + 1}</td>
                          <td className="p-2"><div className="font-semibold">{row.uniq || '-'}</div><div className="text-slate-500">{row.partNo || '-'}</div></td>
                          <td className="p-2">{row.description || '-'}</td>
                          <td className="p-2">{row.model || '-'}</td>
                          <td className="p-2 text-right">{formatNumber(row.calculatedQty || 0, 0)}</td>
                          <td className="p-2">
                            <div className="min-w-[260px] whitespace-normal">{row.reason || '-'}</div>
                            {row.parentTooltip && (
                              <details className="mt-2 text-[11px] text-slate-600">
                                <summary className="cursor-pointer font-semibold text-sky-700">Lihat forecast parent &amp; qty BOM</summary>
                                <pre className="mt-1 whitespace-pre-wrap rounded bg-slate-50 p-2 font-sans">{row.parentTooltip}</pre>
                              </details>
                            )}
                            {row.note && (
                              <div
                                className="mt-1 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700"
                                title={row.parentTooltip || row.note}
                              >
                                {row.note}
                              </div>
                            )}
                          </td>
                          <td className="p-2">
                            {row.warnings?.length
                              ? <ul className="min-w-[200px] list-inside list-disc space-y-1 text-amber-800">{row.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
                              : <span className="text-slate-400">-</span>}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={7} className="p-3 text-center text-slate-400">
                          Tidak ada item yang di-skip.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
              <button
                type="button"
                onClick={handleDownloadSkipped}
                disabled={downloadingSkipped || !Array.isArray(loadSummary.detailRows) || loadSummary.detailRows.length === 0}
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {downloadingSkipped ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                {downloadingSkipped ? 'Menyiapkan...' : 'Download Detail Skipped'}
              </button>
              <button
                type="button"
                onClick={() => setLoadSummary(null)}
                className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-lg font-semibold text-slate-900">PRL to Supplier</div>
            <div className="text-xs text-slate-500">Hasil BOM explosion resmi per supplier untuk kebutuhan cetak.</div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => loadReport({ force: true })}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw size={14} /> Muat Ulang
            </button>
            <button
              type="button"
              onClick={handlePrint}
              disabled={!currentReport || !reportRows.length || printingPdf || sendingEmail}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {printingPdf ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />} Cetak ke PDF
            </button>
            {canEmailPrl && (
              <button
                type="button"
                onClick={handleEmail}
                disabled={!emailState || !reportRows.length || sendingEmail || printingPdf}
                title={!supplier ? 'Pilih satu supplier untuk mengirim email PRL' : undefined}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sendingEmail ? <Loader2 size={14} className="animate-spin" /> : <Mail size={14} />}
                {sendingEmail ? 'Mengirim…' : emailState?.status === 'revision' ? 'Email Revisi' : 'Email'}
              </button>
            )}
          </div>
        </div>

        {emailState?.status === 'revision' && (
          <div role="status" className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Forecast berubah sejak email terakhir. {reportRows.length ? 'Klik Email Revisi untuk mengirim tautan PDF terbaru.' : 'Forecast kini kosong. Periksa periode ini sebelum menghubungi supplier.'}
          </div>
        )}
        {emailState?.sentAt && (
          <div className="mt-2 text-xs text-slate-500">
            Email terakhir {new Date(emailState.sentAt).toLocaleString('id-ID')} · {emailState.sentTo}
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-3">
          <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Users size={16} className="text-slate-500" />
            <select
              value={supplier}
              onChange={(event) => setSupplier(event.target.value)}
              className="w-full bg-transparent text-sm outline-none"
            >
              <option value="">All Suppliers</option>
              {supplierOptions.map((vendor) => (
                <option key={vendor.id} value={vendor.id}>
                  {vendor.id} - {vendor.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
            <Calendar size={16} className="text-slate-500" />
            <input
              type="month"
              value={focusPeriod}
              onChange={(event) => setFocusPeriod(event.target.value)}
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <Search size={16} className="mr-2 text-slate-500" />
            <div className="leading-tight">
              <div className="font-semibold text-slate-800">{selectedSupplierName}</div>
              <div className="text-xs text-slate-500">Bulan fokus {focusMonthLabel} {focusYear}</div>
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {error}
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/*
          keep the preview inside a single card; print layout below mirrors the physical form.
        */}
        <div className="border-b border-slate-200 px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-slate-900">Forecast Preview</div>
              <div className="text-xs text-slate-500">
                {report?.supplier?.name || selectedSupplierName} - {report?.monthLabel || focusMonthLabel} {focusYear}
              </div>
            </div>
            <div className="text-xs text-slate-500">
              {loading && reportRows.length === 0 ? 'Memuat data...' : `${reportRows.length} baris`}
            </div>
          </div>
        </div>

        {loading && reportRows.length === 0 && (
          <div className="flex items-center gap-2 px-4 py-6 text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> Memuat forecast supplier...
          </div>
        )}

        {!loading && reportRows.length === 0 && (
          <div className="px-4 py-8 text-sm text-slate-500">
            Belum ada data forecast untuk supplier dan bulan yang dipilih.
          </div>
        )}

        {!loading && reportRows.length > 0 && (
          <div className="overflow-x-auto">
            <div className="min-w-[1380px] p-4">
              <div className="grid grid-cols-[1.45fr_0.7fr_1.1fr] gap-3 items-start">
                <div className="flex items-start gap-3">
                  <img src={logoPrl || logoMatra} alt="Logo PT Matra Roda Piranti" className="h-12 w-12 object-contain" />
                  <div className="text-xs leading-tight text-slate-700">
                    <div className="text-base font-bold text-slate-900">PT. MATRA RODA PIRANTI</div>
                    <div>PRODUCTION CONTROL DEPARTMENT</div>
                    <div>PART PROCUREMENT &amp; LOGISTIC DEPARTMENT</div>
                    <div className="mt-2 text-[11px]">
                      <div><span className="font-semibold">FORECAST ORDER</span></div>
                      <div>MONTH : {focusMonthLabel}</div>
                      <div>SUPPLIER : {report?.supplier?.name || selectedSupplierName}</div>
                      <div>CODE : {report?.supplier?.code || supplier || 'ALL'}</div>
                    </div>
                  </div>
                </div>
                <div className="mx-auto w-full max-w-[170px] rounded border border-slate-400 text-center">
                  <div className="bg-slate-500 px-2 py-1 text-[10px] font-bold text-white">#PRL NUMBER</div>
                  <div className="px-3 py-4 text-sm font-semibold text-slate-800">{report?.documentNumber || '-'}</div>
                </div>
              </div>

              <div className="mt-3 flex justify-between text-[11px] text-slate-700">
                <div className="space-y-0.5">
                  <div><span className="font-semibold">Working Days:</span> {formatNumber(report?.workingDays || 0, 0)} HK</div>
                  <div><span className="font-semibold">Month Focus:</span> {report?.monthLabel || focusMonthLabel}</div>
                </div>
                <div className="text-right">
                  <div>PRINT DATE : {report?.printDate || new Date().toLocaleDateString('id-ID')}</div>
                  <div>Total Item : {reportRows.length}</div>
                </div>
              </div>

              <div className="mt-3 border-t border-slate-300 pt-3">
                <table className="w-full table-fixed border-collapse text-xs text-slate-800">
                  <colgroup>
                    <col className="w-[3%]" />
                    <col className="w-[18%] min-w-[200px]" />
                    <col className="w-[5%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[5%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                    <col className="w-[4%]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-100">
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">No</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center min-w-[200px]">Part No / Deskripsi</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">Model</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">SNP</th>
                      <th colSpan={2} className="border border-slate-300 px-1 py-1 text-center">QTY/DAY</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">UOM</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">Type Pack</th>
                      <th colSpan={4} className="border border-slate-300 px-1 py-1 text-center">QTY/WEEK</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N-1<br />{monthSlots[0]?.monthLabel || '-'}<br />({formatNumber(monthSlots[0]?.workingDays || 0, 0)} HK)</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N<br />{monthSlots[1]?.monthLabel || '-'}<br />({formatNumber(monthSlots[1]?.workingDays || 0, 0)} HK)</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N+1<br />{monthSlots[2]?.monthLabel || '-'}<br />({formatNumber(monthSlots[2]?.workingDays || 0, 0)} HK)</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N+2<br />{monthSlots[3]?.monthLabel || '-'}<br />({formatNumber(monthSlots[3]?.workingDays || 0, 0)} HK)</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N+3<br />{monthSlots[4]?.monthLabel || '-'}<br />({formatNumber(monthSlots[4]?.workingDays || 0, 0)} HK)</th>
                      <th rowSpan={2} className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">Fluctuation<br />(N-1 =&gt; N)</th>
                    </tr>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N-1</th>
                      <th className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">N</th>
                      <th className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">I</th>
                      <th className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">II</th>
                      <th className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">III</th>
                      <th className="border border-slate-300 px-1 py-1 text-center whitespace-nowrap">IV</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedMeta.rows.map((row, index) => {
                      const { label, color } = getPrlFluctuation(row.months?.nMinus1, row.months?.n);
                      return (
                      <tr key={`${row.itemCode || row.partNo || index}`} className="odd:bg-white even:bg-slate-50">
                        <td className="border border-slate-200 px-1 py-1 text-center whitespace-nowrap">{paginatedMeta.startIndex + index}</td>
                        <td className="border border-slate-200 px-1 py-1 text-left align-top whitespace-normal break-words">
                          <div className="font-semibold leading-tight">{row.partNo || row.itemCode || '-'}</div>
                          <div className="text-[10px] leading-tight text-slate-600">
                            Model: {resolveModelLabel(row.model)} | Uniq: {row.itemCode || '-'}
                          </div>
                          <div className="text-[10px] leading-tight text-slate-500">{row.description || '-'}</div>
                          {supplier && Number.isFinite(row.supplierSharePercent) && (
                            <div className="mt-1 text-[10px] font-medium leading-tight text-slate-600">
                              Porsi {row.supplierSharePercent.toLocaleString('id-ID')}% · Total N {formatPrlAmount(row.fullDemandMonths?.n)} {row.uom}
                            </div>
                          )}
                        </td>
                        <td className="border border-slate-200 px-1 py-1 text-center whitespace-nowrap">{resolveModelLabel(row.model)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatNumber(row.snp, 0)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.qtyDayMinusOne)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.qtyDayCurrent)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-center whitespace-nowrap">{row.uom || '-'}</td>
                        <td className="border border-slate-200 px-1 py-1 text-center whitespace-nowrap">{row.typePack || '-'}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.weekI)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.weekII)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.weekIII)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.weekIV)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.months?.nMinus1)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.months?.n)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.months?.nPlus1)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.months?.nPlus2)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-right whitespace-nowrap">{formatPrlAmount(row.months?.nPlus3)}</td>
                        <td className="border border-slate-200 px-1 py-1 text-center font-bold whitespace-pre-line" style={{ color: `rgb(${color.join(', ')})` }}>
                          {label.replace(' ', '\n')}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="pagination-component mt-3 flex flex-col gap-3 text-[11px] text-slate-600 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Rows per page:</span>
                    <select
                      value={paginatedMeta.perPage}
                      onChange={(event) => setTablePagination({ page: 1, perPage: Number(event.target.value) || 25 })}
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
                    >
                      {[25, 50, 75, 100].map((value) => (
                        <option key={value} value={value}>{value}</option>
                      ))}
                    </select>
                    <span className="text-slate-500">
                      Showing {paginatedMeta.startIndex} to {paginatedMeta.endIndex} of {paginatedMeta.total} entries
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setTablePagination((prev) => ({ ...prev, page: Math.max(1, paginatedMeta.page - 1) }))}
                      disabled={paginatedMeta.page <= 1}
                      className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Previous
                    </button>
                    {buildPageSequence(paginatedMeta.page, paginatedMeta.totalPages).map((entry, index) => (
                      entry.type === 'ellipsis' ? (
                        <span key={`ellipsis-${index}`} className="px-2 text-slate-400">...</span>
                      ) : (
                        <button
                          key={`page-${entry.value}`}
                          type="button"
                          onClick={() => setTablePagination((prev) => ({ ...prev, page: entry.value }))}
                          className={`rounded border px-2 py-1 font-semibold ${paginatedMeta.page === entry.value ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}
                        >
                          {entry.value}
                        </button>
                      )
                    ))}
                    <button
                      type="button"
                      onClick={() => setTablePagination((prev) => ({ ...prev, page: Math.min(paginatedMeta.totalPages, paginatedMeta.page + 1) }))}
                      disabled={paginatedMeta.page >= paginatedMeta.totalPages}
                      className="rounded border border-slate-300 px-2 py-1 font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </div>

            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default TabPrlToSupplier;
