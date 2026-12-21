import { dayMinutes, tickLabel } from './andonSchedule.js';

const expectedStatuses = new Set(['SCHEDULED', 'CONFIRMED', 'IN_TRANSIT', 'LATE', 'URGENT']);
const timestamp = (value) => value ? Date.parse(value) : NaN;
const clockOf = (ms) => Number.isFinite(ms)
  ? tickLabel(Math.floor((ms / 60000 + 7 * 60) % dayMinutes))
  : null;
const secondsLabel = (value) => [Math.floor(value / 3600), Math.floor(value / 60) % 60, value % 60]
  .map((part) => String(part).padStart(2, '0')).join(':');
const minutesFrom = (time) => {
  const match = /^(\d{2}):(\d{2})/.exec(String(time || ''));
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
};

export const getLogisticsVehicleRule = (config, truckType) => config.vehicle_rules?.[String(truckType || '').trim().toUpperCase()];
export const logisticsServiceLimit = (config, dock, activity, truckType) => {
  const fallback = activity === 'loading' ? config.default_loading_minutes : config.default_unloading_minutes;
  return Math.min(Number(dock?.max_time_minutes || fallback) || 120,
    Number(getLogisticsVehicleRule(config, truckType)?.[activity]) || Infinity);
};

export function getAndonExecution(row, operation, now, boardDate, dock, config) {
  const planDate = String(row.planned_date || '').slice(0, 10);
  const from = minutesFrom(row.planned_start_time);
  const to = minutesFrom(row.planned_end_time);
  const planMidnight = timestamp(`${planDate}T00:00:00+07:00`);
  const planStart = planMidnight + from * 60000;
  const planEnd = planMidnight + (to + (row.ends_next_day || to < from ? dayMinutes : 0)) * 60000;
  const boardMidnight = timestamp(`${boardDate}T00:00:00+07:00`);
  const arrived = timestamp(operation?.arrival_time);
  const started = timestamp(operation?.start_time);
  const finished = timestamp(operation?.finish_time);
  const exited = timestamp(operation?.exit_time);
  const current = now.getTime();
  const tolerance = Math.max(0, Number(config.arrival_tolerance_minutes) || 0) * 60000;
  const limit = logisticsServiceLimit(config, dock, row.activity_type, operation?.truck_type || row.truck_type);
  let status = operation?.status || row.status;
  if (!operation && expectedStatuses.has(status) && current > planEnd + tolerance) status = 'NO_SHOW';
  else if (!operation && expectedStatuses.has(status) && status !== 'URGENT' && current > planStart + tolerance) status = 'LATE';
  const isRunning = status === 'IN_PROGRESS' && Number.isFinite(started);
  const actualEnd = Number.isFinite(finished) ? finished : (isRunning ? current : NaN);
  const durationMs = actualEnd - started;
  const deadline = started + limit * 60000;
  const exceeded = Number.isFinite(actualEnd) && actualEnd > deadline;
  const lateFinish = Number.isFinite(actualEnd) && Number.isFinite(planEnd) && actualEnd > planEnd;
  const overLimit = exceeded || (!Number.isFinite(durationMs) && Boolean(operation?.over_limit_reason));
  const actual = Number.isFinite(started) && durationMs > 0 ? {
    start: (started - boardMidnight) / 60000,
    end: (actualEnd - boardMidnight) / 60000,
    overFrom: exceeded ? (Math.max(started, deadline) - boardMidnight) / 60000 : null,
  } : null;
  return {
    status,
    arrival: clockOf(arrived),
    start: clockOf(started),
    finish: clockOf(finished),
    exit: clockOf(exited),
    limit: Number.isFinite(started) ? limit : null,
    timer: durationMs >= 0 ? secondsLabel(Math.floor(durationMs / 1000)) : null,
    overLimit,
    lateFinish,
    overMinutes: exceeded ? Math.ceil((actualEnd - deadline) / 60000) : null,
    actual,
  };
}

export function getShiftBreakWindows(shift, startMinute, endMinute) {
  if (!shift) return [];
  return (shift.effective_breaks || shift.breaks || []).flatMap((record) => {
    let start = minutesFrom(record.start_time);
    let end = minutesFrom(record.end_time);
    if (endMinute > dayMinutes && start < startMinute) start += dayMinutes;
    if (end <= start) end += dayMinutes;
    start = Math.max(start, startMinute);
    end = Math.min(end, endMinute);
    return end > start ? [{ start, end, label: record.label || 'Istirahat' }] : [];
  });
}

export function getDockMaintenanceWindows(config, date, startMinute, endMinute) {
  return (config.dock_maintenance || []).flatMap((entry) => {
    const offset = (Date.parse(entry.date) - Date.parse(date)) / 60000;
    const from = minutesFrom(entry.startTime);
    const to = minutesFrom(entry.endTime);
    const start = Math.max(startMinute, offset + from);
    const end = Math.min(endMinute, offset + to + (to < from ? dayMinutes : 0));
    return end > start ? [{ start, end, dockId: entry.dockId, label: entry.label || 'Maintenance', kind: 'maintenance' }] : [];
  });
}

export function getOffShiftWindows(shifts, endMinute) {
  const operating = shifts.filter((shift) => shift.active && !shift.is_legacy_break);
  if (!operating.length) return [];
  const windows = operating.flatMap((shift) => {
    const start = minutesFrom(shift.start_time);
    const finish = minutesFrom(shift.end_time);
    if (!Number.isFinite(start) || !Number.isFinite(finish)) return [];
    const end = finish + (shift.crosses_midnight || finish <= start ? dayMinutes : 0);
    const breaks = getShiftBreakWindows(shift, start, end).sort((a, b) => a.start - b.start);
    const segments = [];
    let cursor = start;
    for (const pause of breaks) {
      if (pause.start > cursor) segments.push({ start: cursor, end: pause.start });
      cursor = Math.max(cursor, pause.end);
    }
    if (end > cursor) segments.push({ start: cursor, end });
    return [-dayMinutes, 0, dayMinutes].flatMap((offset) => segments.map((slot) => ({
      start: Math.max(0, slot.start + offset), end: Math.min(endMinute, slot.end + offset),
    }))).filter((slot) => slot.end > slot.start);
  }).sort((a, b) => a.start - b.start);
  const inactive = [];
  let cursor = 0;
  for (const slot of windows) {
    if (slot.start > cursor) inactive.push({ start: cursor, end: slot.start, label: 'Di luar jam operasi shift', kind: 'off-shift' });
    cursor = Math.max(cursor, slot.end);
  }
  if (cursor < endMinute) inactive.push({ start: cursor, end: endMinute, label: 'Di luar jam operasi shift', kind: 'off-shift' });
  return inactive;
}
