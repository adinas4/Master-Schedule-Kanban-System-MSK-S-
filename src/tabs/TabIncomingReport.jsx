import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Filter, Loader2, Printer, RefreshCw, Search } from 'lucide-react';

const pad2 = (value) => String(value).padStart(2, '0');

const currentMonthRange = () => {
  const now = new Date();
  const start = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-01`;
  const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const end = `${endDate.getFullYear()}-${pad2(endDate.getMonth() + 1)}-${pad2(endDate.getDate())}`;
  return { start, end };
};

const formatDate = (value) => {
  if (!value) return '-';
  const text = String(value).slice(0, 10);
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
};

const formatQty = (value) => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 3 });

const TabIncomingReport = ({ apiFetch }) => {
  const initialRange = useMemo(currentMonthRange, []);
  const [start, setStart] = useState(initialRange.start);
  const [end, setEnd] = useState(initialRange.end);
  const [supplier, setSupplier] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState([]);
  const [summary, setSummary] = useState({ rowCount: 0, suratJalanCount: 0, poCount: 0, totalIncomingQty: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    if (typeof apiFetch !== 'function') return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (start) params.set('start', start);
      if (end) params.set('end', end);
      if (supplier.trim()) params.set('supplier', supplier.trim());
      if (query.trim()) params.set('q', query.trim());
      const payload = await apiFetch(`/api/reports/incoming-list?${params.toString()}`);
      setRows(Array.isArray(payload?.rows) ? payload.rows : []);
      setSummary(payload?.summary || {});
    } catch (reportError) {
      setRows([]);
      setSummary({ rowCount: 0, suratJalanCount: 0, poCount: 0, totalIncomingQty: 0 });
      setError(reportError?.message || 'Gagal memuat laporan incoming.');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, end, query, start, supplier]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const exportExcel = async () => {
    const xlsxModule = await import('xlsx');
    const XLSX = xlsxModule.default || xlsxModule;
    const exportRows = rows.map((row, index) => ({
      '#': index + 1,
      'SURAT JALAN': row.suratJalan || '-',
      'DATE DN': formatDate(row.dateDn),
      'DATE IN': formatDate(row.dateIn),
      'PO KE': row.poNumber || '-',
      'SUPPLIER': row.supplier || '-',
      'UNIQ': row.uniq || '-',
      'INCOMING QTY': Number(row.incomingQty || 0),
    }));
    const worksheet = XLSX.utils.json_to_sheet(exportRows);
    worksheet['!cols'] = [
      { wch: 6 }, { wch: 24 }, { wch: 13 }, { wch: 13 },
      { wch: 22 }, { wch: 32 }, { wch: 14 }, { wch: 16 },
    ];
    worksheet['!autofilter'] = { ref: `A1:H${Math.max(1, exportRows.length + 1)}` };
    worksheet['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Incoming');
    XLSX.writeFile(workbook, `Laporan_Incoming_${start || 'awal'}_${end || 'akhir'}.xlsx`);
  };

  const handlePrint = () => {
    document.body.classList.add('report-print-active');
    const cleanup = () => {
      document.body.classList.remove('report-print-active');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  return (
    <div className="space-y-4 report-print-scope">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <FileText size={19} /> Laporan Incoming
            </div>
            <div className="mt-1 text-xs text-slate-500">Rekap surat jalan dan kuantitas material yang benar-benar sudah diterima.</div>
          </div>
          <div className="flex flex-wrap gap-2 print:hidden">
            <button type="button" onClick={loadReport} disabled={loading} className="inline-flex items-center gap-2 rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-600 disabled:opacity-60">
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
            </button>
            <button type="button" onClick={exportExcel} disabled={loading || rows.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              <Download size={14} /> Excel
            </button>
            <button type="button" onClick={handlePrint} disabled={loading || rows.length === 0} className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              <Printer size={14} /> PDF / Print
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5 print:hidden">
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">DATE IN MULAI</span>
            <input type="date" value={start} onChange={(event) => setStart(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">DATE IN SAMPAI</span>
            <input type="date" value={end} onChange={(event) => setEnd(event.target.value)} className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-semibold text-slate-500">SUPPLIER</span>
            <input value={supplier} onChange={(event) => setSupplier(event.target.value)} placeholder="Kode supplier" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
          <label className="block xl:col-span-2">
            <span className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-500"><Search size={12} /> PENCARIAN</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Surat jalan, PO, kode supplier, atau UNIQ" className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm" />
          </label>
        </div>
        <div className="mt-3 flex justify-end print:hidden">
          <button type="button" onClick={loadReport} className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700">
            <Filter size={14} /> Terapkan Filter
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Baris', summary.rowCount],
          ['Surat Jalan', summary.suratJalanCount],
          ['PO', summary.poCount],
          ['Total Incoming Qty', formatQty(summary.totalIncomingQty)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs font-semibold uppercase text-slate-400">{label}</div>
            <div className="mt-1 text-xl font-bold text-slate-900">{value ?? 0}</div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-xs">
            <thead className="bg-slate-900 text-white">
              <tr>
                {['#', 'SURAT JALAN', 'DATE DN', 'DATE IN', 'PO KE', 'SUPPLIER', 'UNIQ', 'INCOMING QTY'].map((header) => (
                  <th key={header} className={`whitespace-nowrap px-3 py-3 font-semibold ${header === 'INCOMING QTY' ? 'text-right' : 'text-left'}`}>{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr><td colSpan={8} className="p-8 text-center text-slate-500"><Loader2 size={16} className="mr-2 inline animate-spin" /> Memuat laporan...</td></tr>
              )}
              {!loading && error && (
                <tr><td colSpan={8} className="p-8 text-center text-rose-600">{error}</td></tr>
              )}
              {!loading && !error && rows.length === 0 && (
                <tr><td colSpan={8} className="p-8 text-center text-slate-400">Tidak ada data incoming pada periode ini.</td></tr>
              )}
              {!loading && !error && rows.map((row, index) => (
                <tr key={`${row.suratJalan}-${row.poNumber}-${row.uniq}-${row.dateIn}-${index}`} className="border-t border-slate-200 hover:bg-slate-50">
                  <td className="px-3 py-2 text-slate-500">{index + 1}</td>
                  <td className="px-3 py-2 font-semibold text-slate-800">{row.suratJalan || '-'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(row.dateDn)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatDate(row.dateIn)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{row.poNumber || '-'}</td>
                  <td className="px-3 py-2">{row.supplier || '-'}</td>
                  <td className="px-3 py-2 font-semibold">{row.uniq || '-'}</td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatQty(row.incomingQty)}</td>
                </tr>
              ))}
            </tbody>
            {!loading && rows.length > 0 && (
              <tfoot className="border-t-2 border-slate-300 bg-slate-100 font-bold">
                <tr>
                  <td colSpan={7} className="px-3 py-3 text-right">TOTAL</td>
                  <td className="px-3 py-3 text-right tabular-nums">{formatQty(summary.totalIncomingQty)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};

export default TabIncomingReport;
