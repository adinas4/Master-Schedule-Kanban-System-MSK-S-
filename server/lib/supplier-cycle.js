const CYCLE_PATTERN = /^\s*(\d+)\s*[-/x×]\s*(\d+)\s*[-/x×]\s*(\d+)\s*$/i;
const TIME_PATTERN = /^(\d{1,2}):(\d{2})$/;

const parseJsonArray = (input) => {
  let value = input;
  for (let attempt = 0; attempt < 2 && typeof value === "string"; attempt += 1) {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
};

export const parseCycleCode = (value) => {
  const match = String(value || "").match(CYCLE_PATTERN);
  if (!match) return null;
  const x = Number(match[1]);
  const y = Number(match[2]);
  const z = Number(match[3]);
  if (![x, y, z].every((part) => Number.isSafeInteger(part) && part > 0)) return null;
  return { code: `${x}-${y}-${z}`, x, y, z };
};

export const normalizeDeliveryTime = (value) => {
  const match = String(value || "").trim().match(TIME_PATTERN);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
};

export const normalizeSupplierCycleRows = (input) => parseJsonArray(input)
  .map((row, index) => {
    const ritRaw = row?.rit ?? row?.RIT ?? row?.rit_no ?? row?.ritNo ?? "";
    const rit = Number(String(ritRaw).trim());
    const timeRaw = row?.time ?? row?.delivery_time ?? row?.deliveryTime ?? "";
    const cycleRaw = row?.cycle ?? "";
    return {
      rowNumber: index + 1,
      rit: Number.isSafeInteger(rit) && rit > 0 ? rit : null,
      ritRaw: String(ritRaw ?? "").trim(),
      time: normalizeDeliveryTime(timeRaw),
      timeRaw: String(timeRaw ?? "").trim(),
      cycle: parseCycleCode(cycleRaw),
      cycleRaw: String(cycleRaw ?? "").trim(),
    };
  })
  .filter((row) => row.ritRaw || row.timeRaw || row.cycleRaw);

const issue = (severity, code, message, rowNumber = null) => ({
  severity,
  code,
  message,
  rowNumber,
});

export const validateSupplierCycleSchedule = (input) => {
  const rows = normalizeSupplierCycleRows(input);
  const issues = [];

  if (rows.length === 0) {
    issues.push(issue("warning", "EMPTY_SCHEDULE", "Cycle/rit/jam delivery belum dikonfigurasi."));
    return { valid: false, rows, family: null, issues };
  }

  rows.forEach((row) => {
    if (!row.rit) {
      issues.push(issue("error", "INVALID_RIT", "Rit wajib berupa angka bulat positif.", row.rowNumber));
    }
    if (!row.time) {
      issues.push(issue("error", "INVALID_TIME", "Jam delivery wajib memakai format HH:MM yang valid.", row.rowNumber));
    }
    if (!row.cycle) {
      issues.push(issue("error", "INVALID_CYCLE", "Cycle wajib memakai format X-Y-Z dengan nilai positif.", row.rowNumber));
    }
  });

  const validCycles = rows.map((row) => row.cycle).filter(Boolean);
  const families = new Map();
  validCycles.forEach((cycle) => {
    families.set(`${cycle.x}-${cycle.y}`, { x: cycle.x, y: cycle.y });
    if (cycle.z > cycle.x * cycle.y) {
      issues.push(issue(
        "error",
        "INTERVAL_OUT_OF_RANGE",
        `Interval Z=${cycle.z} melebihi jumlah slot dalam siklus X×Y=${cycle.x * cycle.y}.`,
        rows.find((row) => row.cycle === cycle)?.rowNumber || null,
      ));
    }
  });

  if (families.size > 1) {
    issues.push(issue("error", "MIXED_CYCLE_FAMILY", "Semua rit supplier harus memakai nilai X dan Y yang sama."));
  }

  const family = families.size === 1 ? [...families.values()][0] : null;
  if (family) {
    if (rows.length !== family.y) {
      issues.push(issue(
        "error",
        "DELIVERY_COUNT_MISMATCH",
        `Cycle menyatakan ${family.y} pengiriman per hari, tetapi tersedia ${rows.length} baris rit.`,
      ));
    }
  }

  const duplicateValues = (key) => {
    const found = new Set();
    const duplicates = new Set();
    rows.forEach((row) => {
      const value = row[key];
      if (value == null) return;
      if (found.has(value)) duplicates.add(value);
      found.add(value);
    });
    return [...duplicates];
  };

  const duplicateRits = duplicateValues("rit");
  if (duplicateRits.length > 0) {
    issues.push(issue("error", "DUPLICATE_RIT", `Rit duplikat: ${duplicateRits.join(", ")}.`));
  }
  const duplicateTimes = duplicateValues("time");
  if (duplicateTimes.length > 0) {
    issues.push(issue("error", "DUPLICATE_TIME", `Jam delivery duplikat: ${duplicateTimes.join(", ")}.`));
  }

  const sortedRows = [...rows].sort((left, right) => {
    if (left.rit && right.rit && left.rit !== right.rit) return left.rit - right.rit;
    return String(left.time || "").localeCompare(String(right.time || ""));
  });
  const valid = issues.every((entry) => entry.severity !== "error") && rows.length > 0;
  return { valid, rows: sortedRows, family, issues };
};

const parseDateOnlyUtc = (value) => {
  const match = String(value || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return null;
  return date;
};

const formatDateOnlyUtc = (date) => date.toISOString().slice(0, 10);

const createWorkingDayChecker = ({ holidays = [], workingWeekdays = [1, 2, 3, 4, 5] } = {}) => {
  const holidaySet = new Set(holidays.map(String));
  const weekdaySet = new Set(workingWeekdays.map(Number));
  return (date) => weekdaySet.has(date.getUTCDay()) && !holidaySet.has(formatDateOnlyUtc(date));
};

const addWorkingDays = (date, count, options) => {
  const next = new Date(date.getTime());
  const isWorkingDay = createWorkingDayChecker(options);
  let remaining = count;
  while (remaining > 0) {
    next.setUTCDate(next.getUTCDate() + 1);
    if (isWorkingDay(next)) remaining -= 1;
  }
  return next;
};

export const calculateCycleArrival = ({
  schedule,
  orderDate,
  orderTime,
  orderRit,
  cycle,
  holidays = [],
  workingWeekdays = [1, 2, 3, 4, 5],
}) => {
  const validation = validateSupplierCycleSchedule(schedule);
  if (!validation.valid || !validation.family) {
    const error = new Error("Konfigurasi cycle supplier belum valid.");
    error.code = "INVALID_SUPPLIER_CYCLE";
    error.issues = validation.issues;
    throw error;
  }

  const parsedCycle = parseCycleCode(cycle);
  if (!parsedCycle) throw new Error("Cycle order wajib memakai format X-Y-Z.");
  if (parsedCycle.x !== validation.family.x || parsedCycle.y !== validation.family.y) {
    throw new Error("Cycle order tidak sesuai dengan keluarga X-Y pada jadwal supplier.");
  }

  const date = parseDateOnlyUtc(orderDate);
  if (!date) throw new Error("Tanggal order wajib memakai format YYYY-MM-DD.");

  const normalizedOrderTime = normalizeDeliveryTime(orderTime);
  const numericRit = Number(orderRit);
  const startIndex = validation.rows.findIndex((row) => (
    (normalizedOrderTime && row.time === normalizedOrderTime)
    || (Number.isSafeInteger(numericRit) && numericRit > 0 && row.rit === numericRit)
  ));
  if (startIndex < 0) throw new Error("Slot order tidak ditemukan pada jadwal supplier.");

  let slotIndex = startIndex;
  let arrivalDate = date;
  for (let step = 0; step < parsedCycle.z; step += 1) {
    slotIndex += 1;
    if (slotIndex >= validation.rows.length) {
      slotIndex = 0;
      arrivalDate = addWorkingDays(arrivalDate, parsedCycle.x, { holidays, workingWeekdays });
    }
  }

  const arrivalSlot = validation.rows[slotIndex];
  return {
    order: {
      date: formatDateOnlyUtc(date),
      rit: validation.rows[startIndex].rit,
      time: validation.rows[startIndex].time,
    },
    arrival: {
      date: formatDateOnlyUtc(arrivalDate),
      rit: arrivalSlot.rit,
      time: arrivalSlot.time,
    },
    cycle: parsedCycle,
    slotsAdvanced: parsedCycle.z,
  };
};

