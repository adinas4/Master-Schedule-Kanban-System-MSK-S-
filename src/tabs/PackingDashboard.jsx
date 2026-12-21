import { createElement, useEffect, useRef, useState } from 'react';
import { BarChart3, Boxes, ClipboardCheck, MapPin, Printer } from 'lucide-react';
import { calculatePackingDemand } from '../utils/packingDemand';
import PackingRequirements from './PackingRequirements';

const number = new Intl.NumberFormat('id-ID');
const input = 'h-9 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-indigo-500 focus:outline-none';
const newRow = (id) => ({ id, itemCode: '', daily: '', capacity: '', days: '1' });
const conditions = [
  ['good_count', 'Layak', '#059669'],
  ['unchecked_count', 'Belum dicek', '#d97706'],
  ['damaged_count', 'Rusak', '#e11d48'],
];
const stockColumns = [
  ['quantity', 'Total'], ['good_count', 'Layak'], ['ready_count', 'Siap dipakai'],
  ['unmapped_count', 'Belum dipetakan'], ['outside_count', 'Di luar'], ['damaged_count', 'Rusak'], ['unchecked_count', 'Belum dicek'],
];

function PackingBars({ rows, series }) {
  const max = Math.max(1, ...rows.map(({ values }) => series.reduce((total, [key]) => total + (values[key] ?? 0), 0)));
  return <>
    <ul className="mb-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
      {series.map(([key, label, color]) => (
        <li key={key} className="inline-flex items-center gap-2">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />{label}
        </li>
      ))}
    </ul>
    <ul className="space-y-3">
      {rows.map(({ label, values }) => {
        const total = series.reduce((sum, [key]) => sum + (values[key] ?? 0), 0);
        return <li key={label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
            <span className="font-medium text-slate-700">{label}</span>
            <span className="tabular-nums font-semibold text-slate-900">{number.format(total)}</span>
          </div>
          <div className="flex h-2 overflow-hidden rounded-full bg-slate-100" role="img"
            aria-label={series.map(([key, name]) => `${name} ${number.format(values[key] ?? 0)} unit`).join(', ')}>
            {series.map(([key, name, color]) => <span key={key} className="h-full shrink-0"
              title={`${name} · ${number.format(values[key] ?? 0)} unit`}
              style={{ width: `${100 * (values[key] ?? 0) / max}%`, backgroundColor: color }} />)}
          </div>
        </li>;
      })}
    </ul>
  </>;
}

function printPackingReport(report) {
  const popup = window.open('', '_blank', 'popup,width=960,height=720');
  if (!popup) return false;
  const doc = popup.document;
  doc.documentElement.lang = 'id';
  doc.title = 'Laporan Packing';
  const style = doc.createElement('style');
  style.textContent = `
    @page { size: A4 landscape; margin: 13mm; }
    * { box-sizing: border-box; print-color-adjust: exact; }
    body { margin: 24px; color: #0f172a; font: 12px system-ui, sans-serif; }
    @media print { body { margin: 0; } }
    h1 { font-size: 23px; margin: 0 0 5px; }
    h2 { font-size: 15px; margin: 20px 0 8px; break-after: avoid; }
    p { margin: 4px 0 10px; color: #475569; }
    table { width: 100%; border-collapse: collapse; }
    thead { display: table-header-group; background: #eef2ff; }
    tr { break-inside: avoid; }
    th, td { text-align: right; padding: 7px 9px; border-bottom: 1px solid #e2e8f0; }
    th:first-child, td:first-child { text-align: left; }
  `;
  doc.head.append(style);
  doc.body.append(doc.importNode(report, true));
  popup.focus();
  popup.print();
  return true;
}

export default function PackingDashboard({ apiFetch, onOpenReturns, canEditCycles }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [packingCode, setPackingCode] = useState('');
  const [rows, setRows] = useState([newRow(1)]);
  const [reserve, setReserve] = useState('0');
  const [printError, setPrintError] = useState(false);
  const [requirements, setRequirements] = useState(null);
  const nextRow = useRef(1);
  const printReport = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    Promise.all([
      apiFetch('/api/packing-assets?grouped=1', options),
      apiFetch('/api/packing-assets/planning-options', options),
      apiFetch('/api/packing-assets/outside?summary=1', options),
    ]).then(([stock, setup, outside]) => {
      if (!controller.signal.aborted) setData({ groups: stock.groups, ...setup, destinations: outside.destinations });
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err.message || 'Dashboard packing gagal dimuat.');
    });
    return () => controller.abort();
  }, [apiFetch, attempt]);

  if (error) return <div className="p-6 text-sm">
    <p role="alert">{error}</p>
    <button className="mt-2 text-indigo-700 underline" type="button" onClick={() => { setError(''); setAttempt((n) => n + 1); }}>Coba lagi</button>
  </div>;
  if (!data) return <p className="p-6 text-sm text-slate-600" role="status">Memuat dashboard packing…</p>;

  const { groups, packings, items, destinations } = data;
  const stockByCode = new Map(groups.map((row) => [row.packing_code, row]));
  const count = (key) => groups.reduce((total, row) => total + (row[key] ?? 0), 0);
  const stock = stockByCode.get(packingCode);
  const selectedPacking = packings.find((type) => type.code === packingCode);
  const matchingItems = items.filter((item) => item.packing_code === packingCode);
  const internalGood = (stock?.good_count ?? 0) - (stock?.good_outside_count ?? 0);
  const demand = packingCode ? calculatePackingDemand(rows, reserve, internalGood) : null;
  const activeStock = [...groups].sort((a, b) => b.quantity - a.quantity);
  const demandRows = [
    { label: 'Kebutuhan + cadangan', values: { required: demand?.required ?? 0 } },
    { label: 'Aset layak di internal', values: { good: internalGood } },
  ];
  const changeRow = (id, patch) => setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row));

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-slate-950">Dashboard Packing</h3>
        <button className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
          type="button" onClick={() => setPrintError(!printPackingReport(printReport.current))}>
          <Printer size={16} aria-hidden="true" /> Cetak laporan
        </button>
      </div>
      {printError && <p role="alert" className="text-sm text-rose-700">Izinkan pop-up untuk membuka laporan cetak.</p>}
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Total aset', 'quantity', Boxes, 'bg-indigo-50 text-indigo-700'],
          ['Siap dipakai', 'ready_count', ClipboardCheck, 'bg-emerald-50 text-emerald-700'],
          ['Belum dipetakan', 'unmapped_count', MapPin, 'bg-sky-50 text-sky-700'],
          ['Kondisi belum dicek', 'unchecked_count', Boxes, 'bg-amber-50 text-amber-800'],
        ].map(([label, key, Icon, color]) => <div key={key} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
          <div className={`grid size-10 shrink-0 place-items-center rounded-lg ${color}`}>{createElement(Icon, { size: 19, 'aria-hidden': true })}</div>
          <div>
            <dt className="text-sm text-slate-600">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums text-slate-950">{number.format(count(key))}</dd>
          </div>
        </div>)}
      </dl>
      <PackingRequirements apiFetch={apiFetch} onPlan={setRequirements} canEditCycles={canEditCycles} />
      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold"><BarChart3 size={16} className="text-indigo-700" aria-hidden="true" /> Kondisi aset per tipe</h3>
          {activeStock.length > 0
            ? <PackingBars rows={activeStock.map((row) => ({ label: `${row.packing_name} · ${row.packing_code}`, values: row }))} series={conditions} />
            : <p className="text-sm text-slate-600">Belum ada aset terdaftar.</p>}
        </div>
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <h3 className="px-4 py-3 text-sm font-semibold">Saldo per tipe packing</h3>
        <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr>
              <th scope="col" className="px-4 py-2.5 text-left">Tipe packing</th>
              {stockColumns.map(([key, label]) => <th scope="col" key={key} className="px-3 py-2.5 text-right">{label}</th>)}
            </tr></thead>
            <tbody>{packings.map((type) => {
              const row = stockByCode.get(type.code);
              return <tr key={type.code} className="border-t border-slate-100">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">{type.name} <span className="text-xs text-slate-500">{type.code}</span></th>
                {stockColumns.map(([key]) => (
                  <td key={key} className="px-3 py-2.5 text-right tabular-nums">{number.format(row?.[key] ?? 0)}</td>
                ))}
              </tr>;
            })}</tbody>
          </table>
          {packings.length === 0 && <p className="px-4 py-4 text-sm text-slate-600">Belum ada tipe di Master Packing.</p>}
        </div>
      </div>
      </section>
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <h3 className="text-sm font-semibold">Wadah MRP di luar · {number.format(count('outside_count'))} unit</h3>
          <button className="text-sm font-medium text-indigo-700 hover:underline" type="button" onClick={onOpenReturns}>Lihat Keluar &amp; Kembali</button>
        </div>
        {destinations.length ? <div className="overflow-x-auto">
          <table className="w-full whitespace-nowrap text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600"><tr>
              <th className="px-4 py-2 text-left" scope="col">Customer / Subcon</th>
              <th className="px-4 py-2 text-right" scope="col">Unit di luar</th>
              <th className="px-4 py-2 text-right" scope="col">Paling lama di luar</th>
            </tr></thead>
            <tbody>{destinations.map((row) => <tr key={`${row.destination_type}:${row.destination}`} className="border-t border-slate-100">
              <th className="px-4 py-2 text-left font-medium" scope="row">{row.destination} <span className="text-xs text-slate-500">· {row.destination_type}</span></th>
              <td className="px-4 py-2 text-right tabular-nums">{number.format(row.quantity)}</td>
              <td className="px-4 py-2 text-right tabular-nums">{number.format(row.oldest_days)} hari</td>
            </tr>)}</tbody>
          </table>
        </div> : <p className="px-4 pb-3 text-sm text-slate-600">Tidak ada wadah MRP yang masih di luar.</p>}
      </section>
      <section className="space-y-4 rounded-lg border border-slate-200 p-4">
        <div>
          <h3 className="text-base font-semibold">Simulasi kebutuhan packing</h3>
          <p className="mt-1 text-sm text-slate-600">Masukkan target harian pada masa sibuk dan siklus packing sampai siap dipakai lagi. Qty per Pack mengikuti Standar Packing di Master Item.</p>
        </div>
        <label className="grid max-w-sm gap-1 text-sm font-medium">Tipe packing untuk dihitung
          <select className={input} value={packingCode} onChange={(e) => { setPackingCode(e.target.value); setRows([newRow(++nextRow.current)]); }}>
            <option value="">Pilih tipe packing</option>
            {packings.map((type) => <option key={type.code} value={type.code}>{type.code} · {type.name}</option>)}
          </select>
        </label>
        {packingCode && <>
          {rows.map((row) => (
            <fieldset key={row.id} className="grid items-end gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
              <label className="grid min-w-0 gap-1 text-sm">Item
                <select value={row.itemCode} className={input} onChange={(e) => {
                  const item = matchingItems.find((entry) => entry.code === e.target.value);
                  changeRow(row.id, { itemCode: e.target.value, capacity: item ? String(item.pack_qty) : '' });
                }}>
                  <option value="">Isi standar manual</option>
                  {matchingItems.map((item) => <option key={item.code} value={item.code}>{item.code} · {item.name}{item.unit ? ` (${item.unit})` : ''}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">Target per hari
                <input className={input} type="number" min="0" step="any" value={row.daily} onChange={(e) => changeRow(row.id, { daily: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">Qty per Pack
                <input className={input} type="number" min="0" step="any" value={row.capacity} onChange={(e) => changeRow(row.id, { capacity: e.target.value })} />
              </label>
              <label className="grid gap-1 text-sm">Siklus packing (hari)
                <input className={input} type="number" min="0" step="any" value={row.days} onChange={(e) => changeRow(row.id, { days: e.target.value })} />
              </label>
              {rows.length > 1 && <button type="button" className="h-9 px-2 text-sm text-slate-600 hover:text-red-700" onClick={() => setRows((current) => current.filter((item) => item.id !== row.id))}>Hapus baris</button>}
            </fieldset>
          ))}
          <div className="flex flex-wrap items-end gap-4">
            <label className="grid gap-1 text-sm">Cadangan (unit)
              <input className={`${input} max-w-32`} type="number" min="0" step="1" value={reserve} onChange={(e) => setReserve(e.target.value)} />
            </label>
            <button className="h-9 text-sm font-medium text-indigo-700 hover:underline" type="button" onClick={() => {
              const row = newRow(++nextRow.current);
              setRows((current) => [...current, row]);
            }}>Tambah item</button>
          </div>
          {demand && <div className="space-y-4 rounded-lg border border-indigo-100 bg-indigo-50/50 p-4">
            <dl className="grid gap-3 sm:grid-cols-3" aria-live="polite">
            {[['Kebutuhan + cadangan', demand.required], ['Aset layak di internal', internalGood], ['Kekurangan terhadap aset layak', demand.gap]].map(([label, value]) => (
              <div key={label}><dt className="text-sm text-slate-700">{label}</dt><dd className="text-xl font-semibold tabular-nums">{number.format(value)} unit</dd></div>
            ))}
            </dl>
            <PackingBars rows={demandRows} series={[[ 'required', 'Kebutuhan', '#4f46e5'], ['good', 'Aset layak di internal', '#059669']]} />
          </div>}
          {(stock?.unchecked_count ?? 0) > 0 && <p className="text-sm text-slate-600">{number.format(stock.unchecked_count)} unit belum dicek kondisinya. Angka kekurangan bisa turun setelah unit tersebut diperiksa.</p>}
        </>}
      </section>
      <div hidden>
        <article ref={printReport}>
          <h1>Laporan Packing</h1>
          <p>PT. MRP · {new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date())}</p>
          {requirements?.pools.length > 0 && <section>
            <h2>Kebutuhan Packing dari PRL &amp; Kanban · {requirements.period}</h2>
            <p>{number.format(requirements.workingDays)} hari kerja. Stok berdasarkan posisi saat ini. * Ada item dengan data belum lengkap.</p>
            <table>
              <thead><tr>{['Tipe packing', 'PRL', 'Kanban', 'Kebutuhan', 'Layak internal', 'Siap dipakai', 'Di luar', 'Kurang', 'Bisa dialihkan'].map((label) =>
                <th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{requirements.pools.map((row) => <tr key={row.code}>
                <th scope="row">{row.name}</th>
                {[row.prl || null, row.kanban || null, row.computed ? row.required : null, row.good, row.ready, row.outside, row.gap, row.spare].map((value, i) =>
                  <td key={i}>{value == null ? '—' : number.format(value)}{i === 2 && value !== null && row.incomplete > 0 ? ' *' : ''}</td>)}
              </tr>)}</tbody>
            </table>
          </section>}
          <h2>Saldo aset per tipe</h2>
          <table>
            <thead><tr><th scope="col">Tipe packing</th>{stockColumns.map(([key, label]) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
            <tbody>{activeStock.map((row) => <tr key={row.packing_code}>
              <th scope="row">{row.packing_name} · {row.packing_code}</th>
              {stockColumns.map(([key]) => <td key={key}>{number.format(row[key] ?? 0)}</td>)}
            </tr>)}</tbody>
            <tfoot><tr><th scope="row">Total</th>{stockColumns.map(([key]) => <td key={key}><strong>{number.format(count(key))}</strong></td>)}</tr></tfoot>
          </table>
          {demand && <section>
            <h2>Simulasi kebutuhan · {selectedPacking?.name ?? packingCode}</h2>
            <p>Kebutuhan {number.format(demand.required)} unit termasuk cadangan {number.format(Number(reserve))} unit.
              {' '}Aset layak di internal {number.format(internalGood)} unit. Kekurangan {number.format(demand.gap)} unit.</p>
            <table>
              <thead><tr><th scope="col">Item</th><th scope="col">Target harian</th><th scope="col">Qty per Pack</th><th scope="col">Siklus packing (hari)</th></tr></thead>
              <tbody>{rows.map((row) => <tr key={row.id}>
                <th scope="row">{row.itemCode || 'Input manual'}</th>
                {[row.daily, row.capacity, row.days].map((value, i) => <td key={i}>{number.format(Number(value))}</td>)}
              </tr>)}</tbody>
            </table>
          </section>}
        </article>
      </div>
    </div>
  );
}
