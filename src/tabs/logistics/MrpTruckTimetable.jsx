import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { escapeHtml, openSchedulePrint } from './printWeeklyDockSchedule';

export default function MrpTruckTimetable({ apiFetch }) {
  const [result, setResult] = useState(null);
  const [plate, setPlate] = useState('');
  const [printError, setPrintError] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch('/api/logistics/route-timetables/mrp')
      .then((data) => { if (active) setResult({ data }); })
      .catch((error) => { if (active) setResult({ error: error.message }); });
    return () => { active = false; };
  }, [apiFetch]);

  if (!result) return <p className="text-sm text-slate-600" role="status">Memuat tabel rit…</p>;
  if (result.error) return <p className="text-sm text-red-700" role="alert">{result.error}</p>;

  const { title, timetable } = result.data;
  const plates = [...new Set(timetable.flatMap((group) => group.plates))].sort();
  const visible = plate ? timetable.filter((group) => group.plates.includes(plate)) : timetable;
  const print = () => {
    const content = visible.map(({ plates: groupPlates, columns, rows }) => `
      <table class="truck-timetable">
        <thead>
          <tr><th colspan="${columns.length + 2}">${escapeHtml(groupPlates.join(' / '))}</th></tr>
          <tr>${['Rit', 'Customer / Rute', ...columns].map((column) => `<th scope="col">${escapeHtml(column)}</th>`).join('')}</tr>
        </thead>
        <tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell ?? '–')}</td>`).join('')}</tr>`).join('')}</tbody>
      </table>`).join('');
    const opened = openSchedulePrint({
      title,
      filename: plate ? `${title} - ${plate}` : title,
      metadata: [['Nomor polisi', plate || 'Semua truk'], ['Jumlah baris', visible.reduce((count, group) => count + group.rows.length, 0)]],
      breaks: '',
      content,
      styles: '.truck-timetable { margin-bottom: 4mm; } .truck-timetable thead tr:first-child th { background: #e8eff7; color: #14243a; }',
      footer: 'Acuan rit dan jam operasional PT MRP · Waktu dalam WIB.',
    });
    setPrintError(!opened);
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <p className="max-w-lg text-sm text-slate-600">Acuan rit dan jam dari tabel operasional PT MRP. Untuk memesan dock, gunakan Tambah Jadwal.</p>
      <div className="flex items-end gap-2">
        <label className="grid gap-1 text-xs font-semibold">Nomor polisi
          <select aria-label="Filter nomor polisi" className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm" value={plate} onChange={(event) => setPlate(event.target.value)}>
            <option value="">Semua truk</option>
            {plates.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <button type="button" aria-label="Cetak / PDF Table Time Armada PT MRP" title="Cetak / PDF Table Time Armada PT MRP"
          disabled={!visible.length} onClick={print} className="inline-flex h-[38px] w-[38px] items-center justify-center rounded-md bg-slate-900 text-white hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50">
          <Printer size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
    {printError && <p role="alert" className="text-sm text-amber-800">Izinkan pop-up situs ini untuk membuka pratinjau cetak.</p>}
    {visible.map(({ plates: groupPlates, columns, rows }) => <div key={groupPlates[0]} className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[440px] text-sm">
        <caption className="bg-slate-100 px-3 py-2 text-left font-semibold">{groupPlates.join(' / ')}</caption>
        <thead className="border-y border-slate-200 bg-slate-50 text-left text-xs text-slate-600">
          <tr>{['Rit', 'Customer / Rute', ...columns].map((column) => <th className="px-3 py-2" key={column} scope="col">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((row, index) => <tr key={index}>
            {row.map((cell, cellIndex) => <td key={cellIndex} className={`px-3 py-2 ${cellIndex > 1 ? 'font-mono tabular-nums' : ''}`}>{cell ?? '–'}</td>)}
          </tr>)}
        </tbody>
      </table>
    </div>)}
  </div>;
}
