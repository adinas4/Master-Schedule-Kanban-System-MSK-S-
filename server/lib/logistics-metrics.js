import { buildAppointmentWindow, parseTimeMinutes } from "./logistics-slot.js";

const dayMinutes = 1440;
const wibOffset = 7 * 60;
const toMinute = (time) => time ? Date.parse(time) / 60000 + wibOffset : NaN;
const minuteOn = (date) => Date.parse(`${date}T00:00:00Z`) / 60000;
const overlap = (left, right) => Math.max(0, Math.min(left.end, right.end) - Math.max(left.start, right.start));

function mergeWindows(windows) {
  const merged = [];
  for (const window of windows.sort((a, b) => a.start - b.start)) {
    const last = merged.at(-1);
    if (last && window.start <= last.end) last.end = Math.max(last.end, window.end);
    else merged.push({ ...window });
  }
  return merged;
}

function withoutBreaks(window, breaks) {
  return breaks.reduce((windows, pause) => windows.flatMap((part) => {
    if (!overlap(part, pause)) return [part];
    return [
      { start: part.start, end: Math.min(pause.start, part.end) },
      { start: Math.max(pause.end, part.start), end: part.end },
    ].filter(({ start, end }) => end > start);
  }), [window]);
}

export function dockUtilizationRate({ dateFrom, dateTo, docks, shifts, holidays, weekdays, operations, maintenance = [], now = new Date() }) {
  const from = minuteOn(dateFrom);
  const through = Math.min(minuteOn(dateTo) + dayMinutes, toMinute(now));
  if (!(through > from) || !docks.length) return null;
  const capacityByDock = new Map(docks.map((dock) => [String(dock.id), Number(dock.capacity) || 1]));
  const windows = [];
  const holidaySet = new Set((holidays || []).map((value) => String(value).slice(0, 10)));
  const workingDays = weekdays || [1, 2, 3, 4, 5];
  for (let day = from - dayMinutes; day < through; day += dayMinutes) {
    const calendarDay = new Date(day * 60000);
    if (!workingDays.includes(calendarDay.getUTCDay()) || holidaySet.has(calendarDay.toISOString().slice(0, 10))) continue;
    for (const shift of shifts) {
      if (shift.active === false || shift.is_legacy_break) continue;
      const startTime = parseTimeMinutes(shift.start_time);
      const endTime = parseTimeMinutes(shift.end_time);
      if (startTime == null || endTime == null) continue;
      const overnight = shift.crosses_midnight || endTime <= startTime;
      const start = Math.max(from, day + startTime);
      const end = Math.min(through, day + endTime + (overnight ? dayMinutes : 0));
      if (end <= start) continue;
      const breaks = (shift.effective_breaks || shift.breaks || []).flatMap((pause) => {
        const pauseStart = parseTimeMinutes(pause.start_time);
        const pauseEnd = parseTimeMinutes(pause.end_time);
        if (pauseStart == null || pauseEnd == null) return [];
        const begin = day + pauseStart + (overnight && pauseStart < startTime ? dayMinutes : 0);
        let finish = day + pauseEnd + (overnight && pauseEnd < startTime ? dayMinutes : 0);
        if (finish <= begin) finish += dayMinutes;
        return [{ start: begin, end: finish }];
      });
      windows.push(...withoutBreaks({ start, end }, breaks));
    }
  }
  const availableWindows = mergeWindows(windows);
  const availableByDock = new Map();
  let capacityMinutes = 0;
  for (const [id, capacity] of capacityByDock) {
    const blocked = maintenance.filter((entry) => String(entry.dockId) === id).flatMap((entry) => {
      const slot = buildAppointmentWindow({ date: entry.date, startTime: entry.startTime, endTime: entry.endTime });
      return slot ? [{ start: slot.startAt, end: slot.endAt }] : [];
    });
    const windowsForDock = availableWindows.flatMap((window) => withoutBreaks(window, blocked));
    availableByDock.set(id, windowsForDock);
    capacityMinutes += capacity * windowsForDock.reduce((sum, slot) => sum + slot.end - slot.start, 0);
  }
  if (!capacityMinutes) return null;
  let usedMinutes = 0;
  for (const row of operations) {
    const dockWindows = availableByDock.get(String(row.dock_id));
    if (!dockWindows) continue;
    const start = toMinute(row.start_time);
    const end = toMinute(row.finish_time || (row.status === "IN_PROGRESS" ? now : null));
    if (!(end > start)) continue;
    usedMinutes += dockWindows.reduce((sum, slot) => sum + overlap(slot, { start, end }), 0);
  }
  return Math.round(usedMinutes / capacityMinutes * 1000) / 10;
}

export function scheduleConflictCount(bookings, docks) {
  const capacities = new Map(docks.map(({ id, capacity }) => [String(id), Number(capacity) || 1]));
  const groups = new Map();
  const conflicts = new Set();
  for (const row of bookings) {
    const slot = buildAppointmentWindow({
      date: String(row.planned_date).slice(0, 10), startTime: row.planned_start_time,
      endTime: row.planned_end_time, endsNextDay: row.ends_next_day,
    });
    if (!slot) continue;
    const dock = String(row.dock_id);
    const targets = [];
    if (capacities.has(dock)) targets.push([`dock:${dock}`, capacities.get(dock)]);
    if (row.truck_id) targets.push([`truck:${row.truck_id}`, 1]);
    for (const [key, capacity] of targets) {
      if (!groups.has(key)) groups.set(key, { capacity, slots: [] });
      groups.get(key).slots.push({ ...slot, id: String(row.id) });
    }
  }
  for (const { capacity, slots } of groups.values()) {
    let active = [];
    for (const slot of slots.sort((a, b) => a.startAt - b.startAt)) {
      active = active.filter((previous) => previous.endAt > slot.startAt);
      active.push(slot);
      if (active.length > capacity) for (const item of active) conflicts.add(item.id);
    }
  }
  return conflicts.size;
}
