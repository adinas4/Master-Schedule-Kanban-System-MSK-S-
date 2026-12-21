import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Activity, AlertTriangle, ArrowLeft, BarChart3, Building2, Calculator,
  CalendarDays, CheckCircle2, ChevronRight, ClipboardCheck, Clock3, Eye, EyeOff, Gauge, HelpCircle,
  Loader2, LogOut, Maximize2, Minimize2, Monitor, Package, Pause, Pencil, PhoneCall, Play, Plus,
  Printer, RefreshCw, Route, Save, ScanLine, ScrollText, Settings2, Siren, Square,
  Trash2, Truck, Tv, UserCircle2, X, XCircle, Zap,
} from 'lucide-react';
import LogisticsSlotPicker from './logistics/LogisticsSlotPicker';
import AndonBoard, { AndonActivityLegend, AndonUrgentMark, AndonVehicle } from './logistics/AndonBoard';
import { andonPartyColors, andonPartyKey, getAndonSchedule, getScheduleConflicts, isAndonNextDay, isAndonUrgent, scheduledTimeLabel } from './logistics/andonSchedule';
import { getAndonExecution, getDockMaintenanceWindows, getLogisticsVehicleRule, getOffShiftWindows, getShiftBreakWindows, logisticsServiceLimit } from './logistics/andonOperations';
import TruckRequestPanel from './logistics/TruckRequestPanel';
import MrpTruckTimetable from './logistics/MrpTruckTimetable';
import WeeklyDockSchedule from './logistics/WeeklyDockSchedule';
import { openDailyCapacityPrint } from './logistics/printDailyCapacityBoard';
import { buildWeekdayBoard } from './logistics/weekdayBoard';
import LogisticsSupplierSelect from './logistics/LogisticsSupplierSelect';
import { CycleInformation } from './logistics/SupplierRoutineSchedule';

const inputClass = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100 disabled:bg-slate-100';
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';
const todayKey = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const WEEKDAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BOARD_WEEKDAYS = [1, 2, 3, 4, 5, 6, 0];
const shortTime = (value) => String(value || '').slice(0, 5) || '-';
const shortDate = (value) => String(value || '').slice(0, 10) || '-';
const gateRegisterStatuses = new Set(['SCHEDULED', 'CONFIRMED', 'IN_TRANSIT', 'LATE', 'URGENT']);
const canRegisterAtGate = (row, date) => shortDate(row.planned_date) === date && gateRegisterStatuses.has(row.status);

const searchHints = {
  planner: 'Kode item, kargo, armada, atau shift',
  trucking: 'Nomor polisi, supplier, customer, atau driver',
  schedule: 'Supplier, customer, appointment, atau dock',
  gate: 'Appointment, nomor polisi, atau antrean',
  operations: 'Nomor antrean, nomor polisi, atau status',
  urgent: 'Appointment, supplier, status, atau alasan',
  capacity: 'Nama dock, shift, atau break',
  kpi: 'Nama supplier atau jenis alert',
  audit: 'Pengguna, aksi, tabel, atau ID',
};

const normalizeSearch = (value) => String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const matchesSearch = (query, ...values) => {
  const tokens = query.trim().split(/\s+/).map(normalizeSearch).filter(Boolean);
  if (!tokens.length) return true;
  const fields = values.map(normalizeSearch);
  return tokens.every((token) => fields.some((value) => value.includes(token)));
};
const matchesTruck = (query, row) => matchesSearch(query, row.plate_number, row.truck_type,
  row.supplier_id, row.supplier_name, row.customer_id, row.customer_name, row.company, row.driver_name,
  row.is_internal ? 'Armada MRP' : '');
const matchesBooking = (query, row) => matchesSearch(query, row.appointment_number, row.supplier_id,
  row.supplier_name, row.customer_id, row.customer_name, row.plate_number, row.planned_date,
  row.status, statusMeta[row.status]?.[0], row.activity_type, `Dock ${row.dock_number || ''}`,
  `Q-${String(row.queue_number ?? '').padStart(3, '0')}`, row.override_reason, row.shift_name,
  row.weekday == null ? '' : WEEKDAY_NAMES[Number(row.weekday)]);
const matchesShift = (query, row) => matchesSearch(query, row.name, row.start_time, row.end_time,
  ...(row.breaks || []).flatMap((item) => [item.label, item.start_time, item.end_time]));

function LogisticsSearch({ label, value, onChange, placeholder }) {
  return <label className="block w-full min-w-0 sm:w-60">
    <span className="sr-only">{label}</span>
    <input type="search" className={`${inputClass} h-9 text-slate-900`} value={value} placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)} />
  </label>;
}
const statusMeta = {
  ROUTINE: ['Rutin', 'bg-slate-100 text-slate-700'],
  REQUESTED: ['Diminta', 'bg-amber-100 text-amber-800'], SCHEDULED: ['Terjadwal', 'bg-blue-100 text-blue-800'], CONFIRMED: ['Dikonfirmasi', 'bg-indigo-100 text-indigo-800'],
  ARRIVED: ['Datang', 'bg-cyan-100 text-cyan-800'], WAITING: ['Menunggu', 'bg-yellow-100 text-yellow-800'], CALLED: ['Dipanggil', 'bg-violet-100 text-violet-800'],
  IN_PROGRESS: ['Proses', 'bg-blue-600 text-white'], COMPLETED: ['Selesai', 'bg-emerald-100 text-emerald-800'], EXITED: ['Keluar', 'bg-slate-200 text-slate-700'],
  LATE: ['Terlambat', 'bg-orange-100 text-orange-800'], URGENT: ['Urgent', 'bg-red-600 text-white'], HOLD: ['Hold', 'bg-fuchsia-100 text-fuchsia-800'],
  CANCELLED: ['Batal', 'bg-slate-200 text-slate-600'], REJECTED: ['Ditolak', 'bg-red-100 text-red-700'], IN_TRANSIT: ['Dalam Perjalanan', 'bg-sky-100 text-sky-800'],
};
const Badge = ({ status, children, className = '' }) => { const meta = statusMeta[status] || [status, 'bg-slate-100 text-slate-700']; return <span className={`inline-flex rounded px-2 py-1 text-[10px] font-bold ${meta[1]} ${className}`}>{children || meta[0]}</span>; };
const Panel = ({ children, className = '' }) => <section className={`rounded-xl border border-slate-200 bg-white shadow-sm ${className}`}>{children}</section>;
const Field = ({ label, children, hint }) => <label className="block space-y-1"><span className="text-xs font-semibold text-slate-600">{label}</span>{children}{hint && <span className="block text-[10px] text-slate-400">{hint}</span>}</label>;
const Empty = ({ children }) => <div className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">{children}</div>;
function Modal({ title, children, onClose, locked, width = 'max-w-6xl' }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.focus();
    return () => { if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus(); };
  }, []);
  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === 'Escape' && !locked) onClose();
      if (event.key !== 'Tab') return;
      const focusable = [...(dialogRef.current?.querySelectorAll('button, input, select, textarea, a[href]') || [])]
        .filter((element) => !element.disabled && element.tabIndex >= 0 && element.getClientRects().length);
      const first = focusable[0];
      const last = focusable.at(-1);
      const active = document.activeElement;
      if (!first || active === dialogRef.current || !dialogRef.current?.contains(active)
        || (event.shiftKey ? active === first : active === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [locked, onClose]);
  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-2 sm:p-4">
    <div ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className={`max-h-[94dvh] w-full ${width} overflow-y-auto overscroll-contain rounded-xl bg-white shadow-2xl outline-none`}>
      <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-4 py-3 sm:px-6">
        <h3 id={titleId} className="font-bold text-slate-900">{title}</h3>
        <button type="button" aria-label="Tutup dialog jadwal" onClick={onClose} disabled={locked} className="rounded p-2 hover:bg-slate-100 disabled:opacity-50"><X size={18} /></button>
      </div>
      {children}
    </div>
  </div>;
}

const NAV = [
  ['planner', 'Planner', Calculator], ['supplier', 'Supplier', Building2], ['trucking', 'Trucking', Truck], ['schedule', 'Jadwal', CalendarDays],
  ['gate', 'Gate', ScanLine], ['operations', 'Operasi', Gauge], ['urgent', 'Urgent', Siren], ['capacity', 'Kapasitas', Settings2],
  ['kpi', 'KPI', BarChart3], ['audit', 'Audit', ScrollText],
];
const DEMO_SHIFT = { id: 'demo-shift', name: 'Shift 1', start_time: '07:00', end_time: '16:00', active: true, breaks: [{ label: 'Istirahat', start_time: '12:00', end_time: '13:00' }] };
const DEMO_DOCKS = Array.from({ length: 4 }, (_, index) => ({ id: `demo-dock-${index + 1}`, dock_number: index + 1, name: `Dock ${index + 1}`, activity_type: 'both', active: true, max_time_minutes: 60, capacity: 1 }));

export default function TabLogisticsConcept({ apiFetch, masterVendors = [], masterItems = [], user, canManageMaster, canEditSchedules, showToastMessage, navigationTarget, onViewChange, onOpenHelp }) {
  const isSupplier = String(user?.role || '').toLowerCase() === 'supplier';
  const canOperate = !isSupplier && Boolean(canEditSchedules || user?.role === 'admin');
  const [view, setView] = useState(isSupplier ? 'supplier' : 'planner');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [config, setConfig] = useState({});
  const [docks, setDocks] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [trucks, setTrucks] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [scheduleMasters, setScheduleMasters] = useState([]);
  const [operations, setOperations] = useState([]);
  const [andon, setAndon] = useState(null);
  const [kpi, setKpi] = useState(null);
  const [kpiMode, setKpiMode] = useState('monthly');
  const [auditRows, setAuditRows] = useState([]);
  const [date, setDate] = useState(todayKey);
  const [showSchedule, setShowSchedule] = useState(false);
  const [showAndon, setShowAndon] = useState(false);
  const [searches, setSearches] = useState({});
  const [now, setNow] = useState(new Date());
  const loadVersion = useRef(0);
  const appliedLoadVersion = useRef(0);
  const scheduleColors = useMemo(() => andonPartyColors([...appointments, ...scheduleMasters, ...operations]),
    [appointments, scheduleMasters, operations]);

  const vendors = useMemo(() => {
    const rows = (masterVendors || []).filter((row) => row?.id && String(row.type || '').toLowerCase() !== 'customer');
    if (isSupplier && user?.supplierId && !rows.some((row) => String(row.id) === String(user.supplierId))) rows.unshift({ id: user.supplierId, name: user.username || user.supplierId });
    return rows;
  }, [isSupplier, masterVendors, user?.supplierId, user?.username]);

  const load = useCallback(async (silent = false) => {
    const version = ++loadVersion.current;
    if (!silent) setLoading(true);
    setError('');
    try {
      const [cfg, dockRows, shiftRows, truckRows, masterRows, apptRows, opRows, customerRows] = await Promise.all([
        apiFetch('/api/logistics/config'), apiFetch('/api/logistics/docks'), apiFetch('/api/logistics/shifts'),
        apiFetch('/api/logistics/trucks'), apiFetch('/api/logistics/schedule-masters'),
        apiFetch('/api/logistics/appointments'), apiFetch('/api/logistics/operations'),
        isSupplier ? [] : apiFetch('/api/logistics/customers'),
      ]);
      if (version < appliedLoadVersion.current) return;
      appliedLoadVersion.current = version;
      setConfig(cfg || {}); setDocks(dockRows || []); setShifts(shiftRows || []); setTrucks(truckRows || []); setScheduleMasters(masterRows || []); setAppointments(apptRows || []); setOperations(opRows || []);
      setCustomers(customerRows || []);
    } catch (loadError) {
      if (version >= appliedLoadVersion.current) setError(loadError?.message || 'Gagal memuat LogiOps.');
    }
    finally { setLoading(false); }
  }, [apiFetch, isSupplier]);

  const loadInsights = useCallback(async () => {
    try {
      const dateFrom = kpiMode === 'daily' ? date : `${date.slice(0, 7)}-01`;
      const [andonData, kpiData] = await Promise.all([
        apiFetch(`/api/logistics/andon?date=${date}`), apiFetch(`/api/logistics/kpi?dateFrom=${dateFrom}&dateTo=${date}`),
      ]);
      setAndon(andonData); setKpi(kpiData);
      if (user?.role === 'admin') {
        const logs = await apiFetch('/api/audit-logs?q=logistics&limit=100');
        setAuditRows(Array.isArray(logs) ? logs : logs?.rows || []);
      }
    } catch (insightError) { setError(insightError?.message || 'Gagal memuat KPI/Andon.'); }
  }, [apiFetch, date, kpiMode, user?.role]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { loadInsights(); }, [loadInsights]);
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => { onViewChange?.(showAndon ? 'andon' : view); }, [onViewChange, showAndon, view]);
  useEffect(() => {
    const target = navigationTarget?.view;
    if (!target) return;
    if (target === 'andon' && !isSupplier) {
      setShowAndon(true);
      return;
    }
    const allowed = NAV.some(([key]) => key === target) && (!isSupplier || ['supplier', 'trucking', 'schedule', 'kpi'].includes(target));
    if (allowed) {
      setShowAndon(false);
      setView(target);
    }
  }, [isSupplier, navigationTarget]);
  useEffect(() => {
    if (!['operations', 'gate'].includes(view) && !showAndon) return undefined;
    const timer = setInterval(() => { load(true); loadInsights(); }, 5000);
    return () => clearInterval(timer);
  }, [load, loadInsights, showAndon, view]);
  useEffect(() => {
    if (view === 'gate' && date !== todayKey()) setDate(todayKey());
  }, [date, view]);
  useEffect(() => {
    if (isSupplier || !canOperate || !['schedule', 'gate'].includes(view)) return undefined;
    let active = true;
    apiFetch('/api/logistics/schedule-masters/materialize', { method: 'POST', body: { date } })
      .then(() => { if (active) load(true); })
      .catch((materializeError) => { if (active) setError(materializeError?.message || 'Gagal menyiapkan jadwal master harian.'); });
    return () => { active = false; };
  }, [apiFetch, canOperate, date, isSupplier, load, view]);

  const run = async (key, callback, message) => {
    setBusy(key); setError('');
    try { const result = await callback(); if (message) showToastMessage?.(message, '', null, 'success'); return result; }
    catch (actionError) { setError(actionError?.message || 'Proses gagal.'); return null; }
    finally { setBusy(''); }
  };
  const refresh = async () => Promise.all([load(view === 'schedule'), loadInsights()]);
  const applyAndonOperation = (record, appointment) => {
    // A poll started before the write must not replace the confirmed operation.
    appliedLoadVersion.current = ++loadVersion.current;
    setOperations((current) => {
      const existing = current.find((row) => String(row.id) === String(record.id));
      const operation = {
        ...appointment,
        ...existing,
        ...record,
        planned_plate_number: existing?.planned_plate_number ?? appointment?.plate_number,
        plate_number: record.actual_plate_number || existing?.plate_number || appointment?.plate_number,
      };
      return existing ? current.map((row) => row === existing ? operation : row) : [operation, ...current];
    });
    if (record.appointment_id != null) {
      setAppointments((current) => current.map((row) => String(row.id) === String(record.appointment_id)
        ? { ...row, status: record.status } : row));
    }
    void load(true);
    void loadInsights();
  };

  if (loading) return <div className="flex min-h-[480px] items-center justify-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={18} /> Memuat LogiOps Planner...</div>;

  const search = searches[view] || '';
  const searchControl = searchHints[view] && (
    <LogisticsSearch label={`Cari ${NAV.find(([key]) => key === view)?.[1] || 'Logistik'}`} value={search}
      placeholder={searchHints[view]} onChange={(value) => setSearches((current) => ({ ...current, [view]: value }))} />
  );
  const common = { search, searchControl, apiFetch, vendors, customers, masterItems, docks, shifts, trucks, scheduleMasters, appointments, operations, config, date, setDate, canOperate, canManageMaster, busy, run, refresh, now, andon, kpi, auditRows, setShowSchedule, load, loadInsights, isSupplier, user, onOpenHelp, scheduleColors };
  return (
    <div className="-mx-1 min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 shadow-sm">
      <header className="sticky top-0 z-30 border-b bg-white/95 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5"><span className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 text-white shadow-sm"><Truck size={19} /></span><div><div className="flex items-center gap-2"><h2 className="text-sm font-black tracking-tight">LogiOps Planner</h2></div><p className="text-[11px] text-slate-500">Loading & Unloading Operational Control · Monitoring Supplier</p></div></div>
          <div className="flex items-center gap-2"><div className="hidden items-center gap-2 rounded-md border bg-slate-50 px-3 py-2 text-xs sm:flex"><UserCircle2 size={15} className="text-slate-400" /><strong>{user?.username}</strong><span className="text-slate-400">({user?.role})</span></div><button type="button" onClick={refresh} className={`${btn} border bg-white`}><RefreshCw size={14} /> Refresh</button><a href="/dashboard" className={`${btn} border bg-white`}><ArrowLeft size={14} /> Dashboard</a></div>
        </div>
        <nav className="flex overflow-x-auto px-3">
          {NAV.filter(([key]) => !isSupplier || ['supplier', 'trucking', 'schedule', 'kpi'].includes(key)).map(([key, label, icon]) => <button key={key} type="button" onClick={() => { setShowAndon(false); setView(key); }} className={`flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold ${view === key && !showAndon ? 'border-amber-500 text-slate-950' : 'border-transparent text-slate-500 hover:text-slate-900'}`}>{React.createElement(icon, { size: 15 })}{label}</button>)}
          {!isSupplier && <button type="button" onClick={() => setShowAndon(true)} className="ml-auto flex shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-900"><Tv size={15} />Andon TV</button>}
        </nav>
      </header>
      <main className="min-h-[620px] p-4 sm:p-6">
        {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}
        {view === 'planner' && <PlannerModule {...common} />}
        {view === 'supplier' && <SupplierModule {...common} />}
        {view === 'trucking' && <TruckingModule {...common} />}
        {view === 'schedule' && <ScheduleModule {...common} />}
        {view === 'gate' && <div className="space-y-4"><GateModule {...common} />{canOperate && <GateWalkIn {...common} />}</div>}
        {view === 'operations' && <OperationsModule {...common} />}
        {view === 'urgent' && <UrgentModule {...common} />}
        {view === 'capacity' && <CapacityModule {...common} />}
        {view === 'kpi' && <KpiModule {...common} mode={kpiMode} setMode={setKpiMode} />}
        {view === 'audit' && <AuditModule {...common} />}
      </main>
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t bg-white px-4 py-3 text-[11px] text-slate-500"><span className="flex items-center gap-1.5"><Truck size={13} className="text-amber-600" /><strong className="text-slate-700">LogiOps Planner</strong> — konsep LOGITRUCK, data monitoring-supplier</span><span>Modul resmi · role dan audit existing</span></footer>
      {showSchedule && <ScheduleDialog {...common} submitError={error} specialMode={showSchedule === 'special'} editMaster={typeof showSchedule === 'object' ? showSchedule.master : null} onClose={() => { setError(''); setShowSchedule(false); }} />}
      {showAndon && <AndonScreen {...common} applyOperation={applyAndonOperation} onClose={() => setShowAndon(false)} />}
    </div>
  );
}

function Title({ icon, title, subtitle, searchControl, actions }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="min-w-0 flex-1 basis-64">
        <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
          {React.createElement(icon, { size: 20, className: 'shrink-0 text-amber-600' })}{title}
        </h3>
        <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
      </div>
      {(searchControl || actions) && (
        <div className="flex w-full min-w-0 flex-wrap items-end gap-2 sm:w-auto sm:justify-end">
          {searchControl}
          {actions}
        </div>
      )}
    </div>
  );
}

function PlannerModule({ search, searchControl, masterItems, trucks, docks, shifts, config }) {
  const [tab, setTab] = useState('cargo');
  const [cargo, setCargo] = useState([{ id: 1, item: masterItems?.[0]?.code || '', name: masterItems?.[0]?.name || 'Material', qty: 1, length: 100, width: 80, height: 60, weight: 100 }]);
  const [selectedTrucks, setSelectedTrucks] = useState([]);
  const [notes, setNotes] = useState('');
  const [plan, setPlan] = useState(null);
  const visibleCargo = cargo.map((row, index) => ({ row, index }))
    .filter(({ row }) => matchesSearch(search, row.item, row.name));
  const visibleFleet = trucks.filter((row) => matchesTruck(search, row));
  const totalWeight = cargo.reduce((sum, row) => sum + (Number(row.weight || 0) * Number(row.qty || 0)), 0);
  const totalVolume = cargo.reduce((sum, row) => sum + ((Number(row.length || 0) * Number(row.width || 0) * Number(row.height || 0) * Number(row.qty || 0)) / 1_000_000), 0);
  const addCargo = () => setCargo((rows) => [...rows, { id: Date.now(), item: '', name: '', qty: 1, length: 0, width: 0, height: 0, weight: 0 }]);
  const updateCargo = (id, key, value) => setCargo((rows) => rows.map((row) => row.id === id ? { ...row, [key]: value } : row));
  const generate = () => {
    const chosen = trucks.filter((row) => selectedTrucks.includes(String(row.id)));
    setPlan({ chosen, steps: cargo.map((row, index) => ({ ...row, truck: chosen[index % Math.max(1, chosen.length)] })), totalWeight, totalVolume, notes });
  };
  return <div className="grid gap-5 lg:grid-cols-2"><div className="space-y-4"><Title searchControl={searchControl} icon={Calculator} title="Planner" subtitle="Susun kargo, fleet, dan batas gudang sebelum membuat jadwal bongkar-muat." /><Panel><div className="grid grid-cols-4 border-b bg-slate-50 text-center text-xs"><div className="p-3"><strong>{cargo.length}</strong><br /><span className="text-slate-500">Item</span></div><div className="p-3"><strong>{totalWeight.toLocaleString('id-ID')} kg</strong><br /><span className="text-slate-500">Berat</span></div><div className="p-3"><strong>{totalVolume.toFixed(2)} m³</strong><br /><span className="text-slate-500">Volume</span></div><div className="p-3"><strong>{selectedTrucks.length}</strong><br /><span className="text-slate-500">Fleet</span></div></div><div className="p-4"><div className="grid grid-cols-3 rounded-lg bg-slate-100 p-1 text-xs font-semibold">{[['cargo','Kargo'],['fleet','Fleet'],['warehouse','Gudang']].map(([key,label]) => <button key={key} onClick={() => setTab(key)} className={`rounded-md px-3 py-2 ${tab === key ? 'bg-white shadow-sm' : 'text-slate-500'}`}>{label}</button>)}</div>
  {tab === 'cargo' && <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">{visibleCargo.map(({ row, index }) => <div key={row.id} className="rounded-lg border p-3"><div className="mb-2 flex justify-between"><strong className="text-xs">Kargo #{index + 1}</strong><button onClick={() => setCargo((rows) => rows.filter((item) => item.id !== row.id))} className="text-red-500"><Trash2 size={14} /></button></div><div className="grid gap-2 sm:grid-cols-2"><input className={inputClass} placeholder="Kode item" value={row.item} onChange={(e) => updateCargo(row.id,'item',e.target.value)} /><input className={inputClass} placeholder="Nama kargo" value={row.name} onChange={(e) => updateCargo(row.id,'name',e.target.value)} /></div><div className="mt-2 grid grid-cols-5 gap-2">{[['qty','Qty'],['length','P cm'],['width','L cm'],['height','T cm'],['weight','Kg/unit']].map(([key,label]) => <Field key={key} label={label}><input type="number" className={inputClass} value={row[key]} onChange={(e) => updateCargo(row.id,key,e.target.value)} /></Field>)}</div></div>)}<button onClick={addCargo} className={`${btn} w-full border border-dashed`}><Plus size={14} /> Tambah Kargo</button></div>}
  {tab === 'fleet' && <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">{visibleFleet.length === 0 ? <Empty>Tidak ada armada yang cocok.</Empty> : visibleFleet.map((row) => <label key={row.id} className={`flex cursor-pointer items-center gap-3 rounded-lg border p-3 ${selectedTrucks.includes(String(row.id)) ? 'border-amber-500 bg-amber-50' : ''}`}><input type="checkbox" checked={selectedTrucks.includes(String(row.id))} onChange={(e) => setSelectedTrucks((old) => e.target.checked ? [...old,String(row.id)] : old.filter((id) => id !== String(row.id)))} /><Truck size={18} className="text-amber-600" /><div><div className="text-sm font-bold">{row.plate_number} · {row.truck_type}</div><div className="text-xs text-slate-500">{row.supplier_name || row.company || '-'} · kapasitas {row.capacity_kg || '-'} kg</div></div></label>)}</div>}
  {tab === 'warehouse' && <div className="mt-4 space-y-3"><div className="grid grid-cols-2 gap-3"><Stat label="Dock aktif" value={docks.filter((row) => row.active).length} /><Stat label="Shift aktif" value={shifts.filter((row) => row.active).length} /><Stat label="Interval slot" value={`${config.slot_interval_minutes || 15} menit`} /><Stat label="Buffer truck" value={`${config.buffer_between_trucks_minutes || 15} menit`} /></div>{shifts.filter((row) => matchesShift(search, row)).map((row) => <div key={row.id} className="rounded-lg border p-3 text-sm"><strong>{row.name}</strong><span className="float-right font-mono">{shortTime(row.start_time)}–{shortTime(row.end_time)}</span><div className="mt-1 text-xs text-slate-500">{(row.breaks || []).map((item) => `${item.label} ${shortTime(item.start_time)}–${shortTime(item.end_time)}`).join(', ') || 'Tanpa break'}</div></div>)}</div>}
  <Field label="Catatan tambahan"><textarea className={`${inputClass} mt-4 min-h-16`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Prioritas, material khusus, batas waktu driver..." /></Field><button onClick={generate} disabled={!cargo.length || !selectedTrucks.length} className={`${btn} mt-4 w-full bg-amber-500 py-3 text-white hover:bg-amber-600`}><ClipboardCheck size={17} /> Generate Rencana Logistik</button></div></Panel></div>
  <Panel className="min-h-[610px]"><div className="flex items-center gap-2 border-b px-4 py-3"><ClipboardCheck size={17} className="text-amber-600" /><strong className="text-sm">Rencana Bongkar-Muat</strong></div><div className="p-5">{!plan ? <div className="flex min-h-[500px] flex-col items-center justify-center text-center"><span className="mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-50"><Calculator size={28} className="text-amber-500" /></span><h4 className="font-bold">Rencana belum dibuat</h4><p className="mt-1 max-w-sm text-sm text-slate-500">Isi kargo, pilih armada, cek batas gudang, lalu generate rencana.</p></div> : <div className="space-y-4"><div className="rounded-xl bg-slate-950 p-4 text-white"><div className="text-xs uppercase text-amber-400">Ringkasan muatan</div><div className="mt-1 text-xl font-black">{plan.totalWeight.toLocaleString('id-ID')} kg · {plan.totalVolume.toFixed(2)} m³</div></div>{plan.steps.map((row,index) => <div key={row.id} className="rounded-lg border p-4"><div className="flex justify-between"><strong>Langkah {index + 1}: {row.name || row.item}</strong><Badge className="bg-blue-100 text-blue-700">{row.qty} unit</Badge></div><div className="mt-2 text-sm text-slate-600"><Truck size={14} className="mr-1 inline text-amber-600" />{row.truck ? `${row.truck.plate_number} · ${row.truck.truck_type}` : 'Armada belum dipilih'}</div><div className="mt-1 text-xs text-slate-500">Arahkan ke dock tersedia; lakukan validasi slot pada menu Jadwal.</div></div>)}</div>}</div></Panel></div>;
}

function Stat({ label, value }) { return <div className="rounded-lg border bg-slate-50 p-3"><div className="text-xs text-slate-500">{label}</div><div className="mt-1 font-black text-slate-900">{value}</div></div>; }

function SupplierModule({ apiFetch, vendors, isSupplier, user, run, busy }) {
  const [selected, setSelected] = useState(user?.supplierId || vendors[0]?.id || '');
  const [form, setForm] = useState({ orderDate: todayKey(), orderTime: '10:00', orderRit: 1, cycle: '' });
  const [result, setResult] = useState(null);
  const selectedValue = selected || vendors[0]?.id || '';
  const vendor = vendors.find((row) => String(row.id) === String(selectedValue));
  const preview = async () => { const data = await run('cycle', () => apiFetch('/api/logistics/cycle/preview', { method: 'POST', body: { supplierId: selectedValue || undefined, ...form, orderRit: Number(form.orderRit) } })); if (data) setResult(data); };
  return <div className="space-y-4"><Title icon={Building2} title="Supplier" subtitle="Master supplier existing tetap menjadi sumber cycle, rit, dan jam delivery." searchControl={<div className="w-full sm:w-64"><LogisticsSupplierSelect label="Pilih Supplier" vendors={vendors} value={selectedValue} disabled={isSupplier} onChange={setSelected} /></div>} /><div className="grid gap-4 lg:grid-cols-3"><Panel className="p-4"><div className="rounded-lg bg-slate-950 p-4 text-white"><div className="text-[10px] uppercase text-slate-400">Cycle master</div><div className="mt-1 text-2xl font-black text-amber-400">{vendor?.cycle || '-'}</div><div className="mt-2 text-xs text-slate-300">Rit {vendor?.rit || '-'} · Delivery {vendor?.delivery_time || '-'}</div></div><div className="mt-4 space-y-2">{(vendor?.delivery_schedule || []).map((row,index) => <div key={index} className="flex justify-between rounded-lg border px-3 py-2 text-sm"><span>Rit <strong>{row.rit}</strong></span><span className="font-mono">{row.time} · {row.cycle}</span></div>)}</div></Panel><Panel className="p-4 lg:col-span-2"><h4 className="flex items-center gap-2 font-bold"><Route size={17} className="text-amber-600" /> Simulator Cycle X-Y-Z</h4><p className="mt-1 text-xs text-slate-500">X hari, Y pengiriman per hari, Z selang urutan slot.</p><div className="mt-4 grid gap-3 sm:grid-cols-4"><Field label="Tanggal order"><input type="date" className={inputClass} value={form.orderDate} onChange={(e) => setForm({...form,orderDate:e.target.value})} /></Field><Field label="Jam order"><input type="time" className={inputClass} value={form.orderTime} onChange={(e) => setForm({...form,orderTime:e.target.value})} /></Field><Field label="Rit"><input type="number" min="1" className={inputClass} value={form.orderRit} onChange={(e) => setForm({...form,orderRit:e.target.value})} /></Field><Field label="Cycle" hint="Kosong = master"><input className={inputClass} placeholder="1-2-1" value={form.cycle} onChange={(e) => setForm({...form,cycle:e.target.value})} /></Field></div><button onClick={preview} disabled={!selectedValue || busy === 'cycle'} className={`${btn} mt-4 bg-amber-500 text-white`}><Zap size={15} /> Hitung Kedatangan</button>{result && <div className="mt-5 grid gap-3 sm:grid-cols-4"><Stat label="Order" value={`${result.result?.order?.date} ${result.result?.order?.time}`} /><Stat label="Tiba" value={`${result.result?.arrival?.date} ${result.result?.arrival?.time}`} /><Stat label="Cycle" value={result.result?.cycle?.code} /><Stat label="Selang slot" value={result.result?.slotsAdvanced} /></div>}</Panel></div></div>;
}

function TruckingModule({ search, searchControl, vendors, customers, trucks, apiFetch, run, busy, load, isSupplier, user, canOperate, canManageMaster }) {
  const [activity, setActivity] = useState('unloading');
  const [form, setForm] = useState({ supplierId: '', customerId: '', plateNumber: '', truckType: 'Wingbox', capacityKg: '', driverName: '', driverPhone: '' });
  const loading = !isSupplier && activity === 'loading';
  const partyId = loading ? form.customerId : (isSupplier ? user?.supplierId : form.supplierId) || vendors[0]?.id || '';
  const visibleTrucks = trucks.filter((row) => !row.is_internal && Boolean(row.customer_id) === loading && matchesTruck(search, row));
  const mrpTrucks = loading ? trucks.filter((row) => row.is_internal && matchesTruck(search, row)) : [];
  const supplierGroups = new Map();
  if (!loading) {
    for (const row of visibleTrucks) {
      const id = row.supplier_id || '';
      if (!supplierGroups.has(id)) {
        supplierGroups.set(id, { id, name: row.supplier_name || id || 'Tanpa supplier', trucks: [] });
      }
      supplierGroups.get(id).trucks.push(row);
    }
  }
  const sortedSuppliers = [...supplierGroups.values()].sort((left, right) => {
    if (!left.id || !right.id) return Number(!left.id) - Number(!right.id);
    return left.name.localeCompare(right.name, 'id');
  });
  const groups = loading
    ? (mrpTrucks.length ? [{ id: 'mrp-fleet', name: 'Armada MRP', trucks: mrpTrucks }] : [])
    : sortedSuppliers;
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const save = async () => {
    const body = {
      ...form, capacityKg: form.capacityKg ? Number(form.capacityKg) : null,
      customerId: loading ? partyId : null, supplierId: loading ? null : partyId,
    };
    const data = await run('truck', () => apiFetch('/api/logistics/trucks', { method: 'POST', body }), 'Armada disimpan.');
    if (data) {
      setForm((current) => ({ ...current, plateNumber: '', driverName: '', driverPhone: '' }));
      await load(true);
    }
  };
  const renderTruck = (row) => {
    return <div key={row.id} className="flex flex-wrap items-center gap-3 p-4">
      <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50"><Truck size={20} className="text-amber-600" /></span>
      <div className="min-w-0 flex-1">
        <div className="font-black text-slate-900">{row.plate_number}{row.fleet_code && <span className="ml-2 text-xs font-semibold text-slate-500">{row.fleet_code}</span>}</div>
        <div className="text-xs text-slate-500">{[row.truck_type, row.customer_name || row.supplier_name || row.company, row.capacity_kg != null ? `${row.capacity_kg} kg` : null].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="text-right text-xs">
        <div className="font-semibold">{row.driver_name || 'Driver belum diisi'}</div>
        <div className="text-slate-500">{row.driver_phone || '-'}</div>
      </div>
      <Badge className={row.status === 'available' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}>{row.status}</Badge>
    </div>;
  };

  return <div className="space-y-4">
    <Title searchControl={searchControl} icon={Truck} title="Trucking" subtitle="Master armada, kapasitas kendaraan, dan data driver." actions={
      <div className="flex flex-wrap items-end gap-2">
        {!isSupplier && <Field label="Aktivitas armada"><select className={inputClass} value={activity} onChange={(event) => setActivity(event.target.value)}>
          <option value="unloading">Unloading</option><option value="loading">Loading</option>
        </select></Field>}
        <button onClick={() => document.getElementById('truck-form')?.scrollIntoView({ behavior: 'smooth' })} className={`${btn} bg-amber-500 text-white`}><Plus size={14} /> Tambah Truck</button>
      </div>
    } />
    {!isSupplier && (canOperate || canManageMaster) && <div hidden={loading}>
      <TruckRequestPanel vendors={vendors} apiFetch={apiFetch} run={run} busy={busy} />
    </div>}
    <div className="grid gap-4 lg:grid-cols-3">
      <Panel className="overflow-hidden lg:col-span-2">
        <div className="divide-y">
          {!groups.length && !visibleTrucks.length && <div className="p-4"><Empty>{search.trim() ? 'Tidak ada armada yang cocok.' : loading ? 'Belum ada armada Loading.' : 'Belum ada armada Supplier.'}</Empty></div>}
          {groups.map(({ id, name, trucks: groupTrucks }) => (
            <details key={id} open={search.trim() ? true : undefined} className="group/fleet">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-500 [&::-webkit-details-marker]:hidden">
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-slate-500 transition-transform group-open/fleet:rotate-90" />
                <span className="min-w-0 flex-1 break-words text-sm font-semibold text-slate-900">{name}</span>
                <Badge className="shrink-0 bg-slate-100 text-slate-700">{groupTrucks.length} kendaraan</Badge>
              </summary>
              <div className="divide-y border-t border-slate-100 bg-slate-50/40">{groupTrucks.map(renderTruck)}</div>
            </details>
          ))}
          {loading && visibleTrucks.length > 0 && <section>
            <h4 className="px-4 py-3 text-sm font-semibold text-slate-900">Armada Customer</h4>
            <div className="divide-y border-t border-slate-100">{visibleTrucks.map(renderTruck)}</div>
          </section>}
        </div>
      </Panel>
      <Panel className="space-y-3 p-4">
        <h4 id="truck-form" className="font-bold">{loading ? 'Tambah Armada Customer' : 'Tambah Armada'}</h4>
        <LogisticsSupplierSelect label={loading ? 'Customer' : 'Supplier master armada'} vendors={loading ? customers : vendors} value={partyId} disabled={isSupplier} onChange={(value) => update(loading ? 'customerId' : 'supplierId', value)} />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Nomor Polisi"><input className={inputClass} value={form.plateNumber} onChange={(event) => update('plateNumber', event.target.value)} /></Field>
          <Field label="Jenis"><input className={inputClass} value={form.truckType} onChange={(event) => update('truckType', event.target.value)} /></Field>
        </div>
        <Field label="Kapasitas kg"><input type="number" className={inputClass} value={form.capacityKg} onChange={(event) => update('capacityKg', event.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Driver"><input className={inputClass} value={form.driverName} onChange={(event) => update('driverName', event.target.value)} /></Field>
          <Field label="Telepon"><input className={inputClass} value={form.driverPhone} onChange={(event) => update('driverPhone', event.target.value)} /></Field>
        </div>
        <button onClick={save} disabled={!form.plateNumber.trim() || !form.truckType.trim() || !partyId || busy === 'truck'} className={`${btn} w-full bg-amber-500 text-white`}><Save size={14} /> Simpan Armada</button>
      </Panel>
    </div>
  </div>;
}

function ScheduleModule({ search, searchControl, appointments, operations, scheduleMasters, docks, shifts, config, setDate, setShowSchedule, refresh, isSupplier, user, apiFetch, run, busy, load, now, scheduleColors }) {
  const [shiftId, setShiftId] = useState('');
  const [conflictOnly, setConflictOnly] = useState(false);
  const [nextDayOnly, setNextDayOnly] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [showMasterList, setShowMasterList] = useState(false);
  const [showWeekly, setShowWeekly] = useState(false);
  const [showMrpTimetable, setShowMrpTimetable] = useState(false);
  const [printError, setPrintError] = useState('');
  const [boardWeekday, setBoardWeekday] = useState(null);
  const today = todayKey();
  const todayWeekday = weekdayOf(today);
  const selectedWeekday = boardWeekday ?? todayWeekday;
  const showAllDays = selectedWeekday === 'all';
  const [hour, minute] = andonClock.format(now).split(':').map(Number);
  const shiftOptions = shifts.length ? shifts.filter((row) => row.active && !row.is_legacy_break) : [DEMO_SHIFT];
  const dockOptions = docks.length ? docks : DEMO_DOCKS;
  const resolvedShiftId = shiftId || String(shiftOptions[0]?.id || '');
  const shift = shiftOptions.find((row) => String(row.id) === String(resolvedShiftId)) || shiftOptions[0];
  const ritOneNote = !isSupplier && /^shift\s*2$/i.test(shift?.name?.trim())
    ? `Untuk delivery Rit 1 Senin, siapkan Loading menjelang akhir Shift 2 Jumat, yang berakhir Sabtu pukul ${shortTime(shift.end_time)} WIB. Alternatifnya, gunakan Jadwal Khusus Sabtu sekitar 14:00 WIB sesuai slot dock.`
    : '';
  const boards = (showAllDays ? BOARD_WEEKDAYS : [selectedWeekday]).map((weekday) => ({
    weekday,
    ...buildWeekdayBoard({ today, weekday, shift, docks, masters: scheduleMasters, appointments, holidays: config.holidays }),
  }));
  const operationsByAppointment = new Map(operations.map((row) => [String(row.appointment_id), row]));
  const filteredBoards = boards.map((item) => {
    const schedule = getAndonSchedule(item.rows, item.date, shift);
    const showExecution = item.isToday || schedule.items.some(({ row }) => operationsByAppointment.has(String(row.id)));
    const conflicts = getScheduleConflicts(schedule.items, dockOptions);
    const legendFiltered = conflictOnly || nextDayOnly;
    const items = schedule.items.map((entry) => attachAndonExecution(entry, operationsByAppointment, now, item.date, dockOptions, config))
      .filter(({ row, execution }) => (legendFiltered && isAndonUrgent(row, execution)) || (
        matchesBooking(search, row)
        && (!conflictOnly || conflicts.has(String(row.id)))
        && (!nextDayOnly || isAndonNextDay(row, item.date))
      ));
    return {
      ...item,
      ...schedule,
      showExecution,
      breaks: [...getShiftBreakWindows(shift, schedule.startMinute, schedule.endMinute),
        ...getDockMaintenanceWindows(config, item.date, schedule.startMinute, schedule.endMinute)],
      conflicts,
      items,
      rows: legendFiltered ? items.map(({ row }) => row) : item.rows.filter((row) => matchesBooking(search, row)),
    };
  });
  const filteredMasters = scheduleMasters.filter((row) => matchesBooking(search, row));
  const board = showAllDays ? filteredBoards.find((item) => item.isToday) : filteredBoards[0];
  const rows = filteredBoards.flatMap((item) => item.rows);
  const visibleParties = [...new Map(rows.filter((row) => row.supplier_name)
    .map((row) => [row.customer_id ? `customer:${row.customer_id}` : row.supplier_id || row.supplier_name, row])).values()];
  const openSchedule = (mode) => { setDate(board.date); setShowSchedule(mode); };
  const printBoard = (item) => {
    const opened = openDailyCapacityPrint({ docks, appointments: item.rows, shift, date: item.date, scheduleColors,
      weekdayLabel: WEEKDAY_NAMES[item.weekday], isToday: item.isToday, statusLabels: statusMeta, operationalNote: ritOneNote });
    setPrintError(opened ? '' : 'Izinkan pop-up untuk membuka pratinjau cetak.');
  };
  const canPrint = !isSupplier && Boolean(shift) && docks.some((row) => row.active);
  const canManageMaster = ['admin', 'ppic'].includes(String(user?.role || '').toLowerCase());
  const deactivateMaster = async (master) => { const reason = String(window.prompt('Alasan menonaktifkan jadwal master:') || '').trim(); if (!reason) return; const result = await run(`master-off-${master.id}`, () => apiFetch(`/api/logistics/schedule-masters/${master.id}`, { method:'PUT', body:{active:false,changeReason:reason} }), 'Jadwal master dinonaktifkan.'); if (result) await load(); };
  return <div className="space-y-4"><Title searchControl={searchControl} icon={CalendarDays} title="Jadwal Bongkar-Muat" subtitle={`${rows.length} kegiatan pada ${dockOptions.filter((row) => row.active).length} dock. Master adalah pola satu minggu dan berulang setiap minggu.`} actions={<div className="flex flex-wrap gap-2"><button aria-label="Refresh jadwal" onClick={refresh} className={`${btn} border bg-white`}><RefreshCw size={14} /></button><button onClick={() => openSchedule(true)} className={`${btn} bg-amber-500 text-white`}><Plus size={14} />{isSupplier ? 'Ajukan Jadwal Khusus' : 'Tambah Jadwal'}</button></div>} />
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800"><span className="min-w-0 flex-1"><strong>Jadwal master tetap.</strong> Sabtu, Minggu, dan hari libur tidak dibuat otomatis, tetapi dapat ditambahkan sebagai jadwal khusus.</span>{!isSupplier && <button type="button" onClick={() => openSchedule('special')} className={`${btn} border border-fuchsia-200 bg-white px-2 py-1 text-xs text-fuchsia-700`}><Plus size={13}/>Jadwal Khusus</button>}</div>
    <Panel className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-slate-50 px-4 py-3">
        <div className="flex items-center gap-2">
          <BarChart3 size={19} className="text-amber-600" />
          <h3 className="font-bold">Visual Capacity Board</h3>
          {(!docks.length || !shifts.length) && <Badge className="bg-slate-900 text-white">Simulasi</Badge>}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Hari jadwal"><select aria-label="Hari jadwal" className={inputClass} value={selectedWeekday} onChange={(event) => setBoardWeekday(event.target.value === 'all' ? 'all' : Number(event.target.value))}>
            <option value="all">Semua Hari</option>
            {BOARD_WEEKDAYS.map((weekday) => <option key={weekday} value={weekday}>{WEEKDAY_NAMES[weekday]}{weekday === todayWeekday ? ' · Hari ini' : ''}</option>)}
          </select></Field>
          <Field label="Shift board"><select aria-label="Shift board" className={inputClass} value={shift?.id || ''} onChange={(event) => setShiftId(event.target.value)}>
            {shiftOptions.map((row) => <option key={row.id} value={row.id}>{row.name} ({shortTime(row.start_time)}–{shortTime(row.end_time)})</option>)}
          </select></Field>
          {!isSupplier && !showAllDays && <button type="button" aria-label="Cetak / PDF Visual Board" title="Cetak / PDF Visual Board" disabled={!canPrint} onClick={() => printBoard(board)}
            className={`${btn} h-10 w-10 bg-slate-900 p-0 text-white`}><Printer size={18} aria-hidden="true" /></button>}
          <button type="button" aria-label="Lihat detail harian" title="Lihat detail harian · Jadwal Dock Mingguan" aria-haspopup="dialog" onClick={() => setShowWeekly(true)} className={`${btn} h-10 w-10 border bg-white p-0`}><CalendarDays size={18} aria-hidden="true" /></button>
        </div>
      </div>
      {printError && <p role="alert" className="px-4 pt-3 text-sm text-red-700">{printError}</p>}
      {ritOneNote && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">{ritOneNote}</p>}
      <div className="space-y-2 px-4 py-3 text-xs text-slate-600">
        {!showAllDays && board.holiday && <span className="font-semibold">Hari libur · Jadwal khusus</span>}
        <AndonActivityLegend dark={false} execution={filteredBoards.some((item) => item.showExecution)}
          conflictOnly={conflictOnly} onConflictToggle={() => setConflictOnly((value) => !value)}
          nextDayOnly={nextDayOnly} onNextDayToggle={() => setNextDayOnly((value) => !value)}
          breaks={filteredBoards.some((item) => item.breaks.some((period) => !period.kind))}
          maintenance={filteredBoards.some((item) => item.breaks.some((period) => period.kind === 'maintenance'))} />
        {[true, false].map((customer) => {
          const parties = visibleParties.filter((row) => Boolean(row.customer_id) === customer);
          if (!parties.length) return null;
          const label = customer ? 'Customer' : 'Supplier';
          return <div key={label} className="flex flex-wrap items-center gap-2" role="group" aria-label={label}>
            <span className="min-w-16 font-semibold text-slate-700">{label}</span>
            {parties.map((row) => {
              const partyId = row.customer_id ? `customer:${row.customer_id}` : row.supplier_id;
              const color = scheduleColors.get(andonPartyKey(row));
              return <span key={partyId || row.supplier_name} title={row.supplier_name} className="rounded-md border-l-4 px-2.5 py-1 font-bold text-slate-950" style={{ backgroundColor: color?.card, borderColor: color?.bar }}>{row.customer_id || row.supplier_id || row.supplier_name}</span>;
            })}
          </div>;
        })}
        {!showAllDays && !rows.length && <span>Belum ada jadwal pada shift ini.</span>}
      </div>
      {filteredBoards.map((item) => <section key={item.weekday} className={showAllDays ? 'border-t bg-white' : undefined}>
        {showAllDays && <div className="flex items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold text-slate-900">{WEEKDAY_NAMES[item.weekday]}</h4>
            {item.isToday && <Badge className="bg-blue-100 text-blue-800">Hari ini</Badge>}
            <span className="text-xs text-slate-600">{item.holiday ? 'Hari libur · Jadwal khusus' : `${item.rows.length} kegiatan`}</span>
          </div>
          {canPrint && <button type="button" aria-label={`Cetak / PDF ${WEEKDAY_NAMES[item.weekday]}`} title={`Cetak ${WEEKDAY_NAMES[item.weekday]}`}
            className={`${btn} h-8 w-8 border bg-white p-0`} onClick={() => printBoard(item)}><Printer size={15} aria-hidden="true" /></button>}
        </div>}
        {(!showAllDays || item.rows.length > 0) && (
          <div className="px-3 pb-3">
            <AndonBoard label="Linimasa Visual Capacity Board" docks={dockOptions} items={item.items} boardDate={item.date}
              startMinute={item.startMinute} endMinute={item.endMinute} currentMinute={item.isToday ? hour * 60 + minute : -1}
              colors={scheduleColors} conflicts={item.conflicts} breaks={item.breaks} showExecution={item.showExecution}
              onItemClick={(row, reasons) => setSelectedBooking({ ...row, boardDate: item.date, scheduleConflicts: [...(reasons || [])] })} />
          </div>
        )}
      </section>)}
    </Panel>
    {selectedBooking && <Modal title="Rincian jadwal dock" onClose={() => setSelectedBooking(null)}>
      <dl className="grid gap-4 p-4 text-sm sm:grid-cols-2 sm:p-6">
        {[
          [selectedBooking.customer_id ? 'Customer' : 'Supplier', [selectedBooking.customer_id || selectedBooking.supplier_id, selectedBooking.supplier_name].filter(Boolean).join(' · ')],
          ['Aktivitas', selectedBooking.activity_type === 'loading' ? 'Loading' : 'Unloading'],
          ['Dock', selectedBooking.dock_name || dockOptions.find((dock) => String(dock.id) === String(selectedBooking.dock_id))?.name],
          ['Jam WIB', scheduledTimeLabel(selectedBooking, selectedBooking.boardDate)],
          ...(selectedBooking.scheduleConflicts?.length ? [['Bentrok jadwal', selectedBooking.scheduleConflicts.join(' · ')]] : []),
          ['Rit', selectedBooking.rit],
          ['Nomor polisi', selectedBooking.plate_number],
          ['Status', selectedBooking.status === 'ROUTINE' ? 'Rutin' : statusMeta[selectedBooking.status]?.[0] || selectedBooking.status],
          ['Catatan', selectedBooking.notes],
        ].map(([label, value]) => <div key={label} className="min-w-0">
          <dt className="font-semibold text-slate-600">{label}</dt>
          <dd className="mt-1 break-words text-slate-900">{value || '–'}</dd>
        </div>)}
      </dl>
    </Modal>}
    {!isSupplier && <Panel className="overflow-hidden">
      <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-3">
        <h4 className="text-sm font-bold">Table Time Armada PT MRP</h4>
        <button type="button" aria-expanded={showMrpTimetable} onClick={() => setShowMrpTimetable((value) => !value)} className={`${btn} border bg-white px-2 py-1 text-xs`}>
          {showMrpTimetable ? <EyeOff size={13} /> : <Eye size={13} />} {showMrpTimetable ? 'Sembunyikan' : 'Lihat'}
        </button>
      </div>
      {showMrpTimetable && <div className="border-t p-4"><MrpTruckTimetable apiFetch={apiFetch} /></div>}
    </Panel>}
    {showWeekly && <Modal title="Jadwal Dock Mingguan" onClose={() => setShowWeekly(false)}>
      <div className="p-3 sm:p-5">
        <WeeklyDockSchedule apiFetch={apiFetch} supplier={isSupplier} boardDate={board.date} inDialog
          boardShiftId={shift?.id} onViewDay={(day, selectedShift) => {
            setBoardWeekday(weekdayOf(day)); setShiftId(selectedShift); setShowWeekly(false);
          }} refreshKey={appointments} />
      </div>
    </Modal>}
    {canManageMaster && filteredMasters.length > 0 && <Panel className="overflow-hidden"><div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-3"><div className="text-sm font-bold">Master Jadwal Aktif <span className="ml-1 rounded-full bg-blue-100 px-2 py-0.5 text-[10px] text-blue-700">{filteredMasters.length}</span></div><button type="button" onClick={() => setShowMasterList((value) => !value)} className={`${btn} border bg-white px-2 py-1 text-xs`}>{showMasterList?<EyeOff size={13}/>:<Eye size={13}/>} {showMasterList?'Sembunyikan':'Lihat'}</button></div>{showMasterList && <div className="divide-y">{filteredMasters.map((master) => <div key={master.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-xs"><Badge className="bg-blue-100 text-blue-700">{WEEKDAY_NAMES[Number(master.weekday)] || '-'}</Badge><strong>{master.supplier_name}</strong><span className="font-mono">{shortTime(master.planned_start_time)}–{shortTime(master.planned_end_time)}</span><span className="text-slate-500">Dock {master.dock_number} · {master.shift_name} · Rit {master.rit || '-'}</span><span className="text-slate-600"><CycleInformation cycle={master.cycle_info} orderWeekday={master.cycle_order_weekday} /></span><span className="ml-auto text-slate-400">Berulang setiap minggu</span><button type="button" onClick={() => setShowSchedule({master})} className={`${btn} border bg-white px-2 py-1 text-xs`}><Pencil size={13}/>Edit</button><button type="button" onClick={() => deactivateMaster(master)} disabled={busy===`master-off-${master.id}`} className={`${btn} border bg-white px-2 py-1 text-xs text-red-600`}><XCircle size={13}/>Nonaktifkan</button></div>)}</div>}</Panel>}
  </div>;
}

const moveScheduleDate = (date, days) => new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
const weekdayOf = (date) => new Date(date).getUTCDay();
const mondayOf = (date) => moveScheduleDate(date, -((weekdayOf(date) + 6) % 7));
const minutes = (time) => {
  const [hour, minute] = shortTime(time).split(':').map(Number);
  return hour * 60 + minute;
};

function ScheduleDialog({ onClose, specialMode, editMaster, apiFetch, vendors, customers, docks, shifts, trucks, config, date, setDate, isSupplier, user, busy, submitError, run, load }) {
  const activeShifts = shifts.filter((row) => row.active && !row.is_legacy_break);
  const special = !editMaster && (isSupplier || specialMode || !['admin', 'ppic'].includes(String(user?.role || '').toLowerCase()));
  const initialDate = editMaster ? moveScheduleDate(mondayOf(date), (Number(editMaster.weekday) + 6) % 7) : date;
  const [weekDate, setWeekDate] = useState(initialDate);
  const [selectedDay, setSelectedDay] = useState(initialDate);
  const [result, setResult] = useState(null);
  const [form, setForm] = useState({
    supplierId: editMaster?.supplier_id || (isSupplier ? user?.supplierId : vendors[0]?.id) || '',
    customerId: editMaster?.customer_id || '',
    dockId: editMaster?.dock_id || docks.find((row) => row.active && row.activity_type !== 'loading')?.id || '',
    shiftId: activeShifts.some((row) => String(row.id) === String(editMaster?.shift_id)) ? editMaster.shift_id : activeShifts[0]?.id || '',
    truckId: editMaster?.truck_id || '',
    activityType: editMaster?.activity_type || 'unloading',
    duration: editMaster ? ((minutes(editMaster.planned_end_time) - minutes(editMaster.planned_start_time) + 1440) % 1440 || 60) : 60,
    startTime: editMaster ? shortTime(editMaster.planned_start_time) : '',
    endTime: editMaster ? shortTime(editMaster.planned_end_time) : '',
    cycleCode: editMaster?.cycle_code || '',
    rit: editMaster?.rit || '1',
    notes: editMaster?.notes || '',
  });
  const loading = form.activityType === 'loading';
  const availableTrucks = trucks.filter((row) => loading
    ? form.customerId && (String(row.customer_id) === String(form.customerId) || (row.is_internal && !['inactive', 'maintenance'].includes(row.status)))
    : form.supplierId && String(row.supplier_id) === String(form.supplierId));
  const partyReady = loading ? Boolean(form.customerId && form.truckId) : Boolean(form.supplierId);
  const truckType = availableTrucks.find((row) => String(row.id) === String(form.truckId))?.truck_type;
  const allowedDocks = getLogisticsVehicleRule(config, truckType)?.dockIds;
  const dockOptions = docks.filter((row) => row.active && (row.activity_type === 'both' || row.activity_type === form.activityType)
    && (!allowedDocks?.length || allowedDocks.includes(Number(row.id))));
  const dock = dockOptions.find((row) => String(row.id) === String(form.dockId)) || dockOptions[0];
  const shift = activeShifts.find((row) => String(row.id) === String(form.shiftId));
  const maxDuration = logisticsServiceLimit(config, dock, form.activityType, truckType);
  const duration = Math.min(maxDuration, form.duration);
  const query = dock && shift ? new URLSearchParams({
    picker: '1', date: weekDate, dockId: dock.id, shiftId: shift.id, activityType: form.activityType, durationMinutes: duration,
    ...(special ? { special: '1' } : {}),
    ...(form.truckId ? { truckId: form.truckId } : {}),
    ...(editMaster ? { excludeMasterId: editMaster.id } : {}),
  }).toString() : '';

  useEffect(() => {
    if (!query) return;
    let active = true;
    apiFetch(`/api/logistics/weekly-slots?${query}`)
      .then((data) => { if (active) setResult({ query, data }); })
      .catch((error) => { if (active) setResult({ query, error: error.message }); });
    return () => { active = false; };
  }, [apiFetch, query]);

  const current = result?.query === query ? result : null;
  const day = current?.data?.days.find((item) => item.date === selectedDay);
  const slot = day?.slots.find((item) => item.startTime === form.startTime && item.endTime === form.endTime);
  const breakPeriods = current?.data?.breaks || shift?.effective_breaks || shift?.breaks || [];
  const bufferMinutes = current?.data?.bufferMinutes ?? config.buffer_between_trucks_minutes;
  const saving = busy === 'schedule';
  const update = (key, value, reset = false) => setForm((state) => ({
    ...state, [key]: value, ...(reset ? { startTime: '', endTime: '' } : {}),
    ...(['supplierId', 'customerId', 'activityType'].includes(key) ? { truckId: '' } : {}),
  }));
  const clearTime = () => setForm((state) => ({ ...state, startTime: '', endTime: '' }));
  const changeWeek = (days) => {
    setWeekDate(moveScheduleDate(weekDate, days));
    setSelectedDay('');
    clearTime();
  };
  const save = async () => {
    if (!slot || !partyReady) return;
    const changeReason = editMaster
      ? window.prompt('Alasan perubahan jadwal master:')?.trim()
      : special ? window.prompt('Alasan jadwal khusus tanggal ini:', `Permintaan khusus tanggal ${selectedDay}`)?.trim() : 'Penetapan jadwal tetap';
    if (!changeReason) return;
    const shared = {
      supplierId: loading ? null : form.supplierId, customerId: loading ? form.customerId : null,
      dockId: Number(dock.id), shiftId: Number(shift.id), truckId: form.truckId ? Number(form.truckId) : null,
      weekday: weekdayOf(selectedDay), plannedStartTime: slot.startTime, plannedEndTime: slot.endTime, endsNextDay: slot.endsNextDay,
      activityType: form.activityType, cycleCode: form.cycleCode || null, rit: form.rit, notes: form.notes,
    };
    const endpoint = editMaster ? `/api/logistics/schedule-masters/${editMaster.id}` : special ? '/api/logistics/appointments' : '/api/logistics/schedule-masters';
    const body = special
      ? { ...shared, plannedDate: slot.plannedDate, source: isSupplier ? 'supplier' : 'manual', status: isSupplier ? 'REQUESTED' : 'SCHEDULED', isException: true, exceptionReason: changeReason }
      : { ...shared, changeReason, active: editMaster?.active !== false };
    const saved = await run('schedule', async () => {
      const record = await apiFetch(endpoint, { method: editMaster ? 'PUT' : 'POST', body });
      if (!special) await apiFetch('/api/logistics/schedule-masters/materialize', { method: 'POST', body: { date: selectedDay } });
      return record;
    }, editMaster ? 'Jadwal master diperbarui.' : special && isSupplier ? 'Permintaan jadwal dikirim.' : 'Jadwal disimpan.');
    if (saved) { setDate(special ? slot.plannedDate : selectedDay); await load(true); onClose(); }
  };

  return <Modal title={`${editMaster ? 'Edit Jadwal Master' : isSupplier ? 'Ajukan Jadwal' : 'Tambah Jadwal'}${shift ? ` — ${shift.name}` : ''}`} onClose={onClose} locked={saving}>
    <div className="space-y-4 p-4 sm:p-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Field label="Shift"><select className={inputClass} value={shift?.id || ''} onChange={(e) => update('shiftId', e.target.value, true)}>{activeShifts.map((row) => <option key={row.id} value={row.id}>{row.name} ({shortTime(row.start_time)}–{shortTime(row.end_time)})</option>)}</select></Field>
        <Field label="Nomor Dock"><select className={inputClass} value={dock?.id || ''} onChange={(e) => update('dockId', e.target.value, true)} disabled={!dockOptions.length}>{!dockOptions.length && <option value="">Tidak ada dock untuk aktivitas ini</option>}{dockOptions.map((row) => <option key={row.id} value={row.id}>{row.name || `Dock ${row.dock_number}`}</option>)}</select></Field>
        <Field label="Aktivitas"><select className={inputClass} value={form.activityType} onChange={(e) => update('activityType', e.target.value, true)}>{!isSupplier && <option value="loading">Loading</option>}<option value="unloading">Unloading</option></select></Field>
        <Field label="Durasi"><select className={inputClass} value={duration} onChange={(e) => update('duration', Number(e.target.value), true)}>{[...new Set([15, 30, 45, 60, 90, 120, 180, duration])].filter((value) => value <= maxDuration).sort((a, b) => a - b).map((value) => <option key={value} value={value}>{value} menit</option>)}</select></Field>
        <LogisticsSupplierSelect key={form.activityType} label={loading ? 'Customer' : 'Supplier'} vendors={loading ? customers : vendors} value={loading ? form.customerId : form.supplierId} disabled={isSupplier} onChange={(value) => update(loading ? 'customerId' : 'supplierId', value, true)} />
        <Field label="Armada" hint={loading && form.customerId && !availableTrucks.length ? 'Tambahkan armada Customer di Logistik → Trucking → Loading.' : undefined}><select className={inputClass} value={form.truckId} onChange={(e) => update('truckId', e.target.value, true)}><option value="">{loading ? 'Pilih armada Customer' : 'Tanpa armada'}</option>{availableTrucks.map((row) => <option key={row.id} value={row.id}>{row.plate_number} · {row.truck_type}</option>)}</select></Field>
      </div>
      <fieldset className="space-y-2 rounded-lg border p-3">
        <legend className="px-1 text-sm font-bold">Pilih Hari</legend>
        <div className="flex flex-wrap items-center gap-2">
          {special && <>
            <button type="button" className={`${btn} border bg-white`} onClick={() => changeWeek(-7)}>← Minggu lalu</button>
            <span className="text-xs font-semibold">{mondayOf(weekDate)} – {moveScheduleDate(mondayOf(weekDate), 6)}</span>
            <button type="button" className={`${btn} border bg-white`} onClick={() => changeWeek(7)}>Minggu depan →</button>
          </>}
          {bufferMinutes != null && <label className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs text-slate-700">
            <input type="checkbox" checked={Number(bufferMinutes) > 0} disabled className="accent-emerald-700" />
            <span>Buffer antarkendaraan {bufferMinutes} menit · sesuai konfigurasi</span>
          </label>}
        </div>
        {current?.error && <p role="alert" className="text-xs text-red-700">{current.error}</p>}
        {!current && query && <p role="status" className="text-xs text-slate-500">Memuat slot minggu ini…</p>}
        {!query && <p className="text-xs text-slate-500">{dockOptions.length ? 'Pilih shift aktif.' : 'Atur aktivitas dock di Logistik → Kapasitas.'}</p>}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {current?.data?.days.map((item) => <button key={item.date} type="button" aria-pressed={selectedDay === item.date} disabled={!item.slots.length && !item.workingDay && !special} onClick={() => { setSelectedDay(item.date); clearTime(); }} className={`rounded border p-2 text-left text-xs disabled:opacity-50 ${selectedDay === item.date ? 'border-amber-500 bg-amber-50' : 'bg-white'}`}>
            <strong className="block">{WEEKDAY_NAMES[weekdayOf(item.date)]}{special ? ` ${item.date.slice(8)}` : ''}</strong>
            <span className={item.slots.length ? 'text-emerald-700' : 'text-slate-500'}>{item.slots.length ? `${item.slots.length} pilihan jam` : !item.workingDay && !special ? 'Jadwal khusus' : 'Tidak ada slot'}</span>
          </button>)}
        </div>
      </fieldset>
      {breakPeriods.length > 0 && <div className="flex flex-wrap items-center gap-2 text-xs">
        <strong className="text-slate-700">Jam istirahat</strong>
        {breakPeriods.map((period) => <span key={period.id} className="rounded bg-amber-50 px-2 py-1 text-amber-950">{period.label} {shortTime(period.start_time)}–{shortTime(period.end_time)}</span>)}
        <span className="text-slate-600">Proses harus selesai sebelum break jika dimulai sebelumnya.</span>
      </div>}
      <LogisticsSlotPicker shift={shift ? { ...shift, breaks: breakPeriods } : null} dockId={dock?.id} duration={duration} interval={config.slot_interval_minutes || 15} availableSlots={day && (day.workingDay || special) ? day.slots : undefined} candidateStarts={current?.data?.candidateStarts} selected={slot?.startTime} onSelect={(value) => setForm((state) => ({ ...state, startTime: value.startTime, endTime: value.endTime }))} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Cycle"><input className={inputClass} placeholder="1-2-1" value={form.cycleCode} onChange={(e) => update('cycleCode', e.target.value)} /></Field>
        <Field label="Rit"><input className={inputClass} value={form.rit} onChange={(e) => update('rit', e.target.value)} /></Field>
      </div>
      <Field label="Catatan / Muatan"><textarea className={`${inputClass} min-h-16`} value={form.notes} onChange={(e) => update('notes', e.target.value)} /></Field>
    </div>
    <div className="sticky bottom-0 z-10 border-t bg-white px-4 py-3 shadow-[0_-6px_16px_rgba(15,23,42,0.08)] sm:px-6">
      {submitError && <p role="alert" className="mb-2 text-sm text-red-700">{submitError}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p aria-live="polite" className={slot ? 'text-sm font-semibold text-emerald-800' : 'text-sm text-slate-600'}>
          {slot ? `✓ ${special ? slot.plannedDate : WEEKDAY_NAMES[weekdayOf(selectedDay)]} · ${slot.startTime}–${slot.endTime} WIB${!special && slot.dayOffset ? ' (mulai hari berikutnya)' : slot.endsNextDay ? ' (selesai hari berikutnya)' : ''} · Dock ${dock.dock_number}` : 'Pilih hari dan jam mulai.'}
        </p>
        <div className="ml-auto flex gap-2">
          <button onClick={onClose} disabled={saving} className={`${btn} border bg-white`}>Batal</button>
          <button onClick={save} disabled={!partyReady || !slot || saving} className={`${btn} bg-amber-500 text-white`}><Save size={14} /> {saving ? 'Menyimpan…' : 'Simpan jadwal'}</button>
        </div>
      </div>
    </div>
  </Modal>;
}

function GateWalkIn({ vendors, customers, docks, apiFetch, run, busy, refresh, setDate, user }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ supplierId: '', customerId: '', dockId: '', activityType: 'unloading', status: 'HOLD', actualPlate: '', reason: '' });
  const canApprove = ['admin', 'ppic'].includes(String(user?.role || '').toLowerCase());
  const loading = form.activityType === 'loading';
  const options = docks.filter((row) => row.active && [form.activityType, 'both'].includes(row.activity_type));
  const update = (key, value) => setForm((state) => ({ ...state, [key]: value, ...(key === 'activityType' ? { dockId: '' } : {}) }));
  const submit = async (event) => {
    event.preventDefault();
    const { actualPlate, ...walkIn } = form;
    const result = await run('gate-walk-in', () => apiFetch('/api/logistics/operations/register', {
      method: 'POST', body: { actualPlate, walkIn: { ...walkIn, customerId: loading ? form.customerId : null, supplierId: loading ? null : form.supplierId } },
    }), 'Kendaraan di luar jadwal masuk antrean Gate.');
    if (!result) return;
    setDate(todayKey());
    await refresh();
    setForm((state) => ({ ...state, actualPlate: '', reason: '' }));
    setOpen(false);
  };
  return <Panel className="p-4">
    <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)} className={`${btn} border bg-white`}>{open ? 'Tutup Form' : 'Registrasi di Luar Jadwal'}</button>
    {open && <form onSubmit={submit} className="mt-3 space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <LogisticsSupplierSelect key={form.activityType} label={loading ? 'Customer' : 'Supplier'} vendors={loading ? customers : vendors} value={loading ? form.customerId : form.supplierId} onChange={(value) => update(loading ? 'customerId' : 'supplierId', value)} />
        <Field label="Aktivitas"><select className={inputClass} value={form.activityType} onChange={(e) => update('activityType', e.target.value)}><option value="unloading">Unloading</option><option value="loading">Loading</option></select></Field>
        <Field label="Dock tujuan"><select className={inputClass} required value={form.dockId} onChange={(e) => update('dockId', e.target.value)}><option value="">Pilih dock</option>{options.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></Field>
        <Field label="Nomor polisi aktual"><input className={inputClass} required value={form.actualPlate} onChange={(e) => update('actualPlate', e.target.value)} /></Field>
        <Field label="Status awal"><select aria-label="Status awal" className={inputClass} value={form.status} onChange={(e) => update('status', e.target.value)}><option value="HOLD">Menunggu persetujuan</option>{canApprove && <><option value="ARRIVED">Setujui kedatangan</option><option value="URGENT">Setujui sebagai urgent</option></>}</select></Field>
        <Field label="Alasan kedatangan di luar jadwal"><input className={inputClass} required value={form.reason} onChange={(e) => update('reason', e.target.value)} /></Field>
      </div>
      <button type="submit" disabled={!(loading ? form.customerId : form.supplierId) || busy === 'gate-walk-in'} className={`${btn} bg-amber-500 text-white`}>Daftarkan Kedatangan</button>
    </form>}
  </Panel>;
}

function GateModule({ search, searchControl, appointments, operations, date, canOperate, apiFetch, run, busy, load, loadInsights, refresh }) {
  const [documentInput, setDocumentInput] = useState('');
  const [scan, setScan] = useState(null);
  const operationAppointmentIds = new Set(operations.map((row) => Number(row.appointment_id)).filter(Boolean));
  const canRegister = (row) => canRegisterAtGate(row, date) && !operationAppointmentIds.has(Number(row.id));
  const candidates = appointments.filter((row) => canRegister(row) && matchesBooking(search, row));
  const currentScan = scan?.date === date ? scan : null;
  const recent = operations.filter((row) => shortDate(row.operation_date) === date && matchesBooking(search, row)).slice(-10).reverse();

  const findDocument = async (event) => {
    event.preventDefault();
    const documentNumber = documentInput.trim();
    if (!documentNumber) return;
    setScan(null);
    const params = new URLSearchParams({ date, documentNumber });
    const rows = await run('gate-scan', () => apiFetch(`/api/logistics/appointments?${params}`));
    if (Array.isArray(rows)) setScan({ date, documentNumber, rows });
  };

  const register = async (row, documentNumber) => {
    const actualPlate = window.prompt('Nomor polisi kendaraan aktual (boleh berbeda dari rencana):', row.plate_number || '');
    if (actualPlate === null) return;
    const result = await run(`gate-${row.id}`, () => apiFetch('/api/logistics/operations/register', {
      method: 'POST',
      body: {
        appointmentId: row.id,
        actualPlate: actualPlate.trim().toUpperCase() || undefined,
        method: documentNumber ? 'scan' : 'officer',
        documentNumber,
      },
    }), 'Kendaraan aktual masuk antrean gate.');
    if (result) {
      setScan(null);
      setDocumentInput('');
      await Promise.all([load(), loadInsights()]);
    }
  };

  const renderCandidate = (row, documentNumber) => (
    <div key={row.id} className="rounded-lg border p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <strong className="text-sm">{row.appointment_number}</strong>
          <div className="text-xs text-slate-500">{row.supplier_name} · {row.plate_number || 'Tanpa armada'}</div>
          {row.dn_number && <div className="text-xs font-semibold text-slate-600">DN {row.dn_number}</div>}
        </div>
        <Badge status={row.status} />
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-xs">
        <span>Dock {row.dock_number || '-'} · {scheduledTimeLabel(row) || '-'} WIB</span>
        {canOperate && <button onClick={() => register(row, documentNumber)} disabled={busy === `gate-${row.id}`}
          className={`${btn} bg-amber-500 px-2 py-1 text-xs text-white`}><ScanLine size={13} /> Register</button>}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <Title searchControl={searchControl} icon={ScanLine} title="Gate — Registrasi Kedatangan"
        subtitle="Scan DN atau pilih appointment. Konfirmasi nomor polisi untuk menerbitkan antrean."
        actions={<button onClick={refresh} className={`${btn} border bg-white`}><RefreshCw size={14} /> Refresh</button>} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="space-y-3 p-4">
          {canOperate && <form onSubmit={findDocument} className="flex flex-wrap items-end gap-2 rounded-lg bg-slate-50 p-3">
            <div className="min-w-40 flex-1">
              <Field label="Scan DN / Surat Jalan">
                <input className={inputClass} value={documentInput} maxLength={120}
                  placeholder="Scan barcode atau ketik nomor dokumen"
                  onChange={(event) => { setDocumentInput(event.target.value); setScan(null); }} />
              </Field>
            </div>
            <button type="submit" disabled={!documentInput.trim() || busy === 'gate-scan'} className={`${btn} border bg-white`}>
              <ScanLine size={14} /> Cari DN
            </button>
          </form>}
          <h4 className="font-bold">{currentScan ? `Hasil scan ${currentScan.documentNumber}` : 'Appointment Hari Ini'}</h4>
          {currentScan && !currentScan.rows.some(canRegister) && (
            <Empty>DN tidak ditemukan pada jadwal hari ini atau sudah diregistrasi.</Empty>
          )}
          {!currentScan && !candidates.length && <Empty>Tidak ada appointment yang dapat diregistrasi sesuai filter.</Empty>}
          {currentScan ? currentScan.rows.filter(canRegister).map((row) => renderCandidate(row, currentScan.documentNumber))
            : candidates.map((row) => renderCandidate(row))}
        </Panel>
        <Panel className="overflow-hidden">
          <div className="flex items-center gap-2 border-b bg-slate-50 px-4 py-3">
            <Clock3 size={16} className="text-amber-600" /><strong className="text-sm">Kedatangan Terbaru</strong>
          </div>
          {recent.length === 0 ? <div className="p-4"><Empty>Belum ada kedatangan sesuai filter.</Empty></div> : (
            <div className="divide-y">{recent.map((row) => (
              <div key={row.id} className="flex items-center gap-3 px-4 py-3">
                <Badge className="bg-amber-500 font-mono text-white">Q-{String(row.queue_number).padStart(3, '0')}</Badge>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{row.supplier_name}</div>
                  <div className="truncate font-mono text-xs text-slate-500">{row.plate_number} · {row.appointment_number}</div>
                </div>
                <Badge status={row.status} />
              </div>
            ))}</div>
          )}
        </Panel>
      </div>
    </div>
  );
}

function OperationsModule({ search, searchControl, operations, docks, config, now, canOperate, apiFetch, run, load, loadInsights, refresh }) {
  const rows = operations.filter((row) => !['EXITED','CANCELLED'].includes(row.status) && matchesBooking(search, row));
  const transition = async (row, action) => {
    const body = { action, dockId: row.dock_id || undefined };
    if (action === 'hold') {
      body.holdReason = window.prompt('Alasan hold:')?.trim();
      if (!body.holdReason) return;
    }
    const submit = () => apiFetch(`/api/logistics/operations/${row.id}/transition`, { method: 'POST', body });
    const result = await run(`${action}-${row.id}`, async () => {
      try {
        return await submit();
      } catch (error) {
        if (action !== 'finish' || !/alasan over-limit/i.test(error.message)) throw error;
        body.overLimitReason = window.prompt('Waktu terlewati. Masukkan alasan over-limit:')?.trim();
        if (!body.overLimitReason) throw error;
        return submit();
      }
    }, `Q-${row.queue_number}: ${action.toUpperCase()}`);
    if (result) await Promise.all([load(), loadInsights()]);
  };
  return <div className="space-y-4"><Title searchControl={searchControl} icon={Gauge} title="Operations — Queue & Timer" subtitle="Antrean dan alur status real-time. Auto-refresh 5 detik." actions={<button onClick={refresh} className={`${btn} border bg-white`}><RefreshCw size={14} /> Refresh</button>} />{rows.length===0?<Panel className="p-4"><Empty>Belum ada operasi. Daftarkan kedatangan melalui Gate.</Empty></Panel>:<div className="grid gap-3 sm:grid-cols-2">{rows.map((row) => <OperationCard key={row.id} row={row} now={now} maxMinutes={logisticsServiceLimit(config, docks.find((dock) => String(dock.id) === String(row.dock_id)), row.activity_type, row.truck_type)} canOperate={canOperate} onAction={(action)=>transition(row,action)} />)}</div>}</div>;
}

function OperationCard({ row, now, maxMinutes, canOperate, onAction }) {
  const elapsed = row.start_time ? (now.getTime()-new Date(row.start_time).getTime())/60000 : 0;
  if (row.start_time && row.planned_finish_at) {
    const untilFinish = (new Date(row.planned_finish_at).getTime() - new Date(row.start_time).getTime()) / 60000;
    maxMinutes = Math.max(0, Math.min(maxMinutes, untilFinish));
  }
  const pct = maxMinutes === 0 ? 100 : Math.min(100,Math.max(0,(elapsed/maxMinutes)*100)); const over=elapsed>maxMinutes; const warning=pct>=80&&!over;
  return <Panel className={`p-4 ${row.status==='URGENT'?'ring-2 ring-red-400':''}`}><div className="flex items-start justify-between"><div className="flex gap-2"><Badge className="bg-amber-500 font-mono text-white">Q-{String(row.queue_number).padStart(3,'0')}</Badge><Badge className={row.activity_type==='loading'?'bg-blue-100 text-blue-700':'bg-orange-100 text-orange-700'}>{row.activity_type==='loading'?'Loading':'Unloading'}</Badge></div><Badge status={row.status} /></div><div className="mt-3"><div className="font-bold">{row.supplier_name||'-'}</div><div className="font-mono text-xs text-slate-500">{row.plate_number||'-'} · {row.appointment_number||'-'} · Dock {row.dock_number||'-'}</div></div>{row.status==='IN_PROGRESS'&&<div className="mt-3 rounded-lg border p-3"><div className="flex justify-between text-xs"><span className="flex items-center gap-1 font-semibold"><Clock3 size={13}/>Timer</span><strong className={over?'text-red-600':warning?'text-amber-600':'text-emerald-600'}>{over?`OVER +${Math.round(elapsed-maxMinutes)}m`:`${Math.max(0,Math.floor(maxMinutes-elapsed))}m tersisa`}</strong></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><div className={`h-full ${over?'bg-red-600':warning?'bg-amber-500':'bg-emerald-500'}`} style={{width:`${pct}%`}} /></div><div className="mt-1 flex justify-between text-[10px] text-slate-400"><span>{Math.round(elapsed)}m terpakai</span><span>maks {maxMinutes}m</span></div></div>}<div className="mt-3 flex flex-wrap gap-1.5">{canOperate&&['ARRIVED','WAITING','LATE','URGENT'].includes(row.status)&&<Action onClick={()=>onAction('call')} icon={PhoneCall}>Call</Action>}{canOperate&&['CALLED','ARRIVED','WAITING','LATE','URGENT'].includes(row.status)&&<Action onClick={()=>onAction('start')} icon={Play} tone="bg-blue-600 text-white">Start</Action>}{canOperate&&row.status==='IN_PROGRESS'&&<Action onClick={()=>onAction('finish')} icon={Square} tone="bg-emerald-600 text-white">Finish</Action>}{canOperate&&row.status==='COMPLETED'&&<Action onClick={()=>onAction('exit')} icon={LogOut}>Exit</Action>}{canOperate&&!['COMPLETED','EXITED','CANCELLED'].includes(row.status)&&<Action onClick={()=>onAction('hold')} icon={Pause}>Hold</Action>}</div></Panel>;
}
function Action({ icon,children,onClick,tone='border bg-white' }) { return <button onClick={onClick} className={`${btn} ${tone} px-2 py-1 text-xs`}>{React.createElement(icon,{size:13})}{children}</button>; }

function UrgentModule({ search, searchControl, appointments, canOperate, apiFetch, run, load, loadInsights }) {
  const rows=appointments.filter((row)=>['REQUESTED','SCHEDULED','CONFIRMED','IN_TRANSIT','LATE','URGENT','HOLD'].includes(row.status) && matchesBooking(search, row));
  const change=async(row,action)=>{const reason=window.prompt({urgent:'Alasan urgent:',hold:'Alasan hold:',release:'Alasan release:',reject:'Alasan penolakan:'}[action]);if(!reason)return;const result=await run(`priority-${row.id}`,()=>apiFetch(`/api/logistics/appointments/${row.id}/priority`,{method:'POST',body:{action,reason}}),`Status ${action.toUpperCase()} disimpan.`);if(result)await Promise.all([load(),loadInsights()]);};
  return <div className="space-y-4"><Title searchControl={searchControl} icon={Siren} title="Urgent & Override" subtitle="Alasan dan permission wajib; seluruh perubahan masuk audit trail." /><Panel className="overflow-hidden">{rows.length===0?<div className="p-4"><Empty>Tidak ada appointment yang memerlukan prioritas.</Empty></div>:<div className="divide-y">{rows.map((row)=><div key={row.id} className="flex flex-wrap items-center gap-3 p-4"><span className={`flex h-10 w-10 items-center justify-center rounded-lg ${['URGENT','LATE'].includes(row.status)?'bg-red-100':'bg-amber-50'}`}><Siren size={19} className={['URGENT','LATE'].includes(row.status)?'text-red-600':'text-amber-600'} /></span><div className="min-w-0 flex-1"><div className="font-bold">{row.appointment_number} · {row.supplier_name}</div><div className="text-xs text-slate-500">{shortDate(row.planned_date)} {shortTime(row.planned_start_time)} · Dock {row.dock_number||'-'} · {row.override_reason||'belum ada alasan override'}</div></div><Badge status={row.status}/>{canOperate&&<div className="flex gap-1">{!['URGENT','HOLD'].includes(row.status)&&<><Action icon={Siren} onClick={()=>change(row,'urgent')} tone="bg-red-600 text-white">Urgent</Action><Action icon={Pause} onClick={()=>change(row,'hold')}>Hold</Action></>}{['URGENT','HOLD'].includes(row.status)&&<Action icon={CheckCircle2} onClick={()=>change(row,'release')} tone="bg-emerald-600 text-white">Release</Action>}{row.status==='REQUESTED'&&<Action icon={XCircle} onClick={()=>change(row,'reject')}>Reject</Action>}</div>}</div>)}</div>}</Panel></div>;
}

function VehicleServiceRules({ docks, trucks, config, apiFetch, run, busy, load, canEdit }) {
  const [editing, setEditing] = useState(null);
  const rules = config.vehicle_rules || {};
  const types = [...new Set([...Object.keys(rules), ...trucks.map((row) => String(row.truck_type || '').trim().toUpperCase()).filter(Boolean)])].sort();
  const choose = (type) => {
    const rule = rules[type];
    setEditing({ type, loading: rule?.loading ?? '', unloading: rule?.unloading ?? '', dockIds: rule?.dockIds || [] });
  };
  const save = async (event) => {
    event.preventDefault();
    if (!editing?.type) return;
    const result = await run('vehicle-rule', () => apiFetch('/api/logistics/config', {
      method: 'PUT',
      body: { vehicleRules: { ...rules, [editing.type]: {
        loading: editing.loading === '' ? null : Number(editing.loading),
        unloading: editing.unloading === '' ? null : Number(editing.unloading),
        dockIds: editing.dockIds,
      } } },
    }), 'Aturan kendaraan disimpan.');
    if (result) { setEditing(null); await load(); }
  };
  return (
    <details className="rounded-xl border bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold">Aturan Durasi &amp; Dock per Jenis Kendaraan</summary>
      <div className="space-y-3 border-t p-4">
        {!Object.keys(rules).length && <p className="text-sm text-slate-600">Belum ada batas khusus per jenis kendaraan. Sistem memakai batas dock.</p>}
        {Object.entries(rules).map(([type, rule]) => (
          <div key={type} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <span><strong>{type}</strong> · Muat {rule.loading ?? '–'} m · Bongkar {rule.unloading ?? '–'} m
              {rule.dockIds?.length ? ` · Dock ${rule.dockIds.map((id) => docks.find((dock) => Number(dock.id) === id)?.dock_number ?? id).join(', ')}` : ''}</span>
            {canEdit && <button type="button" onClick={() => choose(type)} className={`${btn} border bg-white px-2 py-1 text-xs`}>Edit</button>}
          </div>
        ))}
        {canEdit && !editing && <button type="button" className={`${btn} border bg-white`} onClick={() => choose(types[0] || '')}>Atur jenis kendaraan</button>}
        {canEdit && editing && <form onSubmit={save} className="space-y-3 rounded-lg border p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Jenis kendaraan"><select required className={inputClass} value={editing.type} onChange={(event) => choose(event.target.value)}><option value="">Pilih dari master armada</option>{types.map((type) => <option key={type}>{type}</option>)}</select></Field>
            <Field label="Batas muat (menit)"><input type="number" min="1" max="1440" className={inputClass} value={editing.loading} onChange={(event) => setEditing({ ...editing, loading: event.target.value })} /></Field>
            <Field label="Batas bongkar (menit)"><input type="number" min="1" max="1440" className={inputClass} value={editing.unloading} onChange={(event) => setEditing({ ...editing, unloading: event.target.value })} /></Field>
          </div>
          <fieldset><legend className="pb-1 text-xs font-semibold text-slate-600">Dock yang diizinkan (kosong = semua dock yang sesuai aktivitas)</legend>
            <div className="flex flex-wrap gap-3">{docks.filter((dock) => dock.active).map((dock) => {
              const id = Number(dock.id);
              return <label key={id} className="flex gap-1.5 text-sm"><input type="checkbox" checked={editing.dockIds.includes(id)}
                onChange={(event) => setEditing({ ...editing, dockIds: event.target.checked ? [...editing.dockIds, id] : editing.dockIds.filter((value) => value !== id) })} />{dock.name}</label>;
            })}</div>
          </fieldset>
          <div className="flex gap-2">
            <button type="submit" disabled={!editing.type || busy === 'vehicle-rule'} className={`${btn} bg-amber-500 text-white`}>Simpan aturan</button>
            <button type="button" onClick={() => setEditing(null)} className={`${btn} border bg-white`}>Batal</button>
          </div>
        </form>}
      </div>
    </details>
  );
}

function DockMaintenance({ docks, config, apiFetch, run, busy, load, canEdit }) {
  const empty = () => ({ dockId: '', date: todayKey(), startTime: '', endTime: '', label: '' });
  const [form, setForm] = useState(empty);
  const entries = config.dock_maintenance || [];
  const save = async (next) => {
    const saved = await run('dock-maintenance', () => apiFetch('/api/logistics/config', {
      method: 'PUT', body: { dockMaintenance: next },
    }), 'Jadwal maintenance diperbarui.');
    if (saved) { setForm(empty()); await load(); }
  };
  return (
    <details className="rounded-xl border bg-white">
      <summary className="cursor-pointer px-4 py-3 text-sm font-bold">Maintenance Dock</summary>
      <div className="space-y-3 border-t p-4">
        {!entries.length && <p className="text-sm text-slate-600">Belum ada periode maintenance.</p>}
        {entries.map((entry, index) => (
          <div key={`${entry.dockId}:${entry.date}:${entry.startTime}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
            <span><strong>{docks.find((dock) => Number(dock.id) === entry.dockId)?.name || `Dock ${entry.dockId}`}</strong>
              {' · '}{entry.date} · {scheduledTimeLabel({ planned_start_time: entry.startTime, planned_end_time: entry.endTime })} WIB · {entry.label}</span>
            {canEdit && <button type="button" disabled={busy === 'dock-maintenance'}
              onClick={() => save(entries.filter((_, itemIndex) => itemIndex !== index))} className={`${btn} border bg-white px-2 py-1 text-xs`}>Batalkan periode</button>}
          </div>
        ))}
        {canEdit && <form className="grid items-end gap-2 sm:grid-cols-2 xl:grid-cols-6"
          onSubmit={(event) => { event.preventDefault(); save([...entries, { ...form, dockId: Number(form.dockId) }]); }}>
          <Field label="Dock maintenance"><select required className={inputClass} value={form.dockId} onChange={(event) => setForm({ ...form, dockId: event.target.value })}>
            <option value="">Pilih dock</option>{docks.filter((dock) => dock.active).map((dock) => <option key={dock.id} value={dock.id}>{dock.name}</option>)}
          </select></Field>
          {[['date', 'Tanggal', 'date'], ['startTime', 'Mulai', 'time'], ['endTime', 'Selesai', 'time'], ['label', 'Keterangan', 'text']]
            .map(([key, label, type]) => <Field key={key} label={label}><input required={key !== 'label'} type={type}
              className={inputClass} value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></Field>)}
          <button type="submit" disabled={busy === 'dock-maintenance' || !form.dockId || !form.startTime || form.startTime === form.endTime}
            className={`${btn} bg-amber-500 text-white`}>Tambah periode</button>
        </form>}
      </div>
    </details>
  );
}

function CapacityModule({ search, searchControl, docks, shifts, trucks, config, user, canManageMaster, apiFetch, run, busy, load }) {
  const role = String(user?.role || '').trim().toLowerCase();
  const canAddMaster = ['admin', 'ppic'].includes(role);
  const canEditMaster = role === 'admin';
  const nextDockNumber = () => String((Math.max(0, ...docks.map((row) => Number(row.dock_number))) || 0) + 1);
  const emptyDock = () => ({ dockNumber: nextDockNumber(), name: '', activityType: 'both', maxTimeMinutes: 120, capacity: 1, active: true });
  const emptyShift = () => ({ name: '', startTime: '07:00', endTime: '16:00', capacity: 20, breaks: [{ label: 'Istirahat', startTime: '12:00', endTime: '13:00' }], active: true });
  const [dockForm, setDockForm] = useState(null);
  const [shiftForm, setShiftForm] = useState(null);

  const openDockAdd = () => setDockForm({ mode: 'add', id: null, values: emptyDock() });
  const openDockEdit = (row) => setDockForm({
    mode: 'edit',
    id: row.id,
    values: {
      dockNumber: String(row.dock_number),
      name: row.name || '',
      activityType: row.activity_type || 'both',
      maxTimeMinutes: Number(row.max_time_minutes || 120),
      capacity: Number(row.capacity || 1),
      active: row.active !== false,
    },
  });
  const openShiftAdd = () => setShiftForm({ mode: 'add', id: null, values: emptyShift() });
  const openShiftEdit = (row) => {
    setShiftForm({
      mode: 'edit',
      id: row.id,
      values: {
        name: row.name || '',
        startTime: shortTime(row.start_time),
        endTime: shortTime(row.end_time),
        capacity: Number(row.capacity || 20),
        breaks: (row.breaks || []).map((item) => ({ label: item.label, startTime: shortTime(item.start_time), endTime: shortTime(item.end_time) })),
        active: row.active !== false,
      },
    });
  };
  const setDockValue = (key, value) => setDockForm((current) => ({ ...current, values: { ...current.values, [key]: value } }));
  const setShiftValue = (key, value) => setShiftForm((current) => ({ ...current, values: { ...current.values, [key]: value } }));
  const editBreak = (index, key, value) => setShiftForm((current) => ({
    ...current,
    values: { ...current.values, breaks: current.values.breaks.map((item, position) => position === index ? { ...item, [key]: value } : item) },
  }));

  const saveDock = async () => {
    if (!dockForm) return;
    const values = dockForm.values;
    const editing = dockForm.mode === 'edit';
    const result = await run('dock', () => apiFetch(editing ? `/api/logistics/docks/${dockForm.id}` : '/api/logistics/docks', {
      method: editing ? 'PUT' : 'POST',
      body: { ...values, dockNumber: Number(values.dockNumber), maxTimeMinutes: Number(values.maxTimeMinutes), capacity: Number(values.capacity) },
    }), editing ? 'Dock diperbarui.' : 'Dock ditambahkan.');
    if (result) { setDockForm(null); await load(); }
  };
  const saveShift = async () => {
    if (!shiftForm) return;
    const values = shiftForm.values;
    const editing = shiftForm.mode === 'edit';
    const result = await run('shift', () => apiFetch(editing ? `/api/logistics/shifts/${shiftForm.id}` : '/api/logistics/shifts', {
      method: editing ? 'PUT' : 'POST',
      body: {
        name: values.name,
        startTime: values.startTime,
        endTime: values.endTime,
        capacity: Number(values.capacity),
        active: values.active,
        crossesMidnight: values.endTime <= values.startTime,
        breaks: values.breaks.map((item) => ({ ...item, crossesMidnight: item.endTime < item.startTime })),
      },
    }), editing ? 'Shift diperbarui.' : 'Shift ditambahkan.');
    if (result) { setShiftForm(null); await load(); }
  };
  const deleteMaster = async (kind, row) => {
    const resource = kind === 'Dock' ? 'docks' : 'shifts';
    if (!window.confirm(`Hapus ${kind} “${row.name}” secara permanen? ${kind === 'Shift' ? 'Jam istirahat yang tersimpan di data ini ikut terhapus. ' : ''}Data yang sudah dipakai di jadwal atau riwayat akan ditolak.`)) return;
    const result = await run(`delete-${resource}-${row.id}`, () => apiFetch(`/api/logistics/${resource}/${row.id}`, { method: 'DELETE' }), `${kind} dihapus.`);
    if (!result) return;
    if (kind === 'Dock' && dockForm?.id === row.id) setDockForm(null);
    if (kind === 'Shift' && shiftForm?.id === row.id) setShiftForm(null);
    await load();
  };
  const masterActions = (kind, row, edit) => <div className="flex shrink-0 gap-1">
    <button type="button" onClick={() => edit(row)} aria-label={`Edit ${kind} ${row.name}`} title={`Edit ${kind}`} className={`${btn} border bg-white p-2`}><Pencil size={15} /></button>
    <button type="button" onClick={() => deleteMaster(kind, row)} disabled={Boolean(busy)} aria-label={`Hapus ${kind} ${row.name}`} title={`Hapus ${kind}`} className={`${btn} border border-red-200 bg-white p-2 text-red-700 hover:bg-red-50`}><Trash2 size={15} /></button>
  </div>;

  return <div className="space-y-4">
    <Title searchControl={searchControl} icon={Settings2} title="Kapasitas" subtitle="Master dock, shift, break, maksimum proses, dan kapasitas paralel." />
    <VehicleServiceRules {...{ docks, trucks, config, apiFetch, run, busy, load }} canEdit={canEditMaster || canManageMaster} />
    <DockMaintenance {...{ docks, config, apiFetch, run, busy, load }} canEdit={canEditMaster || canManageMaster} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-3">
          <strong>Master Dock</strong>
          {canAddMaster && !dockForm && <button type="button" onClick={openDockAdd} className={`${btn} bg-amber-500 px-2.5 py-1.5 text-xs text-white`}><Plus size={14}/>Tambah Dock</button>}
        </div>
        <div className="divide-y">{docks.filter((row) => matchesSearch(search, row.name, `Dock ${row.dock_number}`, row.activity_type, row.active ? "Aktif" : "Nonaktif")).map((row) => <div key={row.id} className="flex items-center gap-3 p-4">
          <span className="flex h-9 w-9 items-center justify-center rounded bg-amber-500 font-black text-white">{row.dock_number}</span>
          <div className="min-w-0 flex-1"><div className="truncate font-bold">{row.name}</div><div className="text-xs text-slate-500">{row.activity_type} · maksimal {row.max_time_minutes}m · kapasitas {row.capacity}</div></div>
          <Badge className={row.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}>{row.active ? 'Aktif' : 'Nonaktif'}</Badge>
          {canEditMaster && masterActions('Dock', row, openDockEdit)}
        </div>)}</div>
        {dockForm && <div className="space-y-3 border-t bg-slate-50 p-4">
          <div className="flex items-center justify-between"><strong className="text-sm">{dockForm.mode === 'edit' ? 'Edit Dock' : 'Tambah Dock'}</strong><button type="button" onClick={() => setDockForm(null)} className="rounded p-1 text-slate-500 hover:bg-slate-200"><X size={16}/></button></div>
          <div className="grid grid-cols-3 gap-2"><Field label="Nomor"><input type="number" className={inputClass} value={dockForm.values.dockNumber} onChange={(e) => setDockValue('dockNumber', e.target.value)}/></Field><div className="col-span-2"><Field label="Nama"><input className={inputClass} value={dockForm.values.name} onChange={(e) => setDockValue('name', e.target.value)}/></Field></div></div>
          <div className="grid grid-cols-3 gap-2"><Field label="Aktivitas"><select className={inputClass} value={dockForm.values.activityType} onChange={(e) => setDockValue('activityType', e.target.value)}><option value="both">Both</option><option value="loading">Loading</option><option value="unloading">Unloading</option></select></Field><Field label="Maks mnt"><input type="number" className={inputClass} value={dockForm.values.maxTimeMinutes} onChange={(e) => setDockValue('maxTimeMinutes', e.target.value)}/></Field><Field label="Kapasitas"><input type="number" className={inputClass} value={dockForm.values.capacity} onChange={(e) => setDockValue('capacity', e.target.value)}/></Field></div>
          {dockForm.mode === 'edit' && <label className="flex items-center gap-2 text-sm font-semibold text-slate-600"><input type="checkbox" checked={dockForm.values.active} onChange={(e) => setDockValue('active', e.target.checked)} className="h-4 w-4 accent-amber-500"/>Dock aktif</label>}
          <div className="flex gap-2"><button type="button" onClick={() => setDockForm(null)} className={`${btn} flex-1 border bg-white`}>Batal</button><button type="button" onClick={saveDock} disabled={!dockForm.values.name || busy === 'dock'} className={`${btn} flex-1 bg-amber-500 text-white`}><Save size={14}/>{dockForm.mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Dock'}</button></div>
        </div>}
      </Panel>

      <Panel className="overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b bg-slate-50 px-4 py-3">
          <strong>Master Shift & Break</strong>
          {canAddMaster && !shiftForm && <button type="button" onClick={openShiftAdd} className={`${btn} bg-amber-500 px-2.5 py-1.5 text-xs text-white`}><Plus size={14}/>Tambah Shift</button>}
        </div>
        <div className="divide-y">{shifts.filter((row) => matchesShift(search, row)).map((row) => <div key={row.id} className="flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1"><div className="flex justify-between gap-2"><strong className="truncate">{row.name}</strong><span className="font-mono text-sm">{shortTime(row.start_time)}–{shortTime(row.end_time)}</span></div><div className="mt-1 text-xs text-slate-500">{(row.breaks || []).map((item) => `${item.label} ${shortTime(item.start_time)}–${shortTime(item.end_time)}`).join(', ') || 'Tanpa break'} · kapasitas {row.capacity}</div></div>
          <Badge className={row.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}>{row.active ? 'Aktif' : 'Nonaktif'}</Badge>
          {canEditMaster && masterActions('Shift', row, openShiftEdit)}
        </div>)}</div>
        {shiftForm && <div className="space-y-3 border-t bg-slate-50 p-4">
          <div className="flex items-center justify-between"><strong className="text-sm">{shiftForm.mode === 'edit' ? 'Edit Shift & Break' : 'Tambah Shift & Break'}</strong><button type="button" onClick={() => setShiftForm(null)} className="rounded p-1 text-slate-500 hover:bg-slate-200"><X size={16}/></button></div>
          <Field label="Nama Shift"><input className={inputClass} value={shiftForm.values.name} onChange={(e) => setShiftValue('name', e.target.value)}/></Field>
          <div className="grid grid-cols-2 gap-2"><Field label="Mulai"><input type="time" className={inputClass} value={shiftForm.values.startTime} onChange={(e) => setShiftValue('startTime', e.target.value)}/></Field><Field label="Selesai"><input type="time" className={inputClass} value={shiftForm.values.endTime} onChange={(e) => setShiftValue('endTime', e.target.value)}/></Field></div>
          {shiftForm.values.breaks.map((item, index) => <div key={index} className="grid grid-cols-2 items-end gap-2 rounded border bg-white p-2">
            <Field label="Nama break"><input className={inputClass} value={item.label} onChange={(e) => editBreak(index, 'label', e.target.value)} /></Field>
            <button type="button" className={`${btn} justify-self-end border bg-white`} onClick={() => setShiftValue('breaks', shiftForm.values.breaks.filter((_, position) => position !== index))}>Hapus Break</button>
            <Field label="Break mulai"><input type="time" className={inputClass} value={item.startTime} onChange={(e) => editBreak(index, 'startTime', e.target.value)} /></Field>
            <Field label="Break selesai"><input type="time" className={inputClass} value={item.endTime} onChange={(e) => editBreak(index, 'endTime', e.target.value)} /></Field>
          </div>)}
          <button type="button" className={`${btn} border bg-white`} onClick={() => setShiftValue('breaks', [...shiftForm.values.breaks, { label: '', startTime: '', endTime: '' }])}><Plus size={14}/>Tambah Break</button>
          <Field label="Kapasitas"><input type="number" className={inputClass} value={shiftForm.values.capacity} onChange={(e) => setShiftValue('capacity', e.target.value)}/></Field>
          {shiftForm.mode === 'edit' && <label className="flex items-center gap-2 text-sm font-semibold text-slate-600"><input type="checkbox" checked={shiftForm.values.active} onChange={(e) => setShiftValue('active', e.target.checked)} className="h-4 w-4 accent-amber-500"/>Shift aktif</label>}
          <div className="flex gap-2"><button type="button" onClick={() => setShiftForm(null)} className={`${btn} flex-1 border bg-white`}>Batal</button><button type="button" onClick={saveShift} disabled={!shiftForm.values.name || busy === 'shift'} className={`${btn} flex-1 bg-amber-500 text-white`}><Save size={14}/>{shiftForm.mode === 'edit' ? 'Simpan Perubahan' : 'Simpan Shift'}</button></div>
        </div>}
      </Panel>
    </div>
  </div>;
}

function KpiModule({ search, searchControl, kpi, andon, date, setDate, mode, setMode }) {
  const metrics=kpi?.metrics||{};
  const rateLabel = (value) => value == null ? '–' : `${value}%`;
  const suppliers = (kpi?.suppliers || []).filter((row) => matchesSearch(search, row.id, row.name));
  const alerts = (andon?.alerts || []).filter((row) => matchesSearch(search, row.type, row.appointmentNumber, row.supplierName, row.reason));
  return <div className="space-y-4"><Title searchControl={searchControl} icon={BarChart3} title="KPI Logistik" subtitle="On-time arrival, waiting time, service time, turnaround, dan over-limit." actions={<div className="flex flex-wrap gap-2"><select aria-label="Periode KPI" className={`${inputClass} w-auto`} value={mode} onChange={(event) => setMode(event.target.value)}><option value="daily">Harian</option><option value="monthly">Bulan berjalan</option></select><input aria-label="Tanggal KPI" type="date" className={`${inputClass} w-auto`} value={date} onChange={(event) => event.target.value && setDate(event.target.value)} /></div>} /><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"><KpiCard label="On-time Arrival" value={metrics.arrivedCount ? rateLabel(metrics.onTimeArrivalRate) : "–"} icon={CheckCircle2} tone="emerald"/><KpiCard label="Rata-rata Tunggu" value={`${metrics.averageWaitMinutes||0}m`} icon={Clock3} tone="amber"/><KpiCard label="Rata-rata Proses" value={`${metrics.averageServiceMinutes||0}m`} icon={Activity} tone="blue"/><KpiCard label="Turnaround" value={`${metrics.averageTurnaroundMinutes||0}m`} icon={Route} tone="violet"/><KpiCard label="Over Limit" value={rateLabel(metrics.overLimitRate)} icon={AlertTriangle} tone="red"/><KpiCard label="Selesai Tepat Waktu" value={rateLabel(metrics.onTimeCompletionRate)} icon={CheckCircle2} tone="emerald"/><KpiCard label="Kepatuhan Jadwal" value={rateLabel(metrics.scheduleComplianceRate)} icon={ClipboardCheck} tone="blue"/><KpiCard label="Utilisasi Dock" value={rateLabel(metrics.dockUtilizationRate)} icon={Gauge} tone="violet"/><KpiCard label="Jadwal Bentrok" value={metrics.scheduleConflictCount ?? "–"} icon={AlertTriangle} tone="red"/><KpiCard label="No Show" value={metrics.noShowCount ?? "–"} icon={AlertTriangle} tone="red"/></div><Panel className="overflow-hidden"><div className="border-b bg-slate-50 px-4 py-3 font-bold">Per Supplier</div>{!suppliers.length?<div className="p-4"><Empty>Tidak ada data supplier yang cocok.</Empty></div>:<div className="overflow-x-auto"><table className="w-full min-w-[700px] text-sm"><thead><tr className="border-b text-left text-xs uppercase text-slate-400"><th className="p-3">Supplier</th><th>Operation</th><th>On-time</th><th>Avg Wait</th><th>Avg Service</th><th>Over Limit</th></tr></thead><tbody>{suppliers.map((row)=><tr key={row.id} className="border-b"><td className="p-3 font-bold">{row.name}</td><td>{row.operationCount}</td><td>{row.onTimeArrivalRate}%</td><td>{row.averageWaitMinutes}m</td><td>{row.averageServiceMinutes}m</td><td>{row.overLimitCount}</td></tr>)}</tbody></table></div>}</Panel>{alerts.length>0&&<Panel className="p-4"><h4 className="mb-3 font-bold text-red-700">Alert Aktif</h4><div className="grid gap-2 sm:grid-cols-2">{alerts.map((row)=><div key={`${row.type}-${row.id}`} className="rounded-lg border border-red-100 bg-red-50 p-3"><Badge className="bg-red-600 text-white">{row.type}</Badge><div className="mt-2 text-sm font-bold">{row.appointmentNumber}</div><div className="text-xs text-red-700">{row.supplierName} · {row.reason||'-'}</div></div>)}</div></Panel>}</div>;
}
function KpiCard({label,value,icon,tone}){const colors={emerald:'bg-emerald-50 text-emerald-700',amber:'bg-amber-50 text-amber-700',blue:'bg-blue-50 text-blue-700',violet:'bg-violet-50 text-violet-700',red:'bg-red-50 text-red-700'};return <Panel className="p-4"><span className={`inline-flex rounded-lg p-2 ${colors[tone]}`}>{React.createElement(icon,{size:18})}</span><div className="mt-3 text-2xl font-black">{value}</div><div className="text-xs text-slate-500">{label}</div></Panel>}

function AuditModule({ search, searchControl, auditRows, user }) {
  const visibleAuditRows = auditRows.filter((row) => matchesSearch(search, row.table_name, row.record_id, row.username, row.action, row.created_at));
  return <div className="space-y-4"><Title searchControl={searchControl} icon={ScrollText} title="Audit Log Logistik" subtitle="Memakai audit trail generik monitoring-supplier; tidak membuat sistem audit baru." actions={<a href="/audit" className={`${btn} border bg-white`}>Buka Audit Lengkap</a>} />{user?.role!=='admin'?<Panel className="p-4"><Empty>Audit lengkap hanya dapat dibuka oleh admin.</Empty></Panel>:<Panel className="overflow-hidden">{visibleAuditRows.length===0?<div className="p-4"><Empty>Tidak ada audit log yang cocok.</Empty></div>:<div className="divide-y">{visibleAuditRows.map((row)=><div key={row.id} className="flex flex-wrap items-center gap-3 p-4"><Badge className={row.action==='DELETE'?'bg-red-100 text-red-700':row.action==='INSERT'?'bg-emerald-100 text-emerald-700':'bg-blue-100 text-blue-700'}>{row.action}</Badge><div className="min-w-0 flex-1"><div className="font-bold">{row.table_name} #{row.record_id}</div><div className="text-xs text-slate-500">{row.username||'-'} · {new Date(row.created_at).toLocaleString('id-ID')}</div></div></div>)}</div>}</Panel>}</div>;
}

const andonClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const andonDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit',
});
const andonActiveStatuses = new Set(['ARRIVED', 'WAITING', 'CALLED', 'LATE', 'URGENT', 'HOLD']);
const andonOperationSteps = [
  { action: 'register', label: 'Datang di Gate', button: 'Catat kedatangan', time: 'arrival_time', icon: ScanLine },
  { action: 'start', label: 'Mulai (Start)', button: 'Mulai proses', time: 'start_time', icon: Play },
  { action: 'finish', label: 'Selesai', button: 'Catat selesai', time: 'finish_time', icon: CheckCircle2 },
  { action: 'exit', label: 'Keluar Gate', button: 'Catat keluar', time: 'exit_time', icon: LogOut },
];
const andonStepsByStatus = {
  ARRIVED: 1, WAITING: 1, CALLED: 1, LATE: 1, URGENT: 1, IN_PROGRESS: 2, COMPLETED: 3, EXITED: 4,
};

function AndonOperationDialog({ appointment, operation, execution, date, dock, dockUsage, canOperate, apiFetch, applyOperation, load, onBack, onClose }) {
  const [plate, setPlate] = useState('');
  const [confirmedPlate, setConfirmedPlate] = useState(false);
  const [reason, setReason] = useState('');
  const [requireReason, setRequireReason] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submitting = useRef(false);
  const summaryRef = useRef(null);
  const row = appointment || operation;
  const status = operation?.status || execution?.status || row?.status;
  const stepIndex = operation ? andonStepsByStatus[status]
    : appointment && canRegisterAtGate(appointment, date) ? 0 : undefined;
  const step = andonOperationSteps[stepIndex];
  const action = step?.action;
  const activity = row?.activity_type === 'loading' ? 'Loading (Muat)'
    : row?.activity_type === 'unloading' ? 'Unloading (Bongkar)' : 'Aktivitas belum ditentukan';
  const plannedPlate = appointment?.plate_number || operation?.planned_plate_number;
  const plateChanged = Boolean(plate.trim() && plannedPlate && normalizeSearch(plate) !== normalizeSearch(plannedPlate));
  const needsReason = action === 'finish' && (requireReason || execution?.overLimit || execution?.lateFinish);
  const blocked = action === 'start' && (
    (!dock || dock.active === false) ? 'Dock belum ditetapkan atau tidak aktif. Hubungi petugas Logistik.'
      : dockUsage >= (Number(dock.capacity) || 1) ? 'Dock sedang penuh. Tunggu proses kendaraan di dock selesai.' : ''
  );
  const invalid = action === 'register' ? (!normalizeSearch(plate) || (plateChanged && !confirmedPlate))
    : needsReason && !reason.trim();

  const submit = async (event) => {
    event.preventDefault();
    if (!canOperate || !step || invalid || blocked || submitting.current) return;
    submitting.current = true;
    setPending(true);
    setError('');
    setNotice('');
    try {
      const registering = action === 'register';
      const result = await apiFetch(registering ? '/api/logistics/operations/register' : `/api/logistics/operations/${operation.id}/transition`, {
        method: 'POST',
        suppressErrorToast: true,
        body: registering ? { appointmentId: appointment.id, actualPlate: plate.trim().toUpperCase(), method: 'officer' }
          : { action, expectedStatus: operation.status, overLimitReason: needsReason ? reason.trim() : undefined },
      });
      if (!result?.id) throw new Error('Status belum dapat dikonfirmasi. Periksa langkah terbaru sebelum mencoba lagi.');
      applyOperation(result, appointment);
      setNotice(`${step.label} tercatat.`);
      setReason('');
      setRequireReason(false);
      summaryRef.current?.focus();
    } catch (submitError) {
      if (action === 'finish' && (submitError.response?.code === 'OVER_LIMIT_REASON_REQUIRED'
        || /alasan over-limit/i.test(submitError.message))) setRequireReason(true);
      setError(submitError.message || 'Status belum dapat dikonfirmasi. Periksa langkah terbaru.');
      await load(true);
    } finally {
      submitting.current = false;
      setPending(false);
    }
  };

  return (
    <Modal title="Operasi Kendaraan" width="max-w-2xl" locked={pending} onClose={onClose}>
      <div className="space-y-5 p-4 text-slate-900 sm:p-6">
        {onBack && <button type="button" disabled={pending} onClick={onBack} className={`${btn} border bg-white`}>
          <ArrowLeft size={15} /> Kembali ke daftar
        </button>}
        {!row ? <Empty>Kendaraan ini tidak tersedia. Pilih kartu lain di papan.</Empty> : <>
          <div ref={summaryRef} tabIndex={-1} className="rounded-xl border border-slate-200 bg-slate-50 p-4 focus:outline-none">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-slate-600">{[row.customer_id || row.supplier_id, row.appointment_number].filter(Boolean).join(' · ')}</p>
                <p className="mt-1 font-mono text-2xl font-extrabold">{operation?.plate_number || plannedPlate || 'Pelat belum tercatat'}</p>
              </div>
              {status && <Badge status={status}>{status === 'NO_SHOW' ? 'No Show' : undefined}</Badge>}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              <span>{activity}</span>
              {dock && <span>Dock {dock.dock_number} · {dock.name}</span>}
              {scheduledTimeLabel(row, date) && <span>{scheduledTimeLabel(row, date)} WIB</span>}
              {operation?.queue_number != null && <strong className="font-mono text-slate-800">Q-{String(operation.queue_number).padStart(3, '0')}</strong>}
              {status === 'IN_PROGRESS' && execution?.timer && <span className="font-mono font-semibold">{execution.timer}</span>}
            </div>
          </div>
          <ol aria-label="Tahapan operasi" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {andonOperationSteps.map(({ action: key, label, time, icon: Icon }, index) => {
              const recorded = operation?.[time];
              const done = Boolean(recorded || index < stepIndex);
              const current = index === stepIndex;
              return <li key={key} aria-current={current ? 'step' : undefined}
                className={`min-w-0 rounded-lg border p-3 ${current ? 'border-blue-600 bg-blue-50 text-blue-900'
                  : done ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 text-slate-600'}`}>
                {React.createElement(done ? CheckCircle2 : Icon, { size: 18, 'aria-hidden': true })}
                <p className="mt-1.5 text-xs font-bold">{label}</p>
                <p className="mt-0.5 text-xs">{recorded ? `${andonClock.format(new Date(recorded)).slice(0, 5)} WIB`
                  : done ? 'Tercatat' : current ? 'Langkah saat ini' : 'Menunggu'}</p>
              </li>;
            })}
          </ol>
          {notice && <p role="status" className="text-sm font-semibold text-emerald-700">{notice}</p>}
          {error && <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm font-semibold text-rose-800">{error}</p>}
          {canOperate && step ? <form onSubmit={submit} className="space-y-3 border-t border-slate-200 pt-4">
            {action === 'register' && <>
              <Field label="Nomor polisi aktual" hint="Cocokkan pelat kendaraan yang sedang berada di gate.">
                <input className={`${inputClass} font-mono uppercase`} value={plate} required disabled={pending} maxLength={24}
                  placeholder="Contoh B 9201 TCG" onChange={(event) => { setPlate(event.target.value); setConfirmedPlate(false); }} />
              </Field>
              {plateChanged && <label className="flex items-start gap-2 rounded-md bg-amber-50 p-3 text-sm text-amber-900">
                <input type="checkbox" className="mt-1" checked={confirmedPlate} disabled={pending}
                  onChange={(event) => setConfirmedPlate(event.target.checked)} />
                Saya sudah memeriksa pelat aktual yang berbeda dari jadwal.
              </label>}
            </>}
            {needsReason && <Field label="Alasan over-limit">
              <textarea className={inputClass} rows={2} required disabled={pending} value={reason}
                onChange={(event) => setReason(event.target.value)} />
            </Field>}
            {blocked && <p className="rounded-md bg-amber-50 p-3 text-sm font-semibold text-amber-900">{blocked}</p>}
            <button type="submit" disabled={pending || invalid || Boolean(blocked)} className={`${btn} min-h-11 w-full bg-blue-700 text-white hover:bg-blue-800 sm:w-auto`}>
              {pending ? <><Loader2 size={16} className="animate-spin" /> Menyimpan…</> : <><step.icon size={16} /> {step.button}</>}
            </button>
          </form> : <p className="border-t border-slate-200 pt-4 text-sm text-slate-600">
            {!canOperate ? 'Akun ini memiliki akses lihat.'
              : status === 'EXITED' ? 'Seluruh langkah sudah tercatat.'
                : status === 'HOLD' ? 'Kendaraan ditahan. Hubungi petugas Logistik untuk penanganan.'
                  : 'Tidak ada langkah yang dapat dijalankan untuk jadwal ini.'}
          </p>}
        </>}
      </div>
    </Modal>
  );
}

function attachAndonExecution(entry, operationsByAppointment, now, date, docks, config) {
  const live = operationsByAppointment.get(String(entry.row.id));
  const dock = docks.find((item) => String(item.id) === String(live?.dock_id ?? entry.row.dock_id));
  const execution = getAndonExecution(entry.row, live, now, date, dock, config);
  return {
    ...entry,
    execution,
    row: live ? { ...entry.row, plate_number: live.plate_number || entry.row.plate_number, status: live.status } : entry.row,
  };
}

function AndonScreen({ onClose, appointments, operations, docks, shifts, config, now, onOpenHelp, scheduleColors,
  canOperate, apiFetch, applyOperation, load }) {
  const [search, setSearch] = useState('');
  const [activity, setActivity] = useState('all');
  const [conflictOnly, setConflictOnly] = useState(false);
  const [nextDayOnly, setNextDayOnly] = useState(false);
  const [detail, setDetail] = useState(null);
  const screenRef = useRef(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState('');
  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === screenRef.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  const toggleFullscreen = async () => {
    const screen = screenRef.current;
    if (!screen) return;
    setFullscreenError('');
    try {
      if (document.fullscreenElement === screen) await document.exitFullscreen();
      else if (screen.requestFullscreen) await screen.requestFullscreen();
      else setFullscreenError('Layar penuh tidak tersedia di browser ini.');
    } catch {
      setFullscreenError('Browser tidak mengizinkan layar penuh.');
    }
  };
  const openHelp = async () => {
    if (document.fullscreenElement === screenRef.current) {
      try { await document.exitFullscreen(); }
      catch { setFullscreenError('Keluar dari layar penuh untuk membuka bantuan.'); return; }
    }
    onOpenHelp?.();
  };
  const date = andonDate.format(now);
  const clock = andonClock.format(now);
  const [hour, minute] = clock.split(':').map(Number);
  const dayOperations = operations.filter((row) => shortDate(row.operation_date) === date);
  const liveByAppointment = new Map(operations.filter((row) => row.appointment_id != null)
    .map((row) => [String(row.appointment_id), row]));
  const { items, endMinute } = getAndonSchedule(appointments, date);
  const conflicts = getScheduleConflicts(items, docks);
  const offShift = getOffShiftWindows(shifts, endMinute);
  const maintenance = getDockMaintenanceWindows(config, date, 0, endMinute);
  const scheduled = items.map((item) => attachAndonExecution(item, liveByAppointment, now, date, docks, config));
  const dockUsage = new Map(docks.map((dock) => [String(dock.id), operations.filter(
    (row) => row.status === 'IN_PROGRESS' && String(row.dock_id) === String(dock.id)
  ).length]));
  const activeDocks = new Set(docks.filter((dock) => dock.active !== false).map((dock) => String(dock.id)));
  const scheduledIds = new Set(scheduled.filter(({ row }) => activeDocks.has(String(row.dock_id))).map(({ row }) => String(row.id)));
  const queue = dayOperations.filter((row) => andonActiveStatuses.has(row.status)
    || (['IN_PROGRESS', 'COMPLETED'].includes(row.status) && !scheduledIds.has(String(row.appointment_id))))
    .sort((left, right) => Number(left.queue_number) - Number(right.queue_number));
  const matchesFilter = (row, execution, appointmentId) => isAndonUrgent(row, execution)
    || ((activity === 'all' || String(row.activity_type || '').toLowerCase() === activity)
      && matchesBooking(search, row)
      && (!conflictOnly || conflicts.has(String(appointmentId)))
      && (!nextDayOnly || isAndonNextDay(row, date)));
  const visibleSchedule = scheduled.filter(({ row, execution }) => matchesFilter(row, execution, row.id));
  const visibleQueue = queue.filter((row) => matchesFilter(row, null, row.appointment_id));
  const unplannedUrgent = new Map(scheduled.filter(({ row, execution }) => isAndonUrgent(row, execution)
    && !scheduledIds.has(String(row.id))).map((entry) => [String(entry.row.id), entry]));
  for (const row of appointments) {
    const key = String(row.id);
    if (shortDate(row.planned_date) !== date || !isAndonUrgent(row) || scheduledIds.has(key) || unplannedUrgent.has(key)) continue;
    const dock = docks.find((item) => String(item.id) === String(row.dock_id));
    unplannedUrgent.set(key, { row, execution: getAndonExecution(row, liveByAppointment.get(key), now, date, dock, config) });
  }
  for (const row of queue) {
    if (!isAndonUrgent(row) || scheduledIds.has(String(row.appointment_id))) continue;
    const dock = docks.find((item) => String(item.id) === String(row.dock_id));
    unplannedUrgent.set(row.appointment_id == null ? `queue:${row.id}` : String(row.appointment_id),
      { row, operation: row, execution: getAndonExecution(row, row, now, date, dock, config) });
  }
  const urgentCount = scheduled.filter(({ row, execution }) => scheduledIds.has(String(row.id)) && isAndonUrgent(row, execution)).length
    + unplannedUrgent.size;
  const singleVehicle = detail?.type === 'appointment' || detail?.type === 'operation';
  const selectedOperation = detail?.type === 'operation' ? operations.find((row) => String(row.id) === String(detail.id))
    : detail?.type === 'appointment' ? liveByAppointment.get(String(detail.id)) : undefined;
  const selectedAppointmentId = detail?.type === 'appointment' ? detail.id : selectedOperation?.appointment_id;
  const selectedAppointment = selectedAppointmentId == null ? undefined
    : appointments.find((row) => String(row.id) === String(selectedAppointmentId));
  const selectedDock = singleVehicle ? docks.find((row) => String(row.id) === String(selectedOperation?.dock_id ?? selectedAppointment?.dock_id)) : undefined;
  const selectedRow = selectedAppointment || selectedOperation;
  const selectedExecution = selectedRow ? getAndonExecution(selectedRow, selectedOperation, now, date, selectedDock, config) : undefined;
  const detailItems = !detail || singleVehicle ? []
    : detail.type === 'dock' ? visibleSchedule.filter(({ row }) => String(row.dock_id) === String(detail.id))
      : detail.type === 'sequence' ? detail.ids.flatMap((id) => scheduled.filter(({ row }) => String(row.id) === id))
        : detail.type === 'urgent' ? [...unplannedUrgent.values()] : visibleQueue.map((row) => {
          const dock = docks.find((item) => String(item.id) === String(row.dock_id));
          return { row, operation: row, execution: getAndonExecution(row, row, now, date, dock, config) };
        });
  const counts = [
    ['Terjadwal', scheduled.length, 'text-slate-100'],
    ['Datang', dayOperations.length, 'text-cyan-300'],
    ['Sedang Proses', dayOperations.filter((row) => row.status === 'IN_PROGRESS').length, 'text-blue-300'],
    ['Terlambat', scheduled.filter(({ execution }) => execution.status === 'LATE').length, 'text-amber-300'],
    ['No Show', scheduled.filter(({ execution }) => execution.status === 'NO_SHOW').length, 'text-rose-300'],
    ['Urgent', urgentCount, 'text-rose-300'],
    ['Over Limit', scheduled.filter(({ execution }) => execution.overLimit).length, 'text-orange-300'],
  ];

  return (
    <div ref={screenRef} data-andon-tv className="fixed inset-0 z-[100] flex min-w-0 flex-col overflow-hidden bg-slate-950 text-white">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-700 bg-[#163766] px-3 py-3 sm:px-5">
        <div className="min-w-0 flex-1 basis-56">
          <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200">Andon TV</p>
          <h1 className="text-base font-extrabold leading-tight sm:text-xl">Loading &amp; Unloading Operational Control</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <time className="mr-1 whitespace-nowrap font-mono text-lg font-bold tabular-nums sm:text-2xl">
            {clock} <span className="text-xs font-semibold text-blue-200">WIB</span>
          </time>
          <button type="button" onClick={toggleFullscreen}
            aria-label={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            title={fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 p-2 text-xs font-semibold hover:bg-white/15">
            {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
            <span className="hidden xl:inline">{fullscreen ? 'Keluar layar penuh' : 'Layar penuh'}</span>
          </button>
          <button type="button" onClick={openHelp} aria-label="Bantuan SOP - Logistics - Andon TV"
            className="rounded-md border border-white/25 p-2 hover:bg-white/15"><HelpCircle size={18} /></button>
          <button type="button" onClick={onClose} aria-label="Tutup Andon TV"
            className="rounded-md border border-white/25 p-2 hover:bg-white/15"><X size={18} /></button>
        </div>
      </header>
      {fullscreenError && <p role="status" className="shrink-0 bg-rose-950 px-4 py-2 text-xs text-rose-100">{fullscreenError}</p>}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3 py-2 sm:px-5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-xs">
          {counts.map(([label, value, color]) => (
            <span key={label} className="whitespace-nowrap text-slate-300">
              {label} <strong className={`ml-0.5 font-mono tabular-nums ${color}`}>{value}</strong>
            </span>
          ))}
        </div>
        <AndonActivityLegend execution offShift={offShift.length > 0} maintenance={maintenance.length > 0}
          activity={activity} onActivityChange={setActivity}
          conflictOnly={conflictOnly} onConflictToggle={() => setConflictOnly((value) => !value)}
          nextDayOnly={nextDayOnly} onNextDayToggle={() => setNextDayOnly((value) => !value)} />
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {visibleQueue.length > 0 && (
            <button type="button" onClick={() => setDetail({ type: 'queue' })} className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-800">
              Antrean {visibleQueue.length}
            </button>
          )}
          {unplannedUrgent.size > 0 && (
            <button type="button" onClick={() => setDetail({ type: 'urgent' })}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-500/70 bg-red-950 px-2.5 py-1.5 text-xs font-bold text-red-100">
              <AndonUrgentMark /> Urgent luar papan {unplannedUrgent.size}
            </button>
          )}
          <time dateTime={date} className="whitespace-nowrap font-mono text-xs text-slate-400">{date}</time>
          <LogisticsSearch label="Cari Andon TV" value={search} onChange={setSearch} placeholder="Kode supplier atau nomor polisi" />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-2 sm:p-3">
        <AndonBoard docks={docks} items={visibleSchedule} boardDate={date}
          endMinute={endMinute} currentMinute={hour * 60 + minute} colors={scheduleColors} conflicts={conflicts}
          showExecution liveClock fitToScreen dockUsage={dockUsage} breaks={[...offShift, ...maintenance]}
          onItemClick={(row) => setDetail({ type: 'appointment', id: row.id })}
          onStackClick={(rows, selected) => setDetail({ type: 'appointment', id: selected.id,
            back: { type: 'sequence', ids: rows.map((row) => String(row.id)), name: 'Urutan jadwal dock' } })}
          onDockClick={(dock) => setDetail({ type: 'dock', id: dock.id, name: `Dock ${dock.dock_number}` })} />
      </div>
      {singleVehicle && <AndonOperationDialog key={`${detail.type}:${detail.id}`} appointment={selectedAppointment}
        operation={selectedOperation} execution={selectedExecution} date={date} dock={selectedDock}
        dockUsage={dockUsage.get(String(selectedDock?.id))} canOperate={canOperate}
        apiFetch={apiFetch} load={load} applyOperation={applyOperation}
        onBack={detail.back ? () => setDetail(detail.back) : undefined} onClose={() => setDetail(null)} />}
      {detail && !singleVehicle && <Modal onClose={() => setDetail(null)} title={detail.name
        || (detail.type === 'urgent' ? 'Urgent luar papan' : 'Antrean Aktif')}>
        <div className="grid gap-2 p-4 text-slate-900 sm:grid-cols-3 lg:grid-cols-4">
          {!detailItems.length && <p className="text-sm text-slate-600">Belum ada kegiatan sesuai filter.</p>}
          {detailItems.map(({ row, execution, operation }) => (
            <AndonVehicle key={row.id} row={row} colors={scheduleColors} execution={execution} flagUrgent boardDate={date}
              conflicts={conflicts.get(String(operation ? operation.appointment_id : row.id))} className="px-2 py-1.5"
              onClick={() => setDetail({ type: operation ? 'operation' : 'appointment', id: row.id, back: detail })} />
          ))}
        </div>
      </Modal>}
    </div>
  );
}
