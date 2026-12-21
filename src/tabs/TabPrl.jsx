import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  ChevronDown,
  Download,
  FileSpreadsheet,
  FileUp,
  Filter,
  History,
  Loader2,
  Printer,
  Rocket,
  Search,
  Users,
  Upload,
} from 'lucide-react';

import ImportHistoryTable from '../components/ImportHistoryTable';
import ImportSummaryModal from '../components/ImportSummaryModal';
import TabPrlToSupplier from './TabPrlToSupplier';
import { downloadPrlFailureReport } from '../utils/prlFailureDownload';

const PRL_FORECAST_TIMEOUT_MS = 180000;
const prlActivityLabels = { import: 'Upload PRL', release: 'Rilis PRL', forecast: 'Forecast Supplier' };

const TabPrl = (props) => {
  const {
    mainTab,
    apiFetch,
    currentYear,
    prlImportRef,
    prlImportHistoryError,
    prlImportHistoryLoading,
    prlImportHistoryRows,
    prlImportSummary,
    setPrlImportSummary,
    prlReleaseSummary,
    setPrlReleaseSummary,
    prlReleaseLoading,
    handlePrlImport,
    handlePrlPrintPdf,
    setPrlMenuOpen,
    prlMenuOpen,
    handlePrlExport,
    handlePrlTemplateDownload,
    setPrlFlowOpen,
    prlFlowOpen,
    prlFilters,
    canViewPrl,
    canPrlProcess,
    canPrlImport,
    setPrlFilters,
    masterModels,
    masterCategories,
    masterVendors,
    prlCategoryOptions,
    monthKeyByIndex,
    handlePrlPeriodChange,
    handlePrlRelease,
    prlMonthLabel,
    prlAutoDraftSummary,
    prlActiveMonthKey,
    prlForecastSlots,
    getPrlPeriodQty,
    prlActiveMonthLabel,
    prlLoading,
    prlColumns,
    prlMonthKeys,
    prlPaginationMeta,
    formatModelCodes,
    masterModelsMap,
    formatNumber0,
    packingNameByCode,
    getPrlTypePack,
    getPrlVolPerDay,
    renderPaginationControls,
    showToastMessage,
    refreshPrlImportHistory,
  } = props;

  const [modelFilterOpen, setModelFilterOpen] = useState(false);
  const [modelFilterQuery, setModelFilterQuery] = useState('');
  const [categoryFilterOpen, setCategoryFilterOpen] = useState(false);
  const [categoryFilterQuery, setCategoryFilterQuery] = useState('');
  const [supplierPreviewOpen, setSupplierPreviewOpen] = useState(false);
  const [releaseReportDownloading, setReleaseReportDownloading] = useState(false);
  const historyDialogRef = useRef(null);
  const prlToolsButtonRef = useRef(null);

  const openPrlHistory = () => {
    setPrlMenuOpen(false);
    historyDialogRef.current?.showModal();
    void refreshPrlImportHistory();
  };

  const downloadHistoryError = async (row) => {
    try {
      await downloadPrlFailureReport({
        operation: row.operation === 'release' ? 'Rilis_PRL' : 'Forecast_PRL',
        year: row.period_year,
        month: row.period_month,
        monthLabel: prlMonthLabel(row.period_month),
        supplier: row.supplier_scope,
        occurredAt: new Date(row.finished_at || row.created_at),
        error: { message: row.error_message, status: row.http_status },
      });
    } catch {
      showToastMessage('Gagal mengunduh laporan PRL.');
    }
  };

  const downloadReleaseReport = async () => {
    if (!prlReleaseSummary || releaseReportDownloading) return;
    setReleaseReportDownloading(true);
    try {
      const failedRows = Array.isArray(prlReleaseSummary.failedRows) ? prlReleaseSummary.failedRows : [];
      const warnings = Array.isArray(prlReleaseSummary.kanbanWarnings) ? prlReleaseSummary.kanbanWarnings : [];
      const error = prlReleaseSummary.downloadError || {
        message: prlReleaseSummary.kanbanError
          || failedRows.map((row) => `${row.itemCode || 'Item'}: ${row.reason || 'Gagal dirilis'}`).join('\n')
          || 'Rilis PRL selesai dengan peringatan.',
      };
      const fileName = await downloadPrlFailureReport({
        operation: 'Rilis_PRL',
        year: prlFilters.year || currentYear,
        month: prlFilters.month,
        monthLabel: prlMonthLabel(prlFilters.month),
        supplier: prlFilters.supplier,
        error,
        failedRows,
        warnings,
        status: prlReleaseSummary.confirmed
          ? failedRows.length > 0
            ? 'SELESAI SEBAGIAN'
            : warnings.length > 0 || prlReleaseSummary.kanbanError
              ? 'SELESAI DENGAN PERINGATAN'
              : 'BERHASIL'
          : 'GAGAL DIKONFIRMASI',
        releaseSummary: prlReleaseSummary,
      });
      showToastMessage(`Laporan ringkasan rilis berhasil didownload: ${fileName}.`);
    } catch (downloadError) {
      showToastMessage(`Gagal membuat laporan ringkasan rilis: ${downloadError.message || 'Unknown error'}.`);
    } finally {
      setReleaseReportDownloading(false);
    }
  };

  const filteredModelOptions = useMemo(() => {
    const keyword = modelFilterQuery.trim().toLowerCase();
    if (!keyword) return masterModels;
    return masterModels.filter((model) => (
      String(model.code || '').toLowerCase().includes(keyword)
      || String(model.name || '').toLowerCase().includes(keyword)
    ));
  }, [masterModels, modelFilterQuery]);

  const visibleModelCodes = useMemo(
    () => filteredModelOptions.map((model) => model.code),
    [filteredModelOptions],
  );
  const categoryOptions = useMemo(() => {
    if (masterCategories.length > 0) {
      return masterCategories.map((category) => ({ code: category.code, name: category.name }));
    }
    return prlCategoryOptions.map((category) => ({ code: category, name: '' }));
  }, [masterCategories, prlCategoryOptions]);
  const filteredCategoryOptions = useMemo(() => {
    const keyword = categoryFilterQuery.trim().toLowerCase();
    if (!keyword) return categoryOptions;
    return categoryOptions.filter((category) => (
      String(category.code || '').toLowerCase().includes(keyword)
      || String(category.name || '').toLowerCase().includes(keyword)
    ));
  }, [categoryOptions, categoryFilterQuery]);
  const visibleCategoryCodes = useMemo(
    () => filteredCategoryOptions.map((category) => category.code),
    [filteredCategoryOptions],
  );

  const toggleModelFilter = (code) => {
    const selected = prlFilters.model || [];
    if (selected.includes(code)) {
      setPrlFilters({ ...prlFilters, model: selected.filter((value) => value !== code) });
    } else {
      setPrlFilters({ ...prlFilters, model: [...selected, code] });
    }
  };

  const clearModelFilter = () => {
    setPrlFilters({ ...prlFilters, model: [] });
  };
  const toggleCategoryFilter = (code) => {
    const selected = prlFilters.category || [];
    if (selected.includes(code)) {
      setPrlFilters({ ...prlFilters, category: selected.filter((value) => value !== code) });
    } else {
      setPrlFilters({ ...prlFilters, category: [...selected, code] });
    }
  };
  const clearCategoryFilter = () => {
    setPrlFilters({ ...prlFilters, category: [] });
  };

  const allVisibleSelected = visibleModelCodes.length > 0
    && visibleModelCodes.every((code) => (prlFilters.model || []).includes(code));
  const allVisibleCategorySelected = visibleCategoryCodes.length > 0
    && visibleCategoryCodes.every((code) => (prlFilters.category || []).includes(code));

  const handleSelectAllVisible = () => {
    const current = prlFilters.model || [];
    if (allVisibleSelected) {
      setPrlFilters({
        ...prlFilters,
        model: current.filter((code) => !visibleModelCodes.includes(code)),
      });
      return;
    }
    const next = Array.from(new Set([...current, ...visibleModelCodes]));
    setPrlFilters({ ...prlFilters, model: next });
  };
  const handleSelectAllVisibleCategory = () => {
    const current = prlFilters.category || [];
    if (allVisibleCategorySelected) {
      setPrlFilters({
        ...prlFilters,
        category: current.filter((code) => !visibleCategoryCodes.includes(code)),
      });
      return;
    }
    const next = Array.from(new Set([...current, ...visibleCategoryCodes]));
    setPrlFilters({ ...prlFilters, category: next });
  };
  const autoDraftOnly = Boolean(prlFilters.autoDraft);
  const toggleAutoDraftFilter = () => {
    setPrlFilters({ ...prlFilters, autoDraft: !autoDraftOnly });
  };
  const supplierPreviewCacheKey = useMemo(() => {
    const year = String(prlFilters?.year || currentYear || new Date().getFullYear()).trim();
    const month = String(prlFilters?.month || prlActiveMonthKey || '').trim().toLowerCase();
    const supplierKey = String(prlFilters?.supplier || '').trim().toLowerCase() || 'all';
    if (!year || !month) return '';
    return `${year}:${month}:${supplierKey}`;
  }, [currentYear, prlActiveMonthKey, prlFilters?.month, prlFilters?.supplier, prlFilters?.year]);
  const [supplierPreviewPreparing, setSupplierPreviewPreparing] = useState(false);
  const [supplierPreviewInitialReport, setSupplierPreviewInitialReport] = useState(null);
  const supplierPreviewPrefetchRef = useRef({ key: '', requestId: 0 });

  const prefetchSupplierPreview = useCallback(async (targetCacheKey, { showPreparing = false } = {}) => {
    if (!apiFetch || !targetCacheKey) return null;
    if (supplierPreviewPrefetchRef.current.key === targetCacheKey && supplierPreviewInitialReport) {
      return supplierPreviewInitialReport;
    }
    const [year, month, supplierKey] = targetCacheKey.split(':');
    if (!year || !month) return null;
    const requestId = supplierPreviewPrefetchRef.current.requestId + 1;
    supplierPreviewPrefetchRef.current.requestId = requestId;
    if (showPreparing) setSupplierPreviewPreparing(true);
    try {
      const params = new URLSearchParams();
      params.set('year', year);
      params.set('month', month);
      if (supplierKey && supplierKey !== 'all' && prlFilters.supplier) {
        params.set('supplier', prlFilters.supplier);
      }
      const report = await apiFetch(`/api/prl/forecast-preview?${params.toString()}`, {
        timeoutMs: PRL_FORECAST_TIMEOUT_MS,
      });
      if (requestId !== supplierPreviewPrefetchRef.current.requestId) return null;
      const cachedReport = report ? { ...report, __previewCacheKey: targetCacheKey } : null;
      supplierPreviewPrefetchRef.current.key = targetCacheKey;
      setSupplierPreviewInitialReport(cachedReport);
      return cachedReport;
    } catch {
      if (requestId !== supplierPreviewPrefetchRef.current.requestId) return null;
      supplierPreviewPrefetchRef.current.key = targetCacheKey;
      setSupplierPreviewInitialReport(null);
      return null;
    } finally {
      if (showPreparing) setSupplierPreviewPreparing(false);
    }
  }, [apiFetch, prlFilters.supplier, supplierPreviewInitialReport]);

  const getMonthHeaderClass = (monthKey) => (
    monthKey === prlActiveMonthKey ? 'bg-slate-200 text-slate-900' : ''
  );
  const getMonthCellClass = (row, monthKey) => {
    const isFocusedMonth = monthKey === prlActiveMonthKey;
    if (!isFocusedMonth) return '';
    if (Number(row.suggestedQty || 0) > 0) return 'bg-amber-50 text-amber-900 font-semibold';
    return 'bg-slate-50 text-slate-900';
  };
  const getModelCodeLabel = (row) => {
    const modelLabel = formatModelCodes(masterModelsMap, row.modelCodes) || row.model || '-';
    return String(modelLabel).split(' - ')[0] || '-';
  };

  const handleOpenSupplierPreview = useCallback(async () => {
    if (supplierPreviewCacheKey && supplierPreviewInitialReport?.__previewCacheKey === supplierPreviewCacheKey) {
      setSupplierPreviewOpen(true);
      return;
    }
    setSupplierPreviewOpen(true);
  }, [supplierPreviewCacheKey, supplierPreviewInitialReport]);

  return (
    <>
            {/* PRL */}
            {mainTab === 'prl' && !canViewPrl && (
            <div className="bg-white rounded-xl border p-6 text-sm text-slate-500">
              Anda tidak memiliki akses untuk melihat PRL.
            </div>
            )}
            {mainTab === 'prl' && canViewPrl && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold text-slate-900">PART REQUIREMENT LIST (PRL)</div>
                    <div className="text-xs text-slate-500">Daftar kebutuhan part per model dan bulan.</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={prlImportRef}
                      type="file"
                      className="hidden"
                      accept=".xlsx,.xls"
                      onChange={handlePrlImport}
                    />
                    <div className="relative">
                      <button
                        ref={prlToolsButtonRef}
                        className="px-3 py-2 text-xs border rounded flex items-center gap-2 whitespace-nowrap"
                        onClick={() => setPrlMenuOpen((prev) => !prev)}
                      >
                        <FileUp size={14} /> PRL Tools <ChevronDown size={12} />
                      </button>
                      {prlMenuOpen && (
                        <div
                          className="absolute right-0 mt-2 w-44 bg-white rounded-lg shadow-lg border border-gray-100 overflow-hidden z-20"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {canPrlImport && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                prlImportRef.current?.click();
                                setPrlMenuOpen(false);
                              }}
                              className="w-full text-left px-4 py-2 text-xs hover:bg-slate-50 flex items-center gap-2"
                            >
                              <Upload size={14} /> Import
                            </button>
                          )}
                          <button
                            onClick={() => { setPrlMenuOpen(false); handlePrlExport(); }}
                            className="w-full text-left px-4 py-2 text-xs hover:bg-slate-50 flex items-center gap-2"
                          >
                            <Download size={14} /> Export
                          </button>
                          {canPrlImport && (
                            <button
                              onClick={() => { setPrlMenuOpen(false); handlePrlTemplateDownload(); }}
                              className="w-full text-left px-4 py-2 text-xs hover:bg-slate-50 flex items-center gap-2"
                            >
                              <FileSpreadsheet size={14} /> Template XLS
                            </button>
                          )}
                          <button
                            onClick={() => { setPrlMenuOpen(false); handlePrlPrintPdf(); }}
                            className="w-full text-left px-4 py-2 text-xs hover:bg-slate-50 flex items-center gap-2"
                          >
                            <Printer size={14} /> Cetak
                          </button>
                          <button
                            type="button"
                            onClick={openPrlHistory}
                            className="w-full text-left px-4 py-2 text-xs hover:bg-slate-50 flex items-center gap-2"
                          >
                            <History size={14} /> Riwayat PRL
                          </button>
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenSupplierPreview}
                      disabled={supplierPreviewPreparing}
                      className="px-3 py-2 text-xs border rounded flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 whitespace-nowrap"
                    >
                      {supplierPreviewPreparing ? 'Menyiapkan...' : '🖨️ PRL to Supplier'}
                    </button>
                  </div>
                </div>
                <div className="mt-4 border rounded-lg">
                  <button
                    type="button"
                    onClick={() => setPrlFlowOpen((prev) => !prev)}
                    className="w-full px-3 py-2 text-xs font-semibold text-slate-700 flex items-center justify-between"
                  >
                      Flowchart Naratif PRL &gt; Scan QR
                    <ChevronDown size={14} className={`transition-transform ${prlFlowOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {prlFlowOpen && (
                    <div className="px-4 py-3 text-xs text-slate-600 space-y-3 border-t">
                      <div className="bg-slate-50 border border-slate-200 rounded p-3 text-slate-700">
                        <div className="font-semibold">PRL = Kanban (Daftar Induk)</div>
                        <div className="mt-1">Ada di daftar = ada Kanban. Hapus dari daftar = hapus Kanban.</div>
                        <div>Setiap baris PRL adalah tiket Kanban yang menunggu dieksekusi, tanpa pemisahan rencana vs kartu.</div>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-700">Fase 1: Perencanaan & Pemicu (Push)</div>
                        <div className="mt-1">1) PRL = Kanban: Data material di PRL langsung menjadi data kartu Kanban.</div>
                        <div>2) Pending: Item shortage masuk antrean eksekusi; user/auto-trigger menekan "Buat Kanban".</div>
                        <div>3) Requests (Open): Tiket permintaan barang diproses procurement/gudang pusat.</div>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-700">Fase 2: Kedatangan & Fisik (Inbound)</div>
                        <div className="mt-1">4) DN Register: Admin input surat jalan; status berubah ke in transit/partial.</div>
                        <div>5) Receiving Notes: Validasi fisik; stok bertambah, pairing bin + kartu QR, status request closed.</div>
                      </div>
                      <div>
                        <div className="font-semibold text-slate-700">Fase 3: Konsumsi & Sirkulasi Ulang (Pull)</div>
                        <div className="mt-1">6) Pemakaian Produksi: Bin ke line side; parts diambil untuk produksi.</div>
                        <div>7) Kanban Kosong: Bin kosong menjadi sinyal order ulang.</div>
                        <div>8) Scan QR: Sistem validasi part & line; jika PRL masih ada maka auto request baru, jika PRL selesai maka catat konsumsi tanpa order ulang.</div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-5 gap-2 text-[11px]">
                  <div className="flex items-center gap-2 border rounded-md px-2 py-1.5 h-9">
                    <Search size={13} className="text-slate-400" />
                    <input
                      className="w-full outline-none text-[11px]"
                      placeholder="Cari part no, deskripsi, model..."
                      value={prlFilters.search}
                      onChange={(e) => setPrlFilters({ ...prlFilters, search: e.target.value })}
                    />
                  </div>
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setModelFilterOpen((prev) => !prev)}
                        className="w-full flex items-center justify-between gap-2 border rounded-md px-2 py-1.5 h-9 text-[11px] bg-white"
                      >
                        <div className="flex items-center gap-2 text-slate-600">
                          <Filter size={14} className="text-slate-400" />
                          <span>Model</span>
                          {(prlFilters.model?.length || 0) > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-600 border">
                              {prlFilters.model.length}
                            </span>
                          )}
                        </div>
                      <ChevronDown size={14} className={`text-slate-400 transition-transform ${modelFilterOpen ? 'rotate-180' : ''}`} />
                    </button>
                      {modelFilterOpen && (
                        <div className="absolute z-20 mt-2 w-64 rounded-lg border bg-white shadow-lg">
                          <div className="p-2 border-b">
                            <input
                              className="w-full text-xs border rounded px-2 py-1"
                              placeholder="Cari model..."
                              value={modelFilterQuery}
                              onChange={(e) => setModelFilterQuery(e.target.value)}
                            />
                          </div>
                          <div className="px-2 py-2 border-b flex items-center justify-between text-[11px] text-slate-600">
                            <label className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                className="accent-slate-700"
                                checked={allVisibleSelected}
                                onChange={handleSelectAllVisible}
                              />
                              Select All
                            </label>
                            {(prlFilters.model?.length || 0) > 0 && (
                              <button
                                type="button"
                                onClick={clearModelFilter}
                                className="px-2 py-0.5 text-[10px] border rounded border-slate-200 bg-white hover:bg-slate-50"
                              >
                                Clear
                              </button>
                            )}
                          </div>
                          <div className="max-h-48 overflow-y-auto p-2 space-y-1">
                            {filteredModelOptions.length === 0 && (
                              <div className="text-[10px] text-slate-400">Tidak ada model.</div>
                            )}
                            {filteredModelOptions.map((model) => {
                              const checked = prlFilters.model?.includes(model.code);
                              return (
                                <label key={model.code} className="flex items-center gap-2 text-[11px] text-slate-700">
                                  <input
                                    type="checkbox"
                                    className="accent-slate-700"
                                    checked={checked}
                                    onChange={() => toggleModelFilter(model.code)}
                                  />
                                  <span className="truncate" title={`${model.code} - ${model.name}`}>
                                    {model.code} <span className="text-[10px] text-slate-400">- {model.name}</span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                          <div className="p-2 border-t flex justify-end">
                            <button
                              type="button"
                              onClick={() => setModelFilterOpen(false)}
                              className="px-2 py-1 text-[11px] border rounded bg-white hover:bg-slate-50"
                            >
                              Tutup
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setCategoryFilterOpen((prev) => !prev)}
                      className="w-full flex items-center justify-between gap-2 border rounded-md px-2 py-1.5 h-9 text-[11px] bg-white"
                    >
                      <div className="flex items-center gap-2 text-slate-600">
                        <Filter size={14} className="text-slate-400" />
                        <span>Category</span>
                        {(prlFilters.category?.length || 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-slate-100 text-[10px] text-slate-600 border">
                            {prlFilters.category.length}
                          </span>
                        )}
                      </div>
                      <ChevronDown size={14} className={`text-slate-400 transition-transform ${categoryFilterOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {categoryFilterOpen && (
                      <div className="absolute z-20 mt-2 w-64 rounded-lg border bg-white shadow-lg">
                        <div className="p-2 border-b">
                          <input
                            className="w-full text-xs border rounded px-2 py-1"
                            placeholder="Cari kategori..."
                            value={categoryFilterQuery}
                            onChange={(e) => setCategoryFilterQuery(e.target.value)}
                          />
                        </div>
                        <div className="px-2 py-2 border-b flex items-center justify-between text-[11px] text-slate-600">
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              className="accent-slate-700"
                              checked={allVisibleCategorySelected}
                              onChange={handleSelectAllVisibleCategory}
                            />
                            Select All
                          </label>
                          {(prlFilters.category?.length || 0) > 0 && (
                            <button
                              type="button"
                              onClick={clearCategoryFilter}
                              className="px-2 py-0.5 text-[10px] border rounded border-slate-200 bg-white hover:bg-slate-50"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                        <div className="max-h-48 overflow-y-auto p-2 space-y-1">
                          {filteredCategoryOptions.length === 0 && (
                            <div className="text-[10px] text-slate-400">Tidak ada kategori.</div>
                          )}
                          {filteredCategoryOptions.map((category) => {
                            const checked = prlFilters.category?.includes(category.code);
                            return (
                              <label key={category.code} className="flex items-center gap-2 text-[11px] text-slate-700">
                                <input
                                  type="checkbox"
                                  className="accent-slate-700"
                                  checked={checked}
                                  onChange={() => toggleCategoryFilter(category.code)}
                                />
                                <span className="truncate" title={`${category.code} ${category.name ? `- ${category.name}` : ''}`}>
                                  {category.code}
                                  {category.name && (
                                    <span className="text-[10px] text-slate-400"> - {category.name}</span>
                                  )}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                        <div className="p-2 border-t flex justify-end">
                          <button
                            type="button"
                            onClick={() => setCategoryFilterOpen(false)}
                            className="px-2 py-1 text-[11px] border rounded bg-white hover:bg-slate-50"
                          >
                            Tutup
                          </button>
                        </div>
                      </div>
                      )}
                    </div>
                  <div className="flex items-center gap-2 border rounded-md px-2 py-1.5 h-9">
                    <Users size={13} className="text-slate-400" />
                    <select
                      className="w-full outline-none bg-transparent text-[11px]"
                      value={prlFilters.supplier}
                      onChange={(e) => setPrlFilters({ ...prlFilters, supplier: e.target.value })}
                    >
                      <option value="">All Suppliers</option>
                      {masterVendors.map((vendor) => (
                        <option key={vendor.id} value={vendor.id}>{vendor.id} - {vendor.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2 border rounded-md px-2 py-1.5 h-9">
                    <Calendar size={13} className="text-slate-400" />
                    <input
                      type="month"
                      className="w-full outline-none bg-transparent text-[11px]"
                      value={prlFilters.month ? `${prlFilters.year}-${String(monthKeyByIndex.indexOf(prlFilters.month) + 1).padStart(2, '0')}` : ''}
                      onChange={(e) => handlePrlPeriodChange(e.target.value)}
                    />
                    {canPrlProcess && (
                      <button
                        type="button"
                        onClick={handlePrlRelease}
                        disabled={!prlFilters.month || prlReleaseLoading}
                        className="h-7 px-2 rounded text-[11px] font-semibold bg-emerald-600 text-white shadow hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed flex items-center gap-1 whitespace-nowrap"
                        title="Rilis Kanban Bulan Berjalan"
                      >
                        <Rocket size={12} />
                        {prlReleaseLoading ? 'Merilis...' : prlFilters.month ? `Rilis ${prlMonthLabel(prlFilters.month)} ${prlFilters.year}` : 'Rilis'}
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={toggleAutoDraftFilter}
                    className={`px-3 py-1.5 rounded-full border transition ${
                      autoDraftOnly
                        ? 'border-amber-300 bg-amber-50 text-amber-800 font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Auto Draft Kanban
                  </button>
                  <div className="text-slate-500">
                    Bulan fokus: <span className="font-semibold text-slate-700">{prlActiveMonthLabel}</span>
                  </div>
                  {autoDraftOnly && (
                    <div className="px-2 py-1 rounded-full border border-amber-200 bg-amber-50 text-amber-700">
                      Filter aktif: hanya draft shortage Kanban
                    </div>
                  )}
                </div>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
                    <div className="text-[10px] font-semibold tracking-wide text-slate-500">ROWS VISIBLE</div>
                    <div className="mt-1 text-xl font-semibold text-slate-900">{formatNumber0(prlPaginationMeta.total || 0)}</div>
                    <div className="text-[11px] text-slate-500">Setelah semua filter aktif</div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-3">
                    <div className="text-[10px] font-semibold tracking-wide text-amber-700">AUTO DRAFT</div>
                    <div className="mt-1 text-xl font-semibold text-amber-900">{formatNumber0(prlAutoDraftSummary.rows || 0)}</div>
                    <div className="text-[11px] text-amber-700">Item shortage dari Kanban</div>
                  </div>
                  <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-3">
                    <div className="text-[10px] font-semibold tracking-wide text-sky-700">SUGGESTED QTY</div>
                    <div className="mt-1 text-xl font-semibold text-sky-900">{formatNumber0(prlAutoDraftSummary.suggestedQty || 0)}</div>
                    <div className="text-[11px] text-sky-700">{prlActiveMonthLabel} qty {formatNumber0(prlAutoDraftSummary.focusMonthQty || 0)}</div>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-3">
                    <div className="flex items-center gap-1 text-[10px] font-semibold tracking-wide text-rose-700">
                      <AlertTriangle size={12} />
                      URGENT DUE
                    </div>
                    <div className="mt-1 text-xl font-semibold text-rose-900">{formatNumber0(prlAutoDraftSummary.urgent || 0)}</div>
                    <div className="text-[11px] text-rose-700">Due date hari ini atau lewat</div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-4">
              <div className="bg-white rounded-xl border p-4 overflow-x-auto">
                {prlLoading && (
                  <div className="text-xs text-slate-500 mb-3">Memuat data PRL...</div>
                )}
                <table className="min-w-full text-xs whitespace-nowrap">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      {prlColumns.map((col) => {
                        const monthEntry = prlMonthKeys.find((entry) => entry.label === col);
                        return (
                          <th
                            key={col}
                            className={`text-left p-2 whitespace-nowrap ${monthEntry ? getMonthHeaderClass(monthEntry.key) : ''}`}
                          >
                            {col}
                          </th>
                        );
                      })}
                      {prlForecastSlots.map((slot) => (
                        <th key={slot.offset} className="bg-sky-50 p-2 text-right text-sky-900">
                          N+{slot.offset}<br />{slot.label}-{String(slot.year).slice(-2)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {prlPaginationMeta.rows.map((row, idx) => (
                      <tr key={`${row.partNo}-${idx}`} className="border-t">
                        <td className="p-2 whitespace-nowrap">{prlPaginationMeta.startIndex + idx}</td>
                        <td className="p-2 whitespace-nowrap">{row.uniq}</td>
                        <td className="p-2 whitespace-nowrap">{row.partNo}</td>
                        <td className="p-2 whitespace-nowrap">
                          <div>{row.description}</div>
                        </td>
                          <td className="p-2 whitespace-nowrap">
                            {getModelCodeLabel(row)}
                          </td>
                        <td className="p-2 whitespace-nowrap">{formatNumber0(row.qtyPerKanban)}</td>
                        <td className="p-2 whitespace-nowrap">{row.uom}</td>
                        <td className="p-2 whitespace-nowrap">{row.typePackName || packingNameByCode.get(getPrlTypePack(row)) || getPrlTypePack(row) || '-'}</td>
                        <td className="p-2 whitespace-nowrap">{formatNumber0(getPrlVolPerDay(row))}</td>
                        {prlMonthKeys.map((month) => (
                          <td
                            key={`${row.uniq}-${month.key}`}
                            className={`p-2 whitespace-nowrap ${getMonthCellClass(row, month.key)}`}
                          >
                            {formatNumber0(row.months?.[month.key])}
                          </td>
                        ))}
                        {prlForecastSlots.map((slot) => (
                          <td key={slot.offset} className="bg-sky-50/50 p-2 text-right">
                            {formatNumber0(getPrlPeriodQty(row, slot) ?? 0)}
                          </td>
                        ))}
                      </tr>
                    ))}
                    {prlPaginationMeta.total === 0 && (
                      <tr>
                        <td colSpan={prlColumns.length + prlForecastSlots.length} className="p-4 text-center text-slate-400">
                          Belum ada data PRL. Silakan import file CSV.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
                <div className="mt-3">
                  {renderPaginationControls('prl', prlPaginationMeta)}
                </div>
              </div>
            </div>
            <dialog
              ref={historyDialogRef}
              aria-label="Riwayat PRL"
              onClose={() => prlToolsButtonRef.current?.focus()}
              className="m-auto max-h-[90vh] w-[96vw] max-w-6xl overflow-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl backdrop:bg-slate-950/60 print:hidden"
            >
              <form method="dialog" className="mb-2 flex justify-end">
                <button type="submit" className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  Tutup
                </button>
              </form>
              <ImportHistoryTable
                title="Riwayat PRL"
                subtitle="Upload, hasil rilis, dan kegagalan Forecast Supplier."
                rows={prlImportHistoryRows}
                loading={prlImportHistoryLoading}
                error={prlImportHistoryError}
                onRefresh={refreshPrlImportHistory}
                noDataMessage="Belum ada riwayat PRL."
                columns={[
                  { key: 'created_at', label: 'Waktu' },
                  { key: 'operation', label: 'Proses', render: (row) => prlActivityLabels[row.operation] || prlActivityLabels.import },
                  {
                    key: 'context',
                    label: 'Periode / File / Supplier',
                    render: (row) => [
                      [prlMonthLabel(row.period_month), row.period_year].filter(Boolean).join(' '),
                      row.file_name,
                      row.operation === 'forecast' ? row.supplier_scope || 'Semua supplier' : null,
                    ].filter(Boolean).join(' · '),
                  },
                  {
                    key: 'status',
                    label: 'Status',
                    render: (row) => row.operation === 'release' && Number(row.result_summary?.failed || 0) > 0
                      ? Number(row.result_summary?.updated || 0) > 0 ? 'partial' : 'failed'
                      : row.status,
                  },
                  { key: 'created_by_name', label: 'Pengguna' },
                  {
                    key: 'result',
                    label: 'Hasil / Error',
                    render: (row) => (
                      <div className="space-y-1">
                        {(!row.operation || row.operation === 'import') && (
                          <div>{row.total_rows} baris · {row.inserted_rows} baru · {row.updated_rows} diperbarui · {row.duplicate_rows} duplikat · {row.skipped_rows} dilewati</div>
                        )}
                        {row.operation === 'release' && row.status === 'success' && (
                          <div>{row.result_summary?.newlyReleased ?? 0} baru dirilis · {row.result_summary?.replaced ?? 0} rilis diganti · {row.result_summary?.failed ?? 0} gagal · {row.result_summary?.kanbanCalculated ?? 0} Kanban dihitung ulang</div>
                        )}
                        {row.operation === 'release' && row.result_summary?.kanbanError && (
                          <div className="break-words text-amber-700">{row.result_summary.kanbanError}</div>
                        )}
                        {row.operation === 'release' && Array.isArray(row.result_summary?.failedRows) && row.result_summary.failedRows.length > 0 && (
                          <details>
                            <summary className="cursor-pointer font-semibold">Detail gagal ({row.result_summary.failedRows.length})</summary>
                            <ul className="max-h-40 overflow-auto pl-4">
                              {row.result_summary.failedRows.map((detail, index) => (
                                <li key={`${detail.itemCode || detail.uniq || 'item'}-${index}`}>
                                  {detail.itemCode || detail.uniq || 'Item'} · {detail.reason}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {row.error_message && <div className="break-words text-rose-700">{row.error_message}</div>}
                        {Array.isArray(row.error_details) && row.error_details.length > 0 && (
                          <details>
                            <summary className="cursor-pointer font-semibold">Detail upload ({row.error_details.length})</summary>
                            <ul className="max-h-40 overflow-auto pl-4">
                              {row.error_details.map((detail, index) => (
                                <li key={index}>Baris {detail.rowNumber} {detail.uniq && `(${detail.uniq})`} · {detail.reason}</li>
                              ))}
                            </ul>
                          </details>
                        )}
                        {row.status === 'failed' && ['release', 'forecast'].includes(row.operation) && (
                          <button type="button" className="font-semibold text-blue-700 hover:underline" onClick={() => downloadHistoryError(row)}>
                            Download laporan error
                          </button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            </dialog>
            </div>
            )}
            {prlReleaseSummary?.open && (
              <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 p-4">
                <section role="dialog" aria-modal="true" aria-labelledby="prl-release-summary-title" className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                  <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3">
                    <div>
                      <h2 id="prl-release-summary-title" className="text-sm font-semibold text-slate-900">Ringkasan Rilis PRL</h2>
                      <p className={`mt-1 text-xs ${prlReleaseSummary.processing ? 'text-blue-700' : !prlReleaseSummary.confirmed ? 'text-rose-700' : prlReleaseSummary.failed > 0 || prlReleaseSummary.kanbanError || prlReleaseSummary.kanbanWarnings?.length ? 'text-amber-700' : 'text-emerald-700'}`}>{prlReleaseSummary.period} · {prlReleaseSummary.message}</p>
                    </div>
                    <button type="button" onClick={() => setPrlReleaseSummary(null)} className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50" aria-label="Tutup ringkasan rilis"><span aria-hidden="true">×</span></button>
                  </div>
                  <div className="grid grid-cols-3 gap-3 px-4 py-4 text-xs">
                    <div className="rounded-xl bg-slate-50 px-3 py-2"><div className="text-[10px] uppercase tracking-wide text-slate-500">Item diproses</div><div className="mt-1 font-semibold text-slate-800">{prlReleaseSummary.confirmed ? prlReleaseSummary.total : '-'}</div></div>
                    <div className="rounded-xl bg-emerald-50 px-3 py-2"><div className="text-[10px] uppercase tracking-wide text-emerald-600">Berhasil dirilis</div><div className="mt-1 font-semibold text-emerald-700">{prlReleaseSummary.confirmed ? prlReleaseSummary.released + prlReleaseSummary.replaced : '-'}</div></div>
                    <div className={prlReleaseSummary.processing ? 'rounded-xl bg-blue-50 px-3 py-2' : 'rounded-xl bg-amber-50 px-3 py-2'}><div className={`text-[10px] uppercase tracking-wide ${prlReleaseSummary.processing ? 'text-blue-600' : 'text-amber-600'}`}>{prlReleaseSummary.confirmed ? 'Gagal' : 'Status proses'}</div><div className={`mt-1 font-semibold ${prlReleaseSummary.processing ? 'text-blue-700' : 'text-amber-700'}`}>{prlReleaseSummary.confirmed ? prlReleaseSummary.failed : prlReleaseSummary.processing ? 'Menunggu konfirmasi' : 'Tidak berhasil'}</div></div>
                  </div>
                  {prlReleaseSummary.confirmed && prlReleaseSummary.releasedAt && (
                    <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">
                      Rilis baru: <strong className="text-slate-700">{prlReleaseSummary.released}</strong>
                      {' · '}Rilis ulang (replacement): <strong className="text-slate-700">{prlReleaseSummary.replaced}</strong>
                      {' · '}Tanggal rilis terbaru: <strong className="text-slate-700">{new Date(prlReleaseSummary.releasedAt).toLocaleString('id-ID')}</strong>
                      {prlReleaseSummary.zeroQtyReleased > 0 && ` · ${prlReleaseSummary.zeroQtyReleased} item qty 0 tetap dirilis`}
                    </p>
                  )}
                  {prlReleaseSummary.kanbanError && (
                    <p className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                      PRL berhasil disimpan, tetapi kalkulasi Kanban gagal: {prlReleaseSummary.kanbanError}
                    </p>
                  )}
                  {prlReleaseSummary.kanbanWarnings?.length > 0 && (
                    <div className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                      <div className="font-semibold">Siklus BOM dilewati saat kalkulasi Kanban</div>
                      <ul className="mt-1 list-inside list-disc">
                        {prlReleaseSummary.kanbanWarnings.map((warning) => <li key={warning}>{warning}</li>)}
                      </ul>
                      <p className="mt-1">Rilis PRL tetap disimpan. Perbaiki siklus BOM agar kalkulasi Kanban berikutnya lengkap.</p>
                    </div>
                  )}
                  {prlReleaseSummary.processing ? (
                    <div className="min-h-0 flex-1 border-t border-blue-100 bg-blue-50/50 px-4 py-4 text-xs text-blue-800">
                      <div className="font-semibold">Server belum mengonfirmasi hasil akhir.</div>
                      <p className="mt-1">Jangan menekan Rilis lagi. Buka Histori PRL untuk melihat hasil setelah proses backend selesai.</p>
                    </div>
                  ) : <div className="min-h-0 flex-1 overflow-auto border-t border-slate-100 px-4 py-3">
                    <h3 className="mb-2 text-xs font-semibold text-slate-700">Detail item yang gagal dirilis</h3>
                    <div className="max-h-[42vh] overflow-auto rounded-xl border border-slate-200">
                      <table className="min-w-full text-xs">
                        <thead className="bg-slate-100 text-slate-600"><tr><th className="p-2 text-left">UNIQ / Item</th><th className="p-2 text-left">Alasan gagal</th></tr></thead>
                        <tbody>
                          {prlReleaseSummary.failedRows.length > 0 ? prlReleaseSummary.failedRows.map((row, index) => (
                            <tr key={`${row.itemCode || 'item'}-${index}`} className="border-t">
                              <td className="p-2 font-semibold">{row.itemCode || row.uniq || '-'}</td>
                              <td className="p-2 text-rose-700">{row.reason || '-'}</td>
                            </tr>
                          )) : (
                            <tr><td colSpan={2} className="p-4 text-center text-slate-500">Tidak ada item yang gagal dirilis.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>}
                  <div className="flex justify-end border-t border-slate-200 px-4 py-3">
                    <button
                      type="button"
                      onClick={downloadReleaseReport}
                      disabled={releaseReportDownloading}
                      className="mr-auto inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {releaseReportDownloading ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
                      {releaseReportDownloading ? 'Menyiapkan...' : 'Download Ringkasan'}
                    </button>
                    <button type="button" onClick={() => setPrlReleaseSummary(null)} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800">Tutup</button>
                  </div>
                </section>
              </div>
            )}
            {prlImportSummary?.open && (
              <ImportSummaryModal
                open={Boolean(prlImportSummary?.open)}
                title="Hasil Import PRL"
                subtitle="Ringkasan eksekusi import dan baris bermasalah."
                summary={prlImportSummary}
                detailRows={Array.isArray(prlImportSummary.detailRows) ? prlImportSummary.detailRows : []}
                detailColumns={[
                  { key: 'rowNumber', label: 'Row', className: 'text-right' },
                  { key: 'uniq', label: 'UNIQ' },
                  { key: 'type', label: 'Type', render: (row) => String(row.type || '-').toUpperCase() },
                  { key: 'reason', label: 'Reason' },
                ]}
                onClose={() => setPrlImportSummary(null)}
              />
            )}
            {supplierPreviewOpen && (
              <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/60 p-4 print:hidden">
                <div className="flex h-[92vh] w-[96vw] max-w-[1600px] flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">PRL to Supplier</div>
                      <div className="text-xs text-slate-500">Preview forecast supplier dari hasil BOM explosion.</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSupplierPreviewOpen(false)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Tutup
                    </button>
                  </div>
                  <div className="flex-1 overflow-auto bg-slate-50 p-4">
                    <TabPrlToSupplier
                      apiFetch={apiFetch}
                      canEmailPrl={canPrlProcess}
                      canViewPrl={canViewPrl}
                      currentYear={currentYear}
                      initialReport={supplierPreviewInitialReport}
                      masterModels={masterModels}
                      masterVendors={masterVendors}
                      prlFilters={prlFilters}
                      showToastMessage={showToastMessage}
                      onForecastFailure={refreshPrlImportHistory}
                    />
                  </div>
                </div>
              </div>
            )}
    </>
  );
};

export default TabPrl;



