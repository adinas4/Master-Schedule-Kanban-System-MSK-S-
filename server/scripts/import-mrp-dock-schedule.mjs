import dotenv from "dotenv";
import pg from "pg";
import { fileURLToPath } from "node:url";
import { registerLogisticsRoutes } from "../routes/logistics.js";
import { buildAvailableStarts, formatTimeMinutes, parseTimeMinutes, validateWindowAgainstShift } from "../lib/logistics-slot.js";

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)), quiet: true });
const apply = process.argv.includes("--apply");
const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined,
});
const customerByRoute = {
  "TBINA Cibitung": "TBINA",
  "TBINA Karawang": "TBINA",
  Chiyoda: "CII",
  BTP: "BTP",
  BTI: "BTI",
  TBDINA: "TBDINA",
  "PT KBB": "KBB",
  "PT KBU P1": "KBU",
  "PT KBU P2": "KBU",
  "PT Shinto": "SHINTO",
  "PT KNT": "KNT",
  "PT ADIKU": "ADIKU",
};
const sourceReason = "Impor Table Time Armada PT MRP";
const client = await pool.connect();
const routes = new Map();
const app = Object.fromEntries(["get", "post", "put", "delete"].map((method) => [
  method, (path, ...handlers) => routes.set(`${method} ${path}`, handlers.at(-1)),
]));
const transactionClient = {
  async query(sql, ...params) {
    switch (sql) {
      case "begin": return client.query("savepoint schedule_import");
      case "commit": return client.query("release savepoint schedule_import");
      case "rollback":
        await client.query("rollback to savepoint schedule_import");
        return client.query("release savepoint schedule_import");
      default: return client.query(sql, ...params);
    }
  },
  release() {},
};
registerLogisticsRoutes(app, {
  pool: { query: client.query.bind(client), connect: async () => transactionClient },
  authenticate: (_req, _res, next) => next(),
});

async function call(method, path, body = {}) {
  let status = 200;
  let payload;
  await routes.get(`${method} /api/logistics/${path}`)({ user: { role: "admin", id: null }, body, query: {}, params: {} }, {
    status(code) { status = code; return this; },
    json(data) { payload = data; },
  });
  return { status, payload };
}

try {
  await client.query("begin");
  await client.query("select pg_advisory_xact_lock(hashtext('logistics-weekly-schedule'))");
  const read = async (path) => {
    const { status, payload } = await call("get", path);
    if (status !== 200) throw new Error(payload.error);
    return payload;
  };
  const [config, docks, shifts, trucks, customers, { timetable }, { rows: existing }] = await Promise.all([
    read("config"), read("docks"), read("shifts"), read("trucks"), read("customers"), read("route-timetables/mrp"),
    client.query("select notes,weekday from logistics_schedule_masters where change_reason=$1", [sourceReason]),
  ]);
  const customerIds = new Set(customers.map(({ id }) => id));
  const internalTrucks = new Map(trucks.filter((truck) => truck.is_internal && !["inactive", "maintenance"].includes(truck.status))
    .map((truck) => [truck.plate_number, truck.id]));
  const imported = new Set(existing.map(({ notes, weekday }) => `${weekday}|${notes}`));
  const interval = Number(config.slot_interval_minutes);
  const candidates = [];
  const pendingSource = [];

  for (const { plates, columns, rows } of timetable) {
    for (const [index, [rit, route, ...cells]] of rows.entries()) {
      for (const [columnIndex, time] of cells.entries()) {
        const finish = parseTimeMinutes(time);
        if (finish === null) continue;
        const column = columns[columnIndex];
        const dockNumber = Number(/^Plan ([123])$/.exec(column)?.[1] || 3);
        const dock = docks.find((row) => row.active && row.dock_number === dockNumber && ["both", "loading"].includes(row.activity_type));
        const customerId = customerByRoute[route];
        const detail = { plates, rit, route, column, time, dockNumber };
        if (["IN", "OUT", "Material"].includes(column) || !customerIds.has(customerId) || !dock) {
          pendingSource.push({ ...detail, reason: !customerIds.has(customerId) ? "Rute perlu pencocokan Master Customer"
            : !dock ? "Dock Loading tidak aktif" : "Kolom perlu konfirmasi aktivitas atau arti IN/OUT" });
          continue;
        }
        const windows = shifts.filter((shift) => shift.active && !shift.is_legacy_break).flatMap((shift) => {
          const startOfShift = parseTimeMinutes(shift.start_time);
          const finishInShift = finish + (shift.crosses_midnight && finish <= startOfShift ? 1440 : 0);
          const maxDuration = Math.min(Number(dock.max_time_minutes), Number(config.default_loading_minutes));
          return buildAvailableStarts({ date: "2026-11-30", shift, breaks: shift.effective_breaks, intervalMinutes: interval, durationMinutes: interval })
            .flatMap((slot) => {
              const start = parseTimeMinutes(slot.startTime) + slot.dayOffset * 1440;
              const duration = finishInShift - start;
              if (duration < interval || duration > maxDuration) return [];
              const endsNextDay = Math.floor(finishInShift / 1440) > slot.dayOffset;
              if (!validateWindowAgainstShift({ startTime: slot.startTime, endTime: time, endsNextDay, shift, breaks: shift.effective_breaks }).valid) return [];
              return [{ plannedStartTime: slot.startTime, endsNextDay, shiftId: shift.id, duration, finishInShift }];
            });
        }).sort((left, right) => right.duration - left.duration);
        if (!windows.length || !plates.some((plate) => internalTrucks.has(plate))) {
          pendingSource.push({ ...detail, reason: windows.length ? "Armada MRP tidak tersedia" : "Jam selesai di luar shift atau tidak cukup waktu sebelum break" });
          continue;
        }
        const notes = `Table Time MRP · ${plates.join(" / ")} · Baris ${index + 1} · ${route} · ${column} · Selesai ${time}`;
        candidates.push({ ...detail, customerId, dockId: dock.id, notes, windows });
      }
    }
  }

  candidates.sort((left, right) => left.windows[0].finishInShift - right.windows[0].finishInShift || left.dockNumber - right.dockNumber);
  const added = [];
  const conflicts = [];
  let alreadyImported = 0;
  for (const { windows, customerId, dockId, notes, ...detail } of candidates) {
    for (const weekday of config.working_weekdays) {
      if (imported.has(`${weekday}|${notes}`)) { alreadyImported += 1; continue; }
      let saved = false;
      let error;
      for (const { duration, finishInShift: _finish, ...window } of windows) {
        for (const plate of detail.plates.filter((value) => internalTrucks.has(value))) {
          const { status, payload } = await call("post", "schedule-masters", {
            ...window, customerId, dockId, truckId: internalTrucks.get(plate), weekday, activityType: "loading",
            plannedEndTime: detail.time, rit: detail.rit, changeReason: sourceReason, notes,
          });
          if (status === 201) {
            added.push({ ...detail, plate, weekday, start: window.plannedStartTime, duration, scheduleId: payload.id });
            saved = true;
            break;
          }
          if (status !== 409) throw new Error(payload.error);
          error = payload.error;
        }
        if (saved) break;
      }
      if (!saved) conflicts.push({ ...detail, weekday, reason: error });
    }
  }
  await client.query(apply ? "commit" : "rollback");
  console.log(JSON.stringify({
    applied: apply, workingWeekdays: config.working_weekdays,
    added: added.length, alreadyImported, conflicts: conflicts.length, pendingSource: pendingSource.length,
    byDock: Object.fromEntries([1, 2, 3].map((dock) => [dock, added.filter((row) => row.dockNumber === dock).length])),
    duration: added.length ? [Math.min(...added.map((row) => row.duration)), Math.max(...added.map((row) => row.duration))] : [],
    pendingReasons: Object.fromEntries([...new Set(pendingSource.map(({ reason }) => reason))]
      .map((reason) => [reason, pendingSource.filter((row) => row.reason === reason).length])),
    example: added.slice(0, 3).map(({ plate, dockNumber, weekday, start, time }) => ({ plate, dockNumber, weekday, start, time })),
    conflictExamples: [...new Map(conflicts.map((row) => [`${row.plates.join("/")}-${row.dockNumber}-${row.time}`, row])).values()].slice(0, 3),
    pendingRoutes: [...new Set(pendingSource.filter(({ reason }) => reason.includes("Master Customer")).map(({ route }) => route))],
  }, null, 2));
} catch (error) {
  await client.query("rollback");
  console.error(error.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
