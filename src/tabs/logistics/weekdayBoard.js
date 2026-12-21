const dayMs = 86400000;
const minutes = (time) => {
  const [hour, minute] = String(time || '').slice(0, 5).split(':').map(Number);
  return hour * 60 + minute;
};
const moveDay = (date, days) => new Date(Date.parse(date) + days * dayMs).toISOString().slice(0, 10);
const hiddenStatuses = new Set(['CANCELLED', 'REJECTED']);

export function buildWeekdayBoard({ today, weekday, shift, docks, masters, appointments, holidays = [] }) {
  const todayWeekday = new Date(today).getUTCDay();
  const date = moveDay(today, ((weekday + 6) % 7) - ((todayWeekday + 6) % 7));
  const isToday = date === today;
  const holiday = (Array.isArray(holidays) ? holidays : []).some((item) => String(item).slice(0, 10) === date);
  if (!shift) return { date, isToday, holiday, rows: [] };

  const start = minutes(shift.start_time);
  const endTime = minutes(shift.end_time);
  const overnight = shift.crosses_midnight || endTime <= start;
  const end = endTime + (overnight ? 1440 : 0);
  const activeDocks = new Set(docks.filter((dock) => dock.active).map((dock) => String(dock.id)));
  const consumed = new Set();
  const projected = holiday ? [] : masters.flatMap((master) => {
    if (master.active === false || Number(master.weekday) !== weekday || !activeDocks.has(String(master.dock_id))
      || String(master.shift_id) !== String(shift.id)) return [];
    const plannedDate = overnight && minutes(master.planned_start_time) < start ? moveDay(date, 1) : date;
    const matching = appointments.filter((item) => String(item.master_schedule_id) === String(master.id)
      && [plannedDate, date].includes(String(item.planned_date).slice(0, 10)));
    const actual = matching.find((item) => String(item.planned_date).slice(0, 10) === plannedDate) || matching[0];
    if (actual) {
      matching.forEach((item) => consumed.add(String(item.id)));
      if (hiddenStatuses.has(actual.status)) return [];
      return [{ ...actual, isRoutine: true }];
    }
    return [{ ...master, id: `master-${master.id}`, planned_date: plannedDate, status: 'ROUTINE', isRoutine: true }];
  });

  const currentAppointments = appointments.filter((row) => {
    if (consumed.has(String(row.id)) || hiddenStatuses.has(row.status) || !activeDocks.has(String(row.dock_id))) return false;
    const offset = (Date.parse(String(row.planned_date).slice(0, 10)) - Date.parse(date)) / 60000;
    if (holiday && row.master_schedule_id && offset >= 0) return false;
    const from = minutes(row.planned_start_time);
    const to = minutes(row.planned_end_time);
    return Number.isFinite(from) && Number.isFinite(to) && offset + from < end
      && offset + to + (row.ends_next_day || to <= from ? 1440 : 0) > start;
  });
  return { date, isToday, holiday, rows: [...projected, ...currentAppointments] };
}
