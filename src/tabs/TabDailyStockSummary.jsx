import { useEffect, useId, useMemo, useState } from 'react';
import SearchableSelectDropdown from '../components/SearchableSelectDropdown';

const categories = ['CHILD PART', 'FG'];
const statuses = {
  critical: { label: 'CRITICAL STOCK', priority: 'SEGERA', color: 'bg-rose-100 text-rose-900' },
  over: { label: 'OVER STOCK', priority: 'EVALUASI', color: 'bg-amber-100 text-amber-900' },
  safe: { label: 'STOCK AMAN', priority: '', color: 'bg-emerald-100 text-emerald-900' },
  missing: { label: 'DEMAND BELUM ADA', priority: '', color: 'bg-slate-100 text-slate-700' },
};
const criticalDays = 1;
const overDays = 2;
const headers = [
  'Kategori', 'Line Produksi', 'Lokasi / Plant', 'UNIQ', 'Parent / Keterangan',
  'Stok Akhir', 'Kebutuhan / Hari', 'Coverage Hari', 'Status', 'Prioritas',
];
const compare = (left, right) => left.localeCompare(right, 'id', { numeric: true });
const optionsOf = (rows, field) => [...new Set(rows.map((row) => row[field]))].sort(compare);
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', year: 'numeric',
});
const month = new Intl.DateTimeFormat('id-ID', { timeZone: 'UTC', month: 'short', year: 'numeric' });
const formatNumber = (value) => value == null ? '–' : value < 0 ? `(${number.format(-value)})` : number.format(value);

function Filter({ label, value, onChange, options }) {
  const id = useId();
  return (
    <div className="grid gap-1 text-xs font-semibold text-slate-700">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="rounded border border-slate-300 bg-white px-2 py-2" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Semua</option>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}

export default function TabDailyStockSummary({ apiFetch }) {
  const [period, setPeriod] = useState(() => new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit',
  }).format(new Date()));
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState(null);
  const [category, setCategory] = useState('');
  const [plant, setPlant] = useState('');
  const [line, setLine] = useState('');
  const [status, setStatus] = useState('');
  const [savingPdf, setSavingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    if (!period) return;
    const controller = new AbortController();
    apiFetch(`/api/reports/daily-stock-summary?period=${encodeURIComponent(period)}`, {
      signal: controller.signal, suppressErrorToast: true,
    })
      .then((data) => {
        if (!controller.signal.aborted) setResult({ data, revision });
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFailure({ period, revision, message: error.message });
      });
    return () => controller.abort();
  }, [apiFetch, period, revision]);

  const data = result?.data.period === period && result.revision === revision ? result.data : null;
  const error = failure?.period === period && failure.revision === revision ? failure.message : '';
  const rows = useMemo(() => (data?.rows || []).map((row) => {
    const coverage = row.dailyNeed > 0 ? row.stockQty / row.dailyNeed : null;
    let stockStatus = 'missing';
    if (coverage !== null) {
      stockStatus = coverage < criticalDays ? 'critical' : coverage > overDays ? 'over' : 'safe';
    }
    return { ...row, coverage, stockStatus };
  }), [data]);
  const categoryRows = rows.filter((row) => !category || row.category === category);
  const plantRows = categoryRows.filter((row) => !plant || row.plantLocation === plant);
  const scopedRows = plantRows.filter((row) => !line || row.line === line);
  const counts = scopedRows.reduce((totals, row) => {
    totals[row.stockStatus] += 1;
    return totals;
  }, { critical: 0, over: 0, safe: 0, missing: 0 });
  const filteredRows = scopedRows.filter((row) => !status || row.stockStatus === status);
  const sections = categories.filter((key) => !category || key === category).map((key) => {
    const plants = new Map();
    filteredRows.filter((row) => row.category === key).sort((left, right) => (
      compare(left.plantLocation, right.plantLocation) || compare(left.line, right.line) || compare(left.uniq, right.uniq)
    )).forEach((row) => {
      if (!plants.has(row.plantLocation)) plants.set(row.plantLocation, new Map());
      const lines = plants.get(row.plantLocation);
      if (!lines.has(row.line)) lines.set(row.line, []);
      lines.get(row.line).push(row);
    });
    return { key, plants };
  });
  const filterLabel = [category, plant, line, statuses[status]?.label].filter(Boolean).join(' / ');
  const loading = Boolean(period && !data && !error);

  const savePdf = async () => {
    if (!data || !filteredRows.length || savingPdf) return;
    setSavingPdf(true);
    setPdfError('');
    try {
      const [{ jsPDF }, tableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
      const autoTable = typeof tableModule.default === 'function' ? tableModule.default : tableModule.default?.default || tableModule.autoTable;
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const width = doc.internal.pageSize.getWidth();
      const margin = 24;
      const fileDate = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
      }).format(new Date());
      const title = 'DAILY STOCK SUMMARY | CHILD PART & FG';
      doc.setProperties({ title });
      doc.setFillColor('#334155');
      doc.rect(margin, 24, width - 2 * margin, 23, 'F');
      doc.setTextColor('#ffffff');
      doc.setFontSize(12);
      doc.text(title, width / 2, 39, { align: 'center' });
      doc.setTextColor('#0f172a');
      doc.setFontSize(9);
      doc.text(`Batas Critical ${criticalDays} hari  |  Batas Over ${overDays} hari  |  Periode PRL ${data.period} (${data.workingDays} hari kerja)  |  Tanggal Update ${date.format(new Date(data.updatedAt))}`, margin, 63);
      doc.text(Object.entries(statuses).map(([key, value]) =>
        `${key === 'missing' ? 'BELUM ADA DATA' : value.label} ${number.format(counts[key])}`
      ).join('  |  '), margin, 79);
      const notes = doc.splitTextToSize([
        filterLabel && `Filter ${filterLabel}`,
        'Stok akhir adalah saldo terkini per item. Plant/lokasi mengikuti master item.',
        data.skippedBomEdgeCount > 0 && `${data.skippedBomEdgeCount} relasi BOM berulang dilewati saat menghitung kebutuhan.`,
      ].filter(Boolean).join('\n'), width - 2 * margin);
      doc.text(notes, margin, 95);
      const statusFills = { critical: '#ffe4e6', over: '#fef3c7', safe: '#d1fae5', missing: '#f1f5f9' };
      const body = sections.flatMap(({ key, plants }) => [...plants].flatMap(([plantName, lines]) =>
        [...lines].flatMap(([lineName, lineRows]) => [
          [{ content: `${key} / ${plantName} / ${lineName}`, colSpan: headers.length, styles: { fontStyle: 'bold', fillColor: '#e2e8f0' } }],
          ...lineRows.map((row) => [
            row.category, row.line, row.plantLocation, row.uniq, row.description || '-',
            formatNumber(row.stockQty), formatNumber(row.dailyNeed), formatNumber(row.coverage),
            { content: statuses[row.stockStatus].label, styles: { fillColor: statusFills[row.stockStatus], fontStyle: 'bold' } },
            statuses[row.stockStatus].priority || '-',
          ]),
        ])
      ));
      autoTable(doc, {
        startY: 100 + notes.length * 11,
        margin,
        theme: 'grid',
        head: [headers],
        body,
        rowPageBreak: 'avoid',
        styles: { fontSize: 8, cellPadding: 3 },
        headStyles: { fillColor: '#475569' },
        columnStyles: { 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } },
      });
      doc.save(`Daily_Stock_Summary_${fileDate}.pdf`);
    } catch (error) {
      setPdfError(error.message || 'Gagal menyimpan PDF.');
    } finally {
      setSavingPdf(false);
    }
  };

  return (
    <section className="report-print-scope rounded-xl border border-slate-200 bg-white p-4 print:!break-inside-auto print:!pb-2">
      <h3 className="bg-slate-700 px-3 py-2 text-center text-sm font-bold text-white print:[print-color-adjust:exact]">
        DAILY STOCK SUMMARY | CHILD PART &amp; FG
      </h3>
      <div className="my-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-6 print:hidden">
        <label className="grid gap-1 text-xs font-semibold text-slate-700">
          Periode PRL
          <input type="month" min="1900-01" className="rounded border border-slate-300 px-2 py-2" value={period}
            onChange={(event) => {
              if (!event.target.value) return;
              setPeriod(event.target.value);
              setPlant('');
              setLine('');
            }} />
        </label>
        <Filter label="Kategori" value={category} onChange={(value) => { setCategory(value); setPlant(''); setLine(''); }}
          options={categories.map((key) => [key, key])} />
        <div className="grid min-w-0 gap-1 text-xs font-semibold text-slate-700">
          <span>Plant / Lokasi</span>
          <SearchableSelectDropdown
            ariaLabel="Plant / Lokasi"
            value={plant}
            placeholder="Semua"
            searchPlaceholder="Ketik nama area..."
            options={optionsOf(categoryRows, 'plantLocation').map((value) => ({ value, label: value }))}
            onChange={(value) => { setPlant(value); setLine(''); }}
            controlClassName="!rounded !border-slate-300 !px-2 !text-xs !shadow-none"
            selectTextOnFocus
          />
        </div>
        <Filter label="Line Produksi" value={line} onChange={setLine} options={optionsOf(plantRows, 'line').map((key) => [key, key])} />
        <Filter label="Status" value={status} onChange={setStatus}
          options={Object.entries(statuses).map(([key, value]) => [key, value.label])} />
        <div className="flex items-end gap-2">
          <button type="button" className="rounded border px-3 py-2 text-xs" disabled={loading}
            onClick={() => setRevision((value) => value + 1)}>Refresh</button>
          <button type="button" className="rounded bg-slate-800 px-3 py-2 text-xs text-white disabled:opacity-50"
            disabled={!filteredRows.length || savingPdf} onClick={savePdf}>{savingPdf ? 'Menyimpan…' : 'PDF'}</button>
        </div>
      </div>
      {loading && <p role="status" className="py-5 text-sm text-slate-500">Memuat ringkasan stok…</p>}
      {error && <p role="alert" className="py-5 text-sm text-rose-700">{error}</p>}
      {pdfError && <p role="alert" className="py-2 text-sm text-rose-700">{pdfError}</p>}
      {data && <>
        <div className="my-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700">
          <span>Batas Critical <strong>{criticalDays} hari</strong></span>
          <span>Batas Over <strong>{overDays} hari</strong></span>
          <span>Periode PRL <strong>{month.format(new Date(`${data.period}-01T00:00:00Z`))}</strong> ({data.workingDays} hari kerja)</span>
          <span>Tanggal Update <strong>{date.format(new Date(data.updatedAt))}</strong></span>
        </div>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-4 print:grid-cols-4 print:[print-color-adjust:exact]">
          {Object.entries(statuses).map(([key, value]) => (
            <button type="button" key={key} aria-pressed={status === key} onClick={() => setStatus(status === key ? '' : key)}
              className={`flex justify-between gap-2 border px-2 py-1 text-left text-xs font-semibold ${value.color} ${status === key ? 'border-slate-800' : 'border-transparent'}`}>
              <span>{key === 'missing' ? 'BELUM ADA DATA' : value.label}</span><span>{number.format(counts[key])}</span>
            </button>
          ))}
        </div>
        <div className="mt-2 text-xs text-slate-600">
          {number.format(filteredRows.length)} item{filterLabel ? ` · ${filterLabel}` : ''}
          <p>Stok akhir adalah saldo terkini per item. Pengelompokan plant/lokasi mengikuti lokasi pada master item.</p>
          {data.skippedBomEdgeCount > 0 && (
            <p className="mt-1 text-amber-800">{data.skippedBomEdgeCount} relasi BOM berulang dilewati saat menghitung kebutuhan.</p>
          )}
        </div>
        {sections.map(({ key, plants }) => (
          <section className="mt-4" key={key}>
            <h4 className="break-after-avoid border-b-2 border-slate-500 pb-1 text-sm font-bold text-slate-900">{key}</h4>
            {!plants.size && <p className="my-2 text-xs text-slate-500">Tidak ada item yang sesuai filter.</p>}
            {[...plants].map(([plantName, lines]) => (
              <div className="mt-2" key={plantName}>
                <h5 className="mb-1 break-after-avoid text-xs font-bold text-slate-800">{plantName}</h5>
                <div className="overflow-x-auto print:overflow-visible">
                  <table className="w-full min-w-[880px] border-collapse text-xs print:min-w-0 print:text-[9px] print:[print-color-adjust:exact]">
                    <thead className="bg-slate-200 text-left">
                      <tr>{headers.map((header) => <th scope="col" className="border border-slate-300 px-2 py-1" key={header}>{header}</th>)}</tr>
                    </thead>
                    {[...lines].map(([lineName, lineRows]) => (
                      <tbody key={lineName}>
                        <tr className="break-after-avoid bg-slate-50">
                          <th colSpan={headers.length} scope="rowgroup" className="border border-slate-300 px-2 py-1 text-left">{lineName}</th>
                        </tr>
                        {lineRows.map((row) => (
                          <tr className="break-inside-avoid [&>td]:border [&>td]:border-slate-300 [&>td]:px-2 [&>td]:py-1" key={row.uniq}>
                            <td>{row.category}</td><td>{row.line}</td><td>{row.plantLocation}</td>
                            <td className="font-semibold">{row.uniq}</td><td>{row.description || '–'}</td>
                            <td className={`text-right tabular-nums ${row.stockQty < 0 ? 'text-rose-700' : ''}`}>{formatNumber(row.stockQty)}</td>
                            <td className="text-right tabular-nums">{formatNumber(row.dailyNeed)}</td>
                            <td className={`text-right tabular-nums ${row.coverage < 0 ? 'text-rose-700' : ''}`}>{formatNumber(row.coverage)}</td>
                            <td className={`font-semibold ${statuses[row.stockStatus].color}`}>{statuses[row.stockStatus].label}</td>
                            <td>{statuses[row.stockStatus].priority || '–'}</td>
                          </tr>
                        ))}
                      </tbody>
                    ))}
                  </table>
                </div>
              </div>
            ))}
          </section>
        ))}
      </>}
    </section>
  );
}
