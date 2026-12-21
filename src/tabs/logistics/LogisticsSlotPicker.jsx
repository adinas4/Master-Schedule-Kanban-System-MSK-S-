import { useMemo } from 'react';
import { Check } from 'lucide-react';

const toMinutes = (value) => {
  const [hours, minutes] = String(value || '00:00').slice(0, 5).split(':').map(Number);
  return (hours * 60) + minutes;
};

const toTime = (value) => {
  const normalized = ((value % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`;
};

export default function LogisticsSlotPicker({ shift, dockId, duration = 60, interval = 15, availableSlots, candidateStarts = [], selected, onSelect }) {
  const slots = useMemo(() => {
    if (!shift || !dockId) return [];
    const start = toMinutes(shift.start_time);
    let end = toMinutes(shift.end_time);
    if (end <= start) end += 1440;
    const breaks = (shift.breaks || []).map((row) => {
      const breakStart = toMinutes(row.start_time);
      let breakEnd = toMinutes(row.end_time);
      if (breakEnd <= breakStart) breakEnd += 1440;
      return { start: breakStart < start && end >= 1440 ? breakStart + 1440 : breakStart, end: breakEnd < start && end >= 1440 ? breakEnd + 1440 : breakEnd, label: row.label };
    });
    const availability = new Map((availableSlots || []).map((slot) => [toMinutes(slot.startTime) + slot.dayOffset * 1440, slot]));
    const candidates = new Set(candidateStarts);
    const minutes = new Set([...availability.keys(), ...breaks.map((period) => period.start).filter((minute) => minute >= start && minute < end)]);
    for (const time of candidates) {
      const minute = toMinutes(time);
      minutes.add(minute < start && end >= 1440 ? minute + 1440 : minute);
    }
    for (let minute = start; minute < end; minute += Number(interval || 15)) minutes.add(minute);
    return [...minutes].sort((a, b) => a - b).map((minute) => {
      const candidateEnd = minute + Number(duration || 60);
      const period = breaks.find((item) => minute < item.end && candidateEnd > item.start);
      const slot = availability.get(minute);
      const time = toTime(minute);
      const state = period ? 'break' : candidateEnd > end ? 'outside' : slot ? 'available' : candidates.has(time) ? 'occupied' : 'interval';
      const label = period && (minute >= period.start ? period.label : `Melintasi ${period.label}`);
      return { start: time, end: toTime(candidateEnd), endsNextDay: Math.floor(candidateEnd / 1440) > Math.floor(minute / 1440), slot, state, label };
    });
  }, [availableSlots, candidateStarts, dockId, duration, interval, shift]);

  const available = slots.filter((slot) => slot.state === 'available').length;
  const meta = {
    available: { label: 'Tersedia', dot: 'bg-emerald-500', text: 'text-emerald-400', border: 'border-emerald-500/40 hover:bg-emerald-500/10' },
    occupied: { label: 'Terisi / buffer', dot: 'bg-rose-500', text: 'text-rose-400', border: 'border-slate-800 opacity-55' },
    interval: { label: 'Di luar interval', dot: 'bg-slate-400', text: 'text-slate-400', border: 'border-slate-800 opacity-60' },
    break: { label: 'Istirahat', dot: 'bg-amber-500', text: 'text-amber-400', border: 'border-slate-800 opacity-60' },
    outside: { label: 'Di luar jam', dot: 'bg-slate-400', text: 'text-slate-500', border: 'border-slate-800 opacity-40' },
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#05070b] p-3 text-white">
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-sm font-bold">Pilih Jam Mulai</h4>
        <span className="text-xs"><strong className="text-emerald-400">{available}</strong> slot tersedia</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-slate-300">
        {Object.entries(meta).map(([key, item]) => <span key={key} className="flex items-center gap-1"><span className={`h-2 w-2 rounded-full ${item.dot}`} />{item.label}</span>)}
      </div>
      {!shift || !dockId || !availableSlots ? <div className="py-10 text-center text-xs text-slate-400">Pilih shift, dock, dan hari untuk melihat jam yang tersedia.</div> : (
        <div className="mt-3 grid max-h-80 grid-cols-2 gap-2 overflow-y-auto overscroll-contain pr-1 sm:grid-cols-4 lg:grid-cols-6">
          {slots.map((slot) => {
            const item = meta[slot.state];
            const isSelected = selected === slot.start;
             return <button key={slot.start} type="button" aria-pressed={isSelected} disabled={slot.state !== 'available'} onClick={() => onSelect?.(slot.slot)}
               className={`relative rounded-lg border px-2 py-2.5 text-center transition ${item.border} ${isSelected ? 'border-emerald-400 bg-emerald-400/15 ring-1 ring-emerald-400' : ''}`}>
               {isSelected && <Check size={15} aria-hidden="true" className="absolute right-2 top-2 text-emerald-300" />}
               <div className={`text-sm font-black ${slot.state === 'available' ? 'text-slate-100' : 'text-slate-400'}`}>{slot.start}</div>
               <div className={`mt-0.5 text-[10px] ${item.text}`}>{slot.label || item.label}</div>
               <div aria-hidden="true" className="mt-1 text-[10px] text-slate-400">sampai {slot.end}{slot.endsNextDay ? ' (+1 hari)' : ''}</div>
             </button>;
          })}
        </div>
      )}
    </div>
  );
}
