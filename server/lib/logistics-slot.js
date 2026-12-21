const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})(?::\d{2})?$/;

export const parseTimeMinutes = (value) => {
  const match = String(value || "").trim().match(TIME_PATTERN);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return hour * 60 + minute;
};

export const formatTimeMinutes = (value) => {
  const normalized = ((Number(value) % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
};

const parseDateEpoch = (value) => {
  const match = String(value || "").match(DATE_PATTERN);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const result = Date.UTC(year, month - 1, day) / 60000;
  const check = new Date(result * 60000);
  if (
    check.getUTCFullYear() !== year
    || check.getUTCMonth() !== month - 1
    || check.getUTCDate() !== day
  ) return null;
  return result;
};

export const buildAppointmentWindow = ({ date, startTime, endTime, endsNextDay = false }) => {
  const dayStart = parseDateEpoch(date);
  const start = parseTimeMinutes(startTime);
  const end = parseTimeMinutes(endTime);
  if (dayStart == null || start == null || end == null) return null;
  const startAt = dayStart + start;
  let endAt = dayStart + end;
  if (endsNextDay || end <= start) endAt += 1440;
  if (endAt <= startAt) return null;
  return { startAt, endAt, durationMinutes: endAt - startAt };
};

export const windowsOverlap = (left, right, bufferMinutes = 0) => (
  left.startAt < right.endAt + bufferMinutes
  && left.endAt > right.startAt - bufferMinutes
);

export const peakOccupiedSlots = (candidate, occupied, bufferMinutes = 0) => {
  const events = [];
  for (const window of occupied) {
    const start = Math.max(candidate.startAt, window.startAt - bufferMinutes);
    const end = Math.min(candidate.endAt, window.endAt + bufferMinutes);
    if (end > start) events.push([start, 1], [end, -1]);
  }
  events.sort((left, right) => left[0] - right[0] || left[1] - right[1]);
  let current = 0;
  let peak = 0;
  for (const [, change] of events) {
    current += change;
    peak = Math.max(peak, current);
  }
  return peak;
};

const toShiftMinute = (value, shiftStart, crossesMidnight) => {
  const minute = parseTimeMinutes(value);
  if (minute == null) return null;
  if (crossesMidnight && minute < shiftStart) return minute + 1440;
  return minute;
};

export const validateWindowAgainstShift = ({
  startTime,
  endTime,
  endsNextDay = false,
  shift,
  breaks = [],
}) => {
  const issues = [];
  const shiftStart = parseTimeMinutes(shift?.start_time ?? shift?.startTime);
  const rawShiftEnd = parseTimeMinutes(shift?.end_time ?? shift?.endTime);
  const crossesMidnight = Boolean(shift?.crosses_midnight ?? shift?.crossesMidnight);
  if (shiftStart == null || rawShiftEnd == null) {
    return { valid: false, issues: ["Jam shift tidak valid."] };
  }
  const shiftEnd = rawShiftEnd + (crossesMidnight || rawShiftEnd <= shiftStart ? 1440 : 0);
  const start = toShiftMinute(startTime, shiftStart, crossesMidnight);
  let end = toShiftMinute(endTime, shiftStart, crossesMidnight);
  if (start == null || end == null) return { valid: false, issues: ["Jam appointment tidak valid."] };
  if (endsNextDay && end < 1440) end += 1440;
  if (end <= start) end += 1440;

  if (start < shiftStart || end > shiftEnd) {
    issues.push("Appointment berada di luar jam shift.");
  }

  breaks.forEach((period) => {
    const breakStart = toShiftMinute(
      period.start_time ?? period.startTime,
      shiftStart,
      crossesMidnight,
    );
    let breakEnd = toShiftMinute(
      period.end_time ?? period.endTime,
      shiftStart,
      crossesMidnight,
    );
    if (breakStart == null || breakEnd == null) return;
    if (Boolean(period.crosses_midnight ?? period.crossesMidnight) && breakEnd < 1440) breakEnd += 1440;
    if (breakEnd <= breakStart) breakEnd += 1440;
    if (start < breakEnd && end > breakStart) {
      issues.push(`Appointment melintasi ${period.label || "break"}.`);
    }
  });

  return { valid: issues.length === 0, issues, start, end, shiftStart, shiftEnd };
};

export const buildAvailableStarts = ({
  date,
  shift,
  breaks = [],
  occupied = [],
  durationMinutes,
  intervalMinutes,
  bufferMinutes = 0,
  capacity = 1,
}) => {
  const shiftStart = parseTimeMinutes(shift?.start_time ?? shift?.startTime);
  const rawShiftEnd = parseTimeMinutes(shift?.end_time ?? shift?.endTime);
  const crossesMidnight = Boolean(shift?.crosses_midnight ?? shift?.crossesMidnight);
  if (shiftStart == null || rawShiftEnd == null || durationMinutes <= 0 || intervalMinutes <= 0) return [];
  const shiftEnd = rawShiftEnd + (crossesMidnight || rawShiftEnd <= shiftStart ? 1440 : 0);
  const starts = [];
  const dayStart = parseDateEpoch(date);
  if (dayStart == null) return starts;
  const openingMinutes = breaks.map((period) => {
    let end = toShiftMinute(period.end_time ?? period.endTime, shiftStart, crossesMidnight);
    if (end != null && period.crosses_midnight && end < 1440) end += 1440;
    return end;
  });
  const openings = [shiftStart, ...openingMinutes.filter((minute) => minute > shiftStart && minute < shiftEnd)].sort((a, b) => a - b);
  const candidates = openings.flatMap((opening, index) => {
    const limit = openings[index + 1] ?? shiftEnd;
    const minutes = [];
    for (let minute = opening; minute + durationMinutes <= limit; minute += intervalMinutes) minutes.push(minute);
    return minutes;
  });
  for (const minute of candidates) {
    const startTime = formatTimeMinutes(minute);
    const endMinute = minute + durationMinutes;
    const endTime = formatTimeMinutes(endMinute);
    const dayOffset = Math.floor(minute / 1440);
    const endsNextDay = Math.floor(endMinute / 1440) > dayOffset;
    const shiftCheck = validateWindowAgainstShift({ startTime, endTime, endsNextDay, shift, breaks });
    if (!shiftCheck.valid) continue;
    const candidate = { startAt: dayStart + minute, endAt: dayStart + endMinute };
    const overlapping = peakOccupiedSlots(candidate, occupied, bufferMinutes);
    if (overlapping >= Math.max(1, Number(capacity) || 1)) continue;
    starts.push({ startTime, endTime, endsNextDay, dayOffset });
  }
  return starts;
};

