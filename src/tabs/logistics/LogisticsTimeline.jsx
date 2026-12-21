import React, { useMemo } from 'react';
import { supplierScheduleColor } from './supplierScheduleColor';

const toMinutes = (value) => {
  const [hours, minutes] = String(value || '00:00').slice(0, 5).split(':').map(Number);
  return (hours * 60) + minutes;
};
const pad = (value) => String(value).padStart(2, '0');
const colorPalette = ['#2563eb', '#f97316', '#0d9488', '#8b5cf6', '#dc2626', '#0891b2', '#65a30d', '#d97706'];
const supplierColor = (value) => {
  const hash = [...String(value || '')].reduce((total, char) => ((total * 31) + char.charCodeAt(0)) >>> 0, 0);
  return colorPalette[hash % colorPalette.length];
};

export default function LogisticsTimeline({ docks = [], appointments = [], shift, dark = false, now = new Date(), onItemClick, planDate, colorBySupplier = false, showNow = true }) {
  const range = useMemo(() => {
    const shiftStart = shift ? toMinutes(shift.start_time) : 8 * 60;
    let shiftEnd = shift ? toMinutes(shift.end_time) : 17 * 60;
    if (shift?.crosses_midnight || shiftEnd <= shiftStart) shiftEnd += 1440;
    return { start: shiftStart, end: shiftEnd, total: Math.max(60, shiftEnd - shiftStart) };
  }, [shift]);
  const hours = [];
  for (let minute = Math.ceil(range.start / 60) * 60; minute <= range.end; minute += 60) hours.push(minute);
  const rows = docks.filter((dock) => dock.active !== false);
  const wib = new Date(now.getTime() + 7 * 60 * 60000).toISOString();
  const nowMinutes = planDate ? (Date.parse(wib.slice(0, 10)) - Date.parse(planDate)) / 60000 + toMinutes(wib.slice(11, 16))
    : now.getHours() * 60 + now.getMinutes();
  const nowLabel = planDate ? wib.slice(11, 16) : `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  const nowVisible = showNow && nowMinutes >= range.start && nowMinutes <= range.end;
  const nowLeft = ((nowMinutes - range.start) / range.total) * 100;
  const readableWidth = colorBySupplier && appointments.length ? Math.max(760, 128 + range.total * 5.2) : undefined;
  const dockColumn = `w-24 shrink-0 ${colorBySupplier ? 'sticky left-4 z-40 bg-white' : ''}`;

  return (
    <div className={`overflow-hidden rounded-xl border ${dark ? 'border-slate-700 bg-slate-950 text-white' : 'border-slate-200 bg-white'}`}>
      <div className="overflow-x-auto" role={colorBySupplier ? 'region' : undefined} aria-label={colorBySupplier ? 'Linimasa dock, geser untuk melihat jam berikutnya' : undefined} tabIndex={colorBySupplier ? 0 : undefined}>
        <div className="min-w-[760px] p-4" style={{ minWidth: readableWidth }}>
          <div className="flex">
            <div className={dockColumn} />
            <div className="relative h-7 flex-1">
              {hours.map((minute) => <span key={minute} className={`absolute -translate-x-1/2 text-xs font-bold ${dark ? 'text-slate-300' : 'text-slate-500'}`} style={{ left: `${((minute - range.start) / range.total) * 100}%` }}>{pad(Math.floor((minute % 1440) / 60))}:00</span>)}
            </div>
          </div>
          <div className="flex">
            <div className={dockColumn}>{rows.map((dock) => <div key={dock.id} className="flex h-[78px] items-center pr-3"><div><div className={`text-[9px] uppercase ${dark ? 'text-slate-500' : 'text-slate-400'}`}>Dock</div><div className="text-lg font-black">{dock.dock_number}</div><div className={`max-w-20 truncate text-[9px] ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{dock.name}</div></div></div>)}</div>
            <div className={`relative flex-1 rounded-md border ${dark ? 'border-slate-700 bg-slate-900/70' : 'border-slate-200 bg-slate-50'}`} style={{ height: Math.max(78, rows.length * 78) }}>
              {hours.map((minute) => <div key={minute} className={`absolute bottom-0 top-0 w-px ${dark ? 'bg-slate-700/80' : 'bg-slate-200'}`} style={{ left: `${((minute - range.start) / range.total) * 100}%` }} />)}
              {rows.map((dock, index) => <div key={dock.id} className={`absolute left-0 right-0 h-px ${dark ? 'bg-slate-700/80' : 'bg-slate-200'}`} style={{ top: index * 78 }} />)}
              {nowVisible && <div className="absolute bottom-0 top-0 z-30 w-0.5 bg-red-500" style={{ left: `${nowLeft}%` }}><span className="absolute -left-7 top-0 rounded bg-red-500 px-1 text-[9px] font-bold text-white">{nowLabel}</span></div>}
              {appointments.map((row) => {
                const dockIndex = rows.findIndex((dock) => Number(dock.id) === Number(row.dock_id));
                if (dockIndex < 0 || !row.planned_start_time || !row.planned_end_time) return null;
                let start = toMinutes(row.planned_start_time);
                let end = toMinutes(row.planned_end_time);
                if (end <= start || row.ends_next_day) end += 1440;
                if (planDate) {
                  const offset = (Date.parse(String(row.planned_date).slice(0, 10)) - Date.parse(planDate)) / 60000;
                  if (!Number.isFinite(offset) || end + offset <= range.start || start + offset >= range.end) return null;
                  start = Math.max(start + offset, range.start);
                  end = Math.min(end + offset, range.end);
                }
                const left = ((start - range.start) / range.total) * 100;
                const width = Math.min(100 - left, Math.max(colorBySupplier ? 0 : 3, ((end - start) / range.total) * 100));
                 const partyCode = row.customer_id || row.supplier_id;
                 const identity = colorBySupplier ? supplierScheduleColor(row.customer_id ? `customer:${row.customer_id}` : partyCode, row.supplier_name) : null;
                 const backgroundColor = identity?.background || (row.activity_type === 'loading' ? '#1689d8' : row.activity_type === 'unloading' ? '#ff9418' : supplierColor(row.supplier_name));
                 const statusBorder = ['LATE', 'URGENT', 'HOLD'].includes(row.status) ? '2px solid #ef4444' : identity ? `1px solid ${identity.accent}` : '2px solid rgba(255,255,255,.85)';
                 const loading = row.activity_type === 'loading';
                 const activity = loading ? 'Loading' : 'Unloading';
                const status = row.status === 'ROUTINE' ? 'Rutin' : row.status;
                const label = [row.supplier_name, colorBySupplier && partyCode, activity, row.rit ? `Rit ${row.rit}` : '', row.plate_number, status].filter(Boolean).join(' · ');
                 return <button key={row.id} type="button" onClick={() => onItemClick?.(row)}
                   className={`absolute z-10 overflow-hidden rounded-md py-1 text-left shadow-sm transition hover:brightness-95 focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-950 ${colorBySupplier ? 'px-1' : 'px-2'}`}
                   style={{ left: `${left}%`, width: `${width}%`, top: dockIndex * 78 + 6, height: 66, backgroundColor, color: identity?.text || '#fff', border: statusBorder, borderLeftWidth: identity ? 4 : undefined }}
                   aria-label={label} title={label}>
                   <div className="flex items-center gap-1 whitespace-nowrap text-[9px] font-bold">
                     {colorBySupplier && <span className={`rounded px-1 text-white ${loading ? 'bg-blue-700' : 'bg-slate-800'}`}>{loading ? '↑ Loading' : '↓ Unloading'}</span>}
                     <span className="truncate">{status}{row.rit ? ` · Rit ${row.rit}` : ''}</span>
                   </div>
                  <div className="truncate text-sm font-black">{(colorBySupplier && partyCode) || row.supplier_name || row.appointment_number}</div>
                   <div className="truncate text-[10px] font-medium">{row.plate_number || 'Tanpa armada'}</div>
                   <div className="truncate text-[10px] tabular-nums">{String(row.planned_start_time).slice(0, 5)}–{String(row.planned_end_time).slice(0, 5)}</div>
                 </button>;
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
