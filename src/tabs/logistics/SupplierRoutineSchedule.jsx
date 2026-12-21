import { useEffect, useState } from 'react';

const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const time = (value) => String(value || '').slice(0, 5);

export function CycleInformation({ cycle, orderWeekday }) {
  if (!cycle) return <span>Cycle belum tercatat</span>;
  return <span>Cycle {cycle.code} · Lead time {cycle.x} hari · {cycle.y}× order dan {cycle.y}× kirim · Selang {cycle.z} slot{orderWeekday != null && ` · Acuan order ${days[orderWeekday]}`}</span>;
}

export default function SupplierRoutineSchedule({ apiFetch }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    apiFetch('/api/logistics/schedule-masters').then((rows) => {
      if (active) setResult({ rows });
    }).catch((error) => {
      if (active) setResult({ error: error.message });
    });
    return () => { active = false; };
  }, [apiFetch]);

  return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <h3 className="font-bold text-slate-900">Jadwal Rutin Saya</h3>
    <p className="text-sm text-slate-600">Slot yang berlaku setiap minggu. Cycle dan lead time ditampilkan sebagai acuan order.</p>
    {!result && <p role="status" className="text-sm text-slate-500">Memuat jadwal rutin…</p>}
    {result?.error && <p role="alert" className="text-sm text-red-700">{result.error}</p>}
    {result?.rows?.length === 0 && <p className="text-sm text-slate-500">Belum ada jadwal rutin aktif.</p>}
    {result?.rows?.length > 0 && <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-slate-50"><tr>{['Hari', 'Jam WIB', 'Dock / Shift', 'Aktivitas', 'Rit', 'Acuan order'].map((label) => <th className="px-3 py-2" scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody className="divide-y">{result.rows.map((row) => <tr key={row.id}>
          <th scope="row" className="whitespace-nowrap px-3 py-2">{days[row.weekday]}</th>
          <td className="whitespace-nowrap px-3 py-2">{time(row.planned_start_time)}–{time(row.planned_end_time)}{row.ends_next_day ? ' (+1 hari)' : ''}</td>
          <td className="px-3 py-2">{row.dock_name} · {row.shift_name}</td>
          <td className="px-3 py-2">{row.activity_type === 'loading' ? 'Loading' : 'Unloading'}</td>
          <td className="px-3 py-2">{row.rit || '–'}</td>
          <td className="min-w-52 px-3 py-2"><CycleInformation cycle={row.cycle_info} orderWeekday={row.cycle_order_weekday} /></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}
