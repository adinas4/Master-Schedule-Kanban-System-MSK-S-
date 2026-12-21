import { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { openWeeklyDockPrint } from './printWeeklyDockSchedule';
import { supplierScheduleColor } from './supplierScheduleColor';

const todayWib = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const moveDate = (value, days) => new Date(Date.parse(value) + days * 86400000).toISOString().slice(0, 10);
const labelDate = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString('id-ID', {
  timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'short',
});
const time = (value) => String(value || '').slice(0, 5);
const field = 'rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm';
const button = 'rounded-md border border-slate-300 px-3 py-1.5 text-sm font-semibold disabled:opacity-50';
const reservationStatus = { REQUESTED: 'Diminta', SCHEDULED: 'Terjadwal', CONFIRMED: 'Dikonfirmasi', ARRIVED: 'Datang',
  WAITING: 'Antre', CALLED: 'Dipanggil', IN_PROGRESS: 'Dalam proses', COMPLETED: 'Selesai', EXITED: 'Keluar',
  IN_TRANSIT: 'Perjalanan', HOLD: 'Hold', URGENT: 'Urgent', LATE: 'Terlambat' };

export default function WeeklyDockSchedule({ apiFetch, supplier = false, boardDate, boardShiftId, onViewDay, refreshKey, inDialog = false }) {
  const [date, setDate] = useState(() => boardDate || todayWib());
  const [orderDate, setOrderDate] = useState(todayWib);
  const [orderRit, setOrderRit] = useState('');
  const [rits, setRits] = useState([]);
  const [docks, setDocks] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [dock, setDock] = useState('');
  const [shift, setShift] = useState('');
  const [activity, setActivity] = useState('unloading');
  const [result, setResult] = useState(null);
  const [selected, setSelected] = useState(null);
  const [version, setVersion] = useState(0);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [showAvailable, setShowAvailable] = useState(false);
  const [printError, setPrintError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch('/api/logistics/docks'),
      apiFetch('/api/logistics/shifts'),
      supplier ? apiFetch('/api/logistics/booking-rits') : [],
    ]).then(([dockRows, shiftRows, ritRows]) => {
      if (!active) return;
      setDocks(dockRows.filter((row) => row.active));
      setShifts(shiftRows.filter((row) => row.active && !row.is_legacy_break));
      setRits(ritRows);
    }).catch((error) => { if (active) setFailure(error.message); });
    return () => { active = false; };
  }, [apiFetch, supplier, refreshKey]);

  const resolvedRit = orderRit || rits[0]?.rit;
  const dockOptions = docks.filter((row) => row.activity_type === 'both' || row.activity_type === activity);
  const dockId = dockOptions.find((row) => String(row.id) === dock)?.id || dockOptions[0]?.id;
  const selectedShift = shift || boardShiftId;
  const shiftId = shifts.find((row) => String(row.id) === String(selectedShift))?.id || shifts[0]?.id;
  const query = dockId && shiftId && date && (!supplier || (orderDate && resolvedRit))
    ? new URLSearchParams({ date, dockId, shiftId, activityType: activity, ...(supplier ? { orderDate, orderRit: resolvedRit } : {}) }).toString()
    : '';

  useEffect(() => {
    if (!query) return;
    let active = true;
    apiFetch(`/api/logistics/weekly-slots?${query}`).then((data) => {
      if (active) setResult({ query, version, data });
    }).catch((error) => {
      if (active) setResult({ query, version, error: error.message });
    });
    return () => { active = false; };
  }, [apiFetch, query, version, refreshKey]);

  const current = result?.query === query && result?.version === version ? result : null;
  const data = current?.data;
  const print = () => {
    const dockRow = dockOptions.find((row) => row.id === dockId);
    const shiftRow = shifts.find((row) => row.id === shiftId);
    if (!data?.days.length || !dockRow || !shiftRow) return;
    const opened = openWeeklyDockPrint({ data, dock: dockRow, shift: shiftRow, statusLabels: reservationStatus });
    setPrintError(opened ? '' : 'Izinkan pop-up situs ini untuk membuka pratinjau cetak.');
  };
  const choice = selected?.query === query && selected?.version === version ? selected : null;
  const book = async () => {
    if (!choice || saving) return;
    setSaving(true);
    setFailure('');
    setMessage('');
    try {
      const appointment = await apiFetch('/api/logistics/appointments', {
        method: 'POST',
        body: {
          weeklyBooking: true, shiftDate: choice.shiftDate, orderDate, orderRit: resolvedRit, dockId, shiftId,
          plannedDate: choice.plannedDate, plannedStartTime: choice.startTime, plannedEndTime: choice.endTime,
        },
      });
      setMessage(`Booking ${appointment.appointment_number} terkonfirmasi untuk ${labelDate(choice.plannedDate)}, ${choice.startTime} WIB.`);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setSelected(null);
      setSaving(false);
      setVersion((value) => value + 1);
    }
  };

  return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        {!inDialog && <h3 className="font-bold text-slate-900">Jadwal Dock Mingguan</h3>}
        {!supplier && <p className="text-xs text-slate-600">Pilihan jam memperhitungkan jadwal bongkar dan muat pada dock yang sama.</p>}
      </div>
      {!supplier && <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={showAvailable} className={button} onClick={() => setShowAvailable((value) => !value)}>
          {showAvailable ? 'Sembunyikan pilihan jam' : 'Tampilkan pilihan jam kosong'}
        </button>
        <button type="button" aria-label="Cetak / PDF" title="Cetak / PDF Jadwal Dock Mingguan" disabled={!data?.days.length} className={`${button} inline-flex h-9 w-9 items-center justify-center bg-slate-900 p-0 text-white`} onClick={print}>
          <Printer size={16} aria-hidden="true" />
        </button>
      </div>}
    </div>
    <fieldset disabled={saving} className="flex flex-wrap items-end gap-2">
      <button type="button" className={button} disabled={!date} onClick={() => setDate(moveDate(date, -7))}>← Minggu lalu</button>
      <label className="grid gap-1 text-xs">Tanggal dalam minggu<input className={field} type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>
      <button type="button" className={button} disabled={!date} onClick={() => setDate(moveDate(date, 7))}>Minggu depan →</button>
      {!supplier && <label className="grid gap-1 text-xs">Aktivitas<select className={field} value={activity} onChange={(event) => setActivity(event.target.value)}><option value="unloading">Bongkar</option><option value="loading">Muat</option></select></label>}
      <label className="grid gap-1 text-xs">Dock<select className={field} value={dockId || ''} onChange={(event) => setDock(event.target.value)} disabled={!dockOptions.length}>{!dockOptions.length && <option value="">Tidak ada dock untuk aktivitas ini</option>}{dockOptions.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <label className="grid gap-1 text-xs">Shift<select className={field} value={shiftId || ''} onChange={(event) => setShift(event.target.value)}>{shifts.map((row) => <option key={row.id} value={row.id}>{row.name} ({time(row.start_time)}–{time(row.end_time)})</option>)}</select></label>
      {supplier && <>
        <label className="grid gap-1 text-xs">Tanggal order<input className={field} type="date" value={orderDate} onChange={(event) => setOrderDate(event.target.value)} /></label>
        <label className="grid gap-1 text-xs">Rit order<select className={field} value={resolvedRit || ''} onChange={(event) => setOrderRit(event.target.value)}>{rits.map((row) => <option key={row.rit} value={row.rit}>Rit {row.rit} · {row.time}</option>)}</select></label>
      </>}
    </fieldset>
    {failure && <p role="alert" className="text-sm text-red-700">{failure}</p>}
    {printError && <p role="alert" className="text-sm text-red-700">{printError}</p>}
    {current?.error && <p role="alert" className="text-sm text-red-700">{current.error}</p>}
    {message && <p role="status" className="text-sm font-semibold text-emerald-800">{message}</p>}
    {!dockId || !shiftId ? <p className="text-sm text-slate-500">Perlu dock dan shift aktif.</p> : query && !current && <p role="status" className="text-sm text-slate-500">Memuat slot mingguan…</p>}
    {data && <>
      <p className="text-sm text-slate-600">Durasi {data.durationMinutes} menit · Buffer {data.bufferMinutes} menit · WIB
        {data.cycle && ` · Cycle ${data.cycle.code} · Rit kedatangan ${data.cycle.rit} · Acuan ${labelDate(data.cycle.date)} ${data.cycle.time} · Lead time ${data.leadTimeDays} hari kalender`}
      </p>
      <div className="flex flex-wrap gap-2">{data.breaks.map((period) => <span key={period.id} className="rounded bg-amber-100 px-2 py-1 text-xs text-amber-900">{period.label} {time(period.start_time)}–{time(period.end_time)}</span>)}</div>
      <div className="overflow-auto">
        <table className="w-full min-w-[850px] table-fixed border-collapse text-sm">
          <thead><tr>{data.days.map((day) => <th key={day.date} scope="col" className="border bg-slate-50 p-2">
            {onViewDay ? <button type="button" title="Lihat board harian tanggal ini" onClick={() => onViewDay(day.date, shiftId)} className="rounded px-1 text-blue-800 hover:underline">{labelDate(day.date)}</button> : labelDate(day.date)}
          </th>)}</tr></thead>
          <tbody><tr>{data.days.map((day) => <td key={day.date} className="border p-2 align-top">
            <p className="mb-2 text-xs font-semibold text-slate-600">{day.workingDay ? `${day.slots.length} pilihan jam` : 'Jadwal khusus'}</p>
            <div className="space-y-1">
               {data.reservations.filter((row) => (row.shiftDate || row.date) === day.date).map((row, index) => {
                 const color = supplierScheduleColor(row.customerId ? `customer:${row.customerId}` : row.supplierId, row.supplierName);
                 return <div key={`${row.startTime}-${index}`} className="rounded border-y border-r border-l-4 p-2 text-xs" style={{ background: color.background, color: color.text, borderColor: color.accent }}>
                <div className="font-mono font-semibold">{time(row.startTime)}–{time(row.endTime)}{row.date > day.date || row.endsNextDay ? ' (+1 hari)' : ''}</div>
                <div className="break-words font-semibold">{row.supplierName || 'Terisi'}</div>
                {row.activityType && <div className="text-slate-600">{row.activityType === 'loading' ? 'Loading' : 'Unloading'} · Rit {row.rit || '–'}</div>}
                {(row.recurring || row.status) && <div className="break-words text-slate-600">{[row.recurring ? 'Rutin' : null, reservationStatus[row.status]].filter(Boolean).join(' · ')}</div>}
                {row.appointmentNumber && <div className="break-words font-mono text-[10px] text-slate-600">{row.appointmentNumber}</div>}
                </div>;
              })}
              {!supplier && !data.reservations.some((row) => (row.shiftDate || row.date) === day.date) && <p className="rounded bg-slate-50 px-2 py-2 text-xs text-slate-500">Belum ada kegiatan</p>}
            </div>
            {(supplier || showAvailable) && <div className="mt-2 max-h-52 space-y-1 overflow-y-auto">
              {day.slots.map((slot) => {
                const picked = choice?.plannedDate === slot.plannedDate && choice?.startTime === slot.startTime;
                const label = `${slot.startTime}–${slot.endTime}${slot.dayOffset ? ' (+1 hari)' : slot.endsNextDay ? ' (lintas hari)' : ''}`;
                return supplier ? <button key={slot.startTime} type="button" disabled={saving} aria-pressed={picked} onClick={() => setSelected({ ...slot, shiftDate: day.date, query, version })} className={`block w-full rounded px-1 py-1 text-xs ${picked ? 'bg-emerald-700 text-white' : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100'}`}>{label}</button>
                  : <div className="rounded bg-emerald-50 px-1 py-1 text-center text-xs text-emerald-900" key={slot.startTime}>{label}</div>;
              })}
            </div>}
          </td>)}</tr></tbody>
        </table>
      </div>
      {choice && <button type="button" disabled={saving} onClick={book} className="rounded-md bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Menyimpan…' : `Konfirmasi ${labelDate(choice.plannedDate)} · ${choice.startTime} WIB`}</button>}
    </>}
  </section>;
}
