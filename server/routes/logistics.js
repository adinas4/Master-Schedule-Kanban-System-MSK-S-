import crypto from "node:crypto";

import { calculateCycleArrival, normalizeSupplierCycleRows, parseCycleCode, validateSupplierCycleSchedule } from "../lib/supplier-cycle.js";
import {
  buildAppointmentWindow,
  buildAvailableStarts,
  parseTimeMinutes,
  peakOccupiedSlots,
  validateWindowAgainstShift,
  windowsOverlap,
} from "../lib/logistics-slot.js";
import { dockUtilizationRate, scheduleConflictCount } from "../lib/logistics-metrics.js";

const ACTIVE_APPOINTMENT_STATUSES = [
  "REQUESTED", "SCHEDULED", "CONFIRMED", "IN_TRANSIT", "ARRIVED",
  "WAITING", "CALLED", "IN_PROGRESS", "LATE", "URGENT", "HOLD",
];
const APPOINTMENT_STATUSES = new Set([
  "DRAFT", ...ACTIVE_APPOINTMENT_STATUSES, "COMPLETED", "EXITED", "CANCELLED", "REJECTED",
]);
const ACTIVITY_TYPES = new Set(["loading", "unloading"]);
const lockWeeklySchedule = (client) => client.query("select pg_advisory_xact_lock(hashtext('logistics-weekly-schedule'))");
const addCalendarDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const isDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date)
  && Number.isFinite(Date.parse(date)) && addCalendarDays(date, 0) === date;
const weekdayOf = (date) => new Date(`${date}T00:00:00Z`).getUTCDay();
const weekdayOffset = (day, reference) => ((day - reference + 10) % 7) - 3;
const masterStartDayOffsetSql = `(case when (sh.crosses_midnight or sh.end_time <= sh.start_time)
  and m.planned_start_time < sh.start_time then 1 else 0 end)`;

const loadWeeklySlots = async (client, { dates, dockId, shiftId, activityType, durationMinutes, supplierId, orderDate, orderRit, picker, special, routine, truckId, excludeMasterId }) => {
  const [shift, configResult, dockResult, vendorResult] = await Promise.all([
    loadShift(client, shiftId),
    client.query("select * from logistics_config where id=1"),
    client.query("select * from logistics_docks where id=$1 and active=true", [dockId]),
    supplierId ? client.query("select cycle,rit,delivery_time,delivery_schedule,lead_time_days from master_vendors where id=$1", [supplierId]) : null,
  ]);
  const config = configResult.rows[0];
  const dock = dockResult.rows[0];
  if (!dock || !shift?.active) throw createHttpError(404, "Dock atau shift aktif tidak ditemukan.");
  if (dock.activity_type !== "both" && dock.activity_type !== activityType) {
    throw createHttpError(409, "Aktivitas tidak sesuai dengan jenis dock.");
  }
  const duration = Math.min(
    Number(dock.max_time_minutes),
    Number(durationMinutes || (activityType === "loading" ? config.default_loading_minutes : config.default_unloading_minutes)),
  );
  const holidays = (config.holidays || []).map((value) => String(value).slice(0, 10));
  const workingWeekdays = (config.working_weekdays || [1, 2, 3, 4, 5]).map(Number);
  const workingDay = (date) => workingWeekdays.includes(new Date(date).getUTCDay()) && (routine || !holidays.includes(date));
  const now = new Date().toISOString();
  let cycle = null;
  let leadTimeDays = null;
  let earliest = now;
  if (supplierId) {
    const vendor = vendorResult?.rows[0];
    if (!vendor) throw createHttpError(404, "Supplier tidak ditemukan.");
    if (!isDate(orderDate) || !workingDay(orderDate)) throw createHttpError(400, "Tanggal order harus hari kerja.");
    const schedule = vendor.delivery_schedule?.length ? vendor.delivery_schedule
      : [{ rit: vendor.rit, time: vendor.delivery_time, cycle: vendor.cycle }];
    const validation = validateSupplierCycleSchedule(schedule);
    const rit = validation.rows.find((row) => row.rit === Number(orderRit));
    if (!validation.valid || !rit) throw createHttpError(409, "Cycle atau rit order belum valid di Master Supplier.");
    const preview = calculateCycleArrival({ schedule, orderDate, orderRit, cycle: rit.cycle.code, holidays, workingWeekdays });
    cycle = { code: rit.cycle.code, ...preview.arrival };
    leadTimeDays = Math.max(0, Math.ceil(Number(vendor.lead_time_days) || 0));
    const leadDate = addCalendarDays(orderDate, leadTimeDays);
    const eligible = leadDate > cycle.date ? `${leadDate}T00:00` : `${cycle.date}T${cycle.time}`;
    earliest = [now, new Date(`${eligible}:00+07:00`).toISOString()].sort().at(-1);
  }
  const from = addCalendarDays(dates[0], -1);
  const through = addCalendarDays(dates.at(-1), 2);
  const result = await client.query(
    `select reservations.*,coalesce(c.name,v.name) as supplier_name,c.name as customer_name from (
     select planned_date::text,planned_start_time,planned_end_time,ends_next_day,dock_id,truck_id,
            supplier_id,appointment_number,status,activity_type,rit,master_schedule_id is not null as recurring,customer_id
     from logistics_appointments
     where (dock_id=$1 or truck_id=$7) and planned_date between $2 and $3 and status=any($4::text[])
       and ($8::bigint is null or master_schedule_id is distinct from $8)
     union all
     select (day::date+${masterStartDayOffsetSql})::text,m.planned_start_time,m.planned_end_time,m.ends_next_day,m.dock_id,m.truck_id,
            m.supplier_id,null,'MASTER',m.activity_type,m.rit,true,m.customer_id
     from generate_series(($2::date-1)::timestamp,$3::date::timestamp,interval '1 day') day
     join logistics_schedule_masters m on m.weekday=extract(dow from day)::int
     join logistics_shifts sh on sh.id=m.shift_id
     where m.active and (m.dock_id=$1 or m.truck_id=$7) and m.weekday=any($5::int[])
       and ($8::bigint is null or m.id<>$8)
       and not (day::date::text=any($6::text[]))
       and not exists (select 1 from logistics_appointments a
         where a.master_schedule_id=m.id and a.planned_date=day::date+${masterStartDayOffsetSql})
     ) reservations left join master_vendors v on v.id=reservations.supplier_id
       left join master_customers c on c.id=reservations.customer_id`,
    [dockId, from, through, picker || supplierId ? ACTIVE_APPOINTMENT_STATUSES : [...ACTIVE_APPOINTMENT_STATUSES, "COMPLETED", "EXITED"],
      workingWeekdays, routine ? [] : holidays, truckId ?? null, excludeMasterId ?? null],
  );
  const reservations = result.rows.map((row) => ({ row, window: buildAppointmentWindow({
    date: row.planned_date, startTime: row.planned_start_time, endTime: row.planned_end_time, endsNextDay: row.ends_next_day,
  }) })).filter(({ window }) => window);
  const bufferMinutes = Number(config.buffer_between_trucks_minutes);
  const candidateStarts = picker ? buildAvailableStarts({
    date: dates[0], shift, breaks: shift.breaks, durationMinutes: duration,
    intervalMinutes: Number(config.slot_interval_minutes),
  }).map(({ startTime }) => startTime) : undefined;
  const days = dates.map((date) => {
    const slots = (workingDay(date) || special) ? buildAvailableStarts({
      date, shift, breaks: shift.breaks,
      occupied: reservations.filter(({ row }) => String(row.dock_id) === String(dockId)
        && !["COMPLETED", "EXITED"].includes(row.status)).map(({ window }) => window),
      durationMinutes: duration, intervalMinutes: Number(config.slot_interval_minutes),
      bufferMinutes, capacity: dock.capacity,
    }).map((slot) => ({ ...slot, plannedDate: addCalendarDays(date, slot.dayOffset) }))
      .filter((slot) => routine || !blockedByMaintenance(config, dockId, buildAppointmentWindow({ date: slot.plannedDate, ...slot })))
      .filter((slot) => picker || new Date(`${slot.plannedDate}T${slot.startTime}:00+07:00`).toISOString() >= earliest)
      .filter((slot) => !truckId || !reservations.some(({ row, window }) => String(row.truck_id) === String(truckId)
        && windowsOverlap(buildAppointmentWindow({ date: slot.plannedDate, ...slot }), window, bufferMinutes)))
      .filter((slot) => !supplierId || !reservations.some(({ row }) =>
        String(row.supplier_id) === String(supplierId) && row.planned_date === slot.plannedDate
        && String(row.planned_start_time).slice(0, 5) === slot.startTime)) : [];
    return { date, workingDay: workingDay(date), slots };
  });
  return { days, shift, durationMinutes: duration, bufferMinutes, cycle, leadTimeDays, reservations, candidateStarts };
};

const createHttpError = (status, message, extra = {}) => Object.assign(new Error(message), {
  statusCode: status,
  ...extra,
});

const asyncRoute = (handler) => async (req, res) => {
  try {
    await handler(req, res);
  } catch (error) {
    if (error?.code === "23505") {
      res.status(409).json({ error: "Data duplikat terdeteksi.", detail: error.detail || null });
      return;
    }
    if (error?.code === "23503") {
      res.status(409).json({ error: "Data masih terhubung dengan transaksi lain." });
      return;
    }
    res.status(Number(error?.statusCode || 500)).json({
      error: error?.message || "Kesalahan layanan logistik.",
      code: error?.apiCode || null,
      issues: error?.issues || undefined,
    });
  }
};

const toPositiveInt = (value, field, { nullable = false } = {}) => {
  if ((value === null || value === undefined || value === "") && nullable) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) throw createHttpError(400, `${field} wajib berupa angka positif.`);
  return parsed;
};

const normalizePlate = (value) => String(value || "").replace(/[^A-Z0-9]/gi, "").toUpperCase();
const normalizeDocumentNumber = (value) => String(value || "").trim().toUpperCase();
const vehicleRuleKey = (value) => String(value || "").trim().toUpperCase();
const normalizeVehicleRules = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length > 100) {
    throw createHttpError(400, "Aturan jenis kendaraan tidak valid.");
  }
  const rules = new Map();
  for (const [name, rule] of Object.entries(value)) {
    const key = vehicleRuleKey(name);
    if (!key || key.length > 80 || !rule || typeof rule !== "object" || rules.has(key)) {
      throw createHttpError(400, "Nama jenis kendaraan harus unik dan valid.");
    }
    const minutes = (number) => number == null ? null : toPositiveInt(number, "Batas waktu kendaraan");
    const loading = minutes(rule.loading);
    const unloading = minutes(rule.unloading);
    const dockIds = Array.isArray(rule.dockIds) ? [...new Set(rule.dockIds.map((id) => toPositiveInt(id, "Dock kendaraan")))] : [];
    if (loading > 1440 || unloading > 1440) throw createHttpError(400, "Batas waktu maksimal 1440 menit.");
    if (loading || unloading || dockIds.length) rules.set(key, { loading, unloading, dockIds });
  }
  return Object.fromEntries(rules);
};
const getVehicleRule = (config, truckType) => config?.vehicle_rules?.[vehicleRuleKey(truckType)];
const maintenanceWindow = (entry) => buildAppointmentWindow({
  date: entry.date, startTime: entry.startTime, endTime: entry.endTime,
});
const normalizeDockMaintenance = (value) => {
  if (!Array.isArray(value) || value.length > 365) throw createHttpError(400, "Jadwal maintenance dock tidak valid.");
  const keys = new Set();
  return value.map((item) => {
    const entry = {
      dockId: toPositiveInt(item?.dockId, "Dock maintenance"),
      date: String(item?.date || ""), startTime: String(item?.startTime || ""), endTime: String(item?.endTime || ""),
      label: String(item?.label || "").trim().slice(0, 120) || "Maintenance",
    };
    const key = [entry.dockId, entry.date, entry.startTime].join(":");
    if (!maintenanceWindow(entry) || keys.has(key) || parseTimeMinutes(entry.startTime) === parseTimeMinutes(entry.endTime)) {
      throw createHttpError(400, "Periode maintenance tidak valid atau sudah tercatat.");
    }
    keys.add(key);
    return entry;
  });
};
const blockedByMaintenance = (config, dockId, window) => (config?.dock_maintenance || []).some((entry) => {
  if (Number(entry.dockId) !== Number(dockId)) return false;
  const blocked = maintenanceWindow(entry);
  return blocked && windowsOverlap(window, blocked);
});
const applyVehicleDockRule = (dockId, rule) => {
  if (rule?.dockIds?.length && !rule.dockIds.includes(Number(dockId))) {
    throw createHttpError(409, "Jenis kendaraan tidak diizinkan pada dock ini.", { apiCode: "VEHICLE_DOCK_MISMATCH" });
  }
};
const validateVehicleSlot = async (client, data, config, window) => {
  if (!data.truckId || !window) return;
  const result = await client.query("select truck_type from logistics_trucks where id=$1", [data.truckId]);
  const rule = getVehicleRule(config, result.rows[0]?.truck_type);
  applyVehicleDockRule(data.dockId, rule);
  if (rule?.[data.activityType] && window.durationMinutes > rule[data.activityType]) {
    throw createHttpError(409, `Durasi melebihi batas jenis kendaraan (${rule[data.activityType]} menit).`);
  }
};
const hashPublicToken = (value) => crypto.createHash("sha256").update(String(value || "")).digest("hex");
const createPublicToken = () => crypto.randomBytes(32).toString("base64url");
const truckLinkEncryptionKey = () => crypto.createHash("sha256")
  .update(String(process.env.TRUCK_LINK_SECRET || process.env.JWT_SECRET || "monitoring-supplier-truck-links"))
  .digest();
const encryptPublicToken = (token) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", truckLinkEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(token), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv, tag, encrypted].map((part) => part.toString("base64url")).join(".");
};
const decryptPublicToken = (payload) => {
  const [ivValue, tagValue, encryptedValue] = String(payload || "").split(".");
  if (!ivValue || !tagValue || !encryptedValue) throw createHttpError(409, "Link lama tidak dapat ditampilkan. Silakan buat link baru.");
  try {
    const decipher = crypto.createDecipheriv("aes-256-gcm", truckLinkEncryptionKey(), Buffer.from(ivValue, "base64url"));
    decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedValue, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw createHttpError(409, "Link tidak dapat dibuka. Silakan buat link baru.");
  }
};
const escapeHtml = (value) => String(value ?? "")
  .replace(/&/g, "&amp;")
  .replace(/</g, "&lt;")
  .replace(/>/g, "&gt;")
  .replace(/"/g, "&quot;")
  .replace(/'/g, "&#039;");
const buildTruckRequestEmail = ({ supplierName, link, expiresAt }) => {
  const safeSupplier = escapeHtml(supplierName || "Supplier");
  const safeLink = escapeHtml(link);
  const expiryLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date(expiresAt));
  const subject = `Permintaan Data Armada - ${supplierName || "Supplier"}`;
  const html = `<!doctype html>
<html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a;">
  <div style="max-width:640px;margin:24px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <div style="padding:22px 26px;background:#0f172a;color:#ffffff;">
      <div style="font-size:12px;color:#fbbf24;font-weight:bold;text-transform:uppercase;letter-spacing:.08em;">Monitoring Supplier · Logistic</div>
      <div style="font-size:22px;font-weight:bold;margin-top:5px;">Permintaan Data Armada</div>
    </div>
    <div style="padding:26px;line-height:1.65;font-size:14px;">
      <p style="margin:0 0 14px;">Yth. <strong>${safeSupplier}</strong>,</p>
      <p style="margin:0 0 18px;">Mohon melengkapi data kendaraan dan driver yang akan digunakan untuk pengiriman melalui tombol berikut.</p>
      <p style="margin:0 0 20px;"><a href="${safeLink}" style="display:inline-block;padding:12px 20px;background:#f59e0b;color:#ffffff;text-decoration:none;border-radius:7px;font-weight:bold;">Isi Data Armada</a></p>
      <div style="padding:13px 15px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
        <div style="font-size:12px;color:#64748b;">Link berlaku sampai</div>
        <strong>${escapeHtml(expiryLabel)} WIB</strong>
      </div>
      <p style="margin:18px 0 0;color:#64748b;font-size:12px;">Link dapat digunakan untuk mengisi lebih dari satu armada dan memperbarui data yang sudah dikirim selama masih aktif.</p>
      <p style="margin:22px 0 0;">Best Regards,<br><strong>Logistik / PPIC MRP</strong></p>
    </div>
  </div>
  <div style="max-width:640px;margin:0 auto 24px;text-align:center;color:#94a3b8;font-size:11px;">Email ini dikirim otomatis oleh Monitoring Supplier PT. Matra Roda Piranti.</div>
</body></html>`;
  const text = [
    `Yth. ${supplierName || "Supplier"},`,
    "",
    "Mohon melengkapi data kendaraan dan driver yang akan digunakan untuk pengiriman melalui link berikut:",
    link,
    "",
    `Link berlaku sampai ${expiryLabel} WIB.`,
    "Link dapat digunakan untuk lebih dari satu armada dan untuk revisi selama masih aktif.",
    "",
    "Best Regards,",
    "Logistik / PPIC MRP",
  ].join("\n");
  return { subject, html, text };
};
const isSupplierUser = (req) => String(req.user?.role || "").toLowerCase() === "supplier";
const canEditLogistics = (req) => req.user?.role === "admin" || Boolean(req.user?.permissions?.editSchedules);
const canManageLogisticsMaster = (req) => req.user?.role === "admin" || Boolean(req.user?.permissions?.manageMaster);
const assertInternalEdit = (req) => {
  if (isSupplierUser(req) || !canEditLogistics(req)) throw createHttpError(403, "forbidden");
};
const assertMasterEdit = (req) => {
  if (!canManageLogisticsMaster(req)) throw createHttpError(403, "forbidden");
};
const assertLogisticsMasterCreate = (req) => {
  const role = String(req.user?.role || "").trim().toLowerCase();
  if (!["admin", "ppic"].includes(role)) throw createHttpError(403, "Hanya Admin dan PPIC yang dapat menambah master logistik.");
};
const assertLogisticsMasterAdmin = (req) => {
  if (String(req.user?.role || "").trim().toLowerCase() !== "admin") {
    throw createHttpError(403, "Hanya Admin yang dapat mengedit atau menghapus master logistik.");
  }
};
const assertScheduleMasterManage = (req) => {
  const role = String(req.user?.role || "").trim().toLowerCase();
  if (!["admin", "ppic"].includes(role)) throw createHttpError(403, "Hanya Admin dan PPIC yang dapat mengelola jadwal master.");
};
const resolveSupplierId = (req, requested) => {
  if (isSupplierUser(req)) {
    if (!req.user?.supplierId) throw createHttpError(403, "supplier_id wajib diisi pada user.");
    return String(req.user.supplierId);
  }
  const value = String(requested || "").trim();
  if (!value) throw createHttpError(400, "supplierId wajib diisi.");
  return value;
};

const withTransaction = async (pool, handler) => {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await handler(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
};

const deleteCapacityMaster = (pool, kind, id) => withTransaction(pool, async (client) => {
  const dock = kind === "Dock";
  const table = dock ? "logistics_docks" : "logistics_shifts";
  const key = dock ? "dock_id" : "shift_id";
  const { rowCount } = await client.query(`select id from ${table} where id=$1 for update`, [id]);
  if (!rowCount) throw createHttpError(404, `${kind} tidak ditemukan.`);
  const { rows: [usage] } = await client.query(
    `select exists(select 1 from logistics_schedule_masters where ${key}=$1)
         or exists(select 1 from logistics_appointments where ${key}=$1)
         ${dock ? "or exists(select 1 from logistics_operations where dock_id=$1)" : ""} as used`,
    [id],
  );
  if (usage.used) {
    throw createHttpError(409, `${kind} sudah dipakai di jadwal atau riwayat. Gunakan Edit untuk menonaktifkannya.`);
  }
  await client.query(`delete from ${table} where id=$1`, [id]);
});

const getJakartaNow = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${value.year}-${value.month}-${value.day}`,
    minutes: Number(value.hour) * 60 + Number(value.minute),
  };
};

const parseDateKey = (value, field) => {
  const normalized = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalized)) throw createHttpError(400, `${field} wajib memakai format YYYY-MM-DD.`);
  return normalized;
};

const positiveDuration = (start, end) => {
  if (!start || !end) return null;
  const duration = (new Date(end).getTime() - new Date(start).getTime()) / 60000;
  return Number.isFinite(duration) && duration >= 0 ? duration : null;
};

const roundMetric = (value) => (Number.isFinite(value) ? Math.round(value * 10) / 10 : 0);
const averageMetric = (values) => {
  const valid = values.filter((value) => Number.isFinite(value));
  return valid.length ? roundMetric(valid.reduce((sum, value) => sum + value, 0) / valid.length) : 0;
};

const buildOperationMetrics = (rows, toleranceMinutes = 0) => {
  const arrivalRows = rows.filter((row) => row.arrival_time);
  const onTimeRows = arrivalRows.filter((row) => {
    if (!row.planned_date || !row.planned_start_time) return false;
    const planned = new Date(`${String(row.planned_date).slice(0, 10)}T${String(row.planned_start_time).slice(0, 8)}+07:00`);
    return !Number.isNaN(planned.getTime())
      && new Date(row.arrival_time).getTime() <= planned.getTime() + (Number(toleranceMinutes) * 60000);
  });
  const completed = rows.filter((row) => row.start_time && row.finish_time);
  const withPlan = completed.flatMap((row) => {
    const window = buildAppointmentWindow({
      date: String(row.planned_date || "").slice(0, 10), startTime: row.planned_start_time,
      endTime: row.planned_end_time, endsNextDay: row.ends_next_day,
    });
    if (!window) return [];
    const actualStart = Date.parse(row.start_time);
    const actualEnd = Date.parse(row.finish_time);
    if (!Number.isFinite(actualStart) || !Number.isFinite(actualEnd)) return [];
    return [{
      onTime: actualEnd <= (window.endAt - 7 * 60) * 60000,
      startedInWindow: actualStart >= (window.startAt - 7 * 60 - toleranceMinutes) * 60000
        && actualStart <= (window.startAt - 7 * 60 + Number(toleranceMinutes)) * 60000,
    }];
  });
  const rate = (count, total) => total ? roundMetric(count / total * 100) : null;
  return {
    operationCount: rows.length,
    arrivedCount: arrivalRows.length,
    onTimeArrivalCount: onTimeRows.length,
    onTimeArrivalRate: arrivalRows.length ? roundMetric((onTimeRows.length / arrivalRows.length) * 100) : 0,
    averageWaitMinutes: averageMetric(rows.map((row) => positiveDuration(row.arrival_time, row.called_time || row.start_time))),
    averageServiceMinutes: averageMetric(rows.map((row) => positiveDuration(row.start_time, row.finish_time))),
    averageTurnaroundMinutes: averageMetric(rows.map((row) => positiveDuration(row.arrival_time, row.exit_time || row.finish_time))),
    overLimitCount: rows.filter((row) => row.over_limit_reason).length,
    onTimeCompletionRate: rate(withPlan.filter((row) => row.onTime).length, withPlan.length),
    scheduleComplianceRate: rate(withPlan.filter((row) => row.startedInWindow && row.onTime).length, withPlan.length),
    overLimitRate: rate(completed.filter((row) => row.over_limit_reason).length, completed.length),
  };
};

const loadShiftRows = async (client) => {
  const result = await client.query(
    `select s.*,
       coalesce(jsonb_agg(to_jsonb(b) order by b.sort_order, b.start_time)
         filter (where b.id is not null), '[]'::jsonb) as breaks
     from logistics_shifts s
     left join logistics_shift_breaks b on b.shift_id = s.id
     group by s.id order by s.start_time,s.id`,
  );
  const rows = result.rows.map((row) => ({ ...row, is_legacy_break: /^(break|istirahat)(?:\b|\d)/i.test(row.name.trim()) }));
  return rows.map((row) => {
    if (row.is_legacy_break) return row;
    const inherited = rows.filter((legacy) => legacy.is_legacy_break && legacy.active
      && legacy.start_time === row.start_time && legacy.end_time === row.end_time)
      .flatMap((legacy) => legacy.breaks.map((period) => ({ ...period, label: legacy.name })));
    const periods = new Map();
    for (const period of [...row.breaks, ...inherited]) {
      const key = `${period.start_time}-${period.end_time}`;
      if (!periods.has(key)) periods.set(key, period);
    }
    return { ...row, effective_breaks: [...periods.values()] };
  });
};

const loadShift = async (client, shiftId) => {
  const shift = (await loadShiftRows(client)).find((row) => String(row.id) === String(shiftId) && !row.is_legacy_break);
  return shift ? { ...shift, breaks: shift.effective_breaks } : null;
};

const resolveScheduleParty = (req, data) => {
  if (data.customerId) {
    if (isSupplierUser(req)) throw createHttpError(403, "forbidden");
    if (data.activityType !== "loading") throw createHttpError(400, "Customer hanya untuk aktivitas Loading.");
    data.supplierId = null;
    return;
  }
  data.supplierId = resolveSupplierId(req, data.supplierId);
};

const assertCustomerExists = async (client, customerId) => {
  const customer = await client.query("select id from master_customers where id=$1", [customerId]);
  if (!customer.rows.length) throw createHttpError(404, "Customer tidak ditemukan.");
};

const assertAppointmentReferences = async (client, { supplierId, customerId, truckId, deliveryNoteId, scheduleIds }) => {
  if (customerId) {
    if (deliveryNoteId || scheduleIds.length) throw createHttpError(400, "Jadwal Loading Customer tidak dapat memakai DN atau PO supplier.");
    await assertCustomerExists(client, customerId);
    const truck = await client.query(
      `select id from logistics_trucks where id=$1 and
       (customer_id=$2 or (is_internal and status not in ('inactive','maintenance')))`,
      [truckId, customerId],
    );
    if (!truck.rows.length) throw createHttpError(409, "Pilih armada Customer atau armada internal PT MRP yang tersedia.");
    return;
  }
  const supplier = await client.query("select id from master_vendors where id = $1", [supplierId]);
  if (supplier.rows.length === 0) throw createHttpError(404, "Supplier tidak ditemukan.");
  if (truckId && (await client.query("select 1 from logistics_trucks where id=$1 and customer_id is not null", [truckId])).rows.length) {
    throw createHttpError(409, "Armada Customer hanya dapat dipakai pada jadwal Loading Customer.");
  }

  if (deliveryNoteId) {
    const dn = await client.query(
      `select id from delivery_notes
       where id = $1 and coalesce(supplier_id, supplier) = $2`,
      [deliveryNoteId, supplierId],
    );
    if (dn.rows.length === 0) throw createHttpError(409, "Delivery Note tidak dimiliki supplier tersebut.");
  }

  if (scheduleIds.length > 0) {
    const schedules = await client.query(
      `select id from schedules
       where id = any($1::int[]) and coalesce(supplier_id, supplier) = $2`,
      [scheduleIds, supplierId],
    );
    if (schedules.rows.length !== scheduleIds.length) {
      throw createHttpError(409, "Satu atau lebih schedule tidak ditemukan atau berbeda supplier.");
    }
  }
};

const lockAppointmentResources = async (client, data) => {
  const keys = [];
  if (data.dockId && data.plannedDate) keys.push(`logistics-slot-dock-${data.dockId}-${data.plannedDate}`);
  if (data.truckId && data.plannedDate) keys.push(`logistics-slot-truck-${data.truckId}-${data.plannedDate}`);
  keys.sort();
  for (const key of keys) {
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [key]);
  }
};

const validateAppointmentSlot = async (client, data, excludeId = null) => {
  const required = [data.dockId, data.shiftId, data.plannedStartTime, data.plannedEndTime];
  const supplied = required.filter((value) => value !== null && value !== undefined && value !== "").length;
  if (supplied === 0) return;
  if (supplied !== required.length) {
    throw createHttpError(400, "dockId, shiftId, plannedStartTime, dan plannedEndTime harus diisi bersama.");
  }

  const [dockResult, shift, configResult] = await Promise.all([
    client.query("select * from logistics_docks where id = $1 and active = true", [data.dockId]),
    loadShift(client, data.shiftId),
    client.query("select * from logistics_config where id = 1"),
  ]);
  const dock = dockResult.rows[0];
  if (!dock) throw createHttpError(404, "Dock aktif tidak ditemukan.");
  if (!shift?.active) throw createHttpError(404, "Shift aktif tidak ditemukan.");
  if (dock.activity_type !== "both" && dock.activity_type !== data.activityType) {
    throw createHttpError(409, `Dock ${dock.name} tidak menerima aktivitas ${data.activityType}.`, { apiCode: "DOCK_TYPE_MISMATCH" });
  }

  const shiftValidation = validateWindowAgainstShift({
    startTime: data.plannedStartTime,
    endTime: data.plannedEndTime,
    endsNextDay: data.endsNextDay,
    shift,
    breaks: shift.breaks,
  });
  if (!shiftValidation.valid) {
    throw createHttpError(409, shiftValidation.issues.join(" "), {
      apiCode: "SHIFT_OR_BREAK_CONFLICT",
      issues: shiftValidation.issues,
    });
  }

  const candidate = buildAppointmentWindow({
    date: data.plannedDate,
    startTime: data.plannedStartTime,
    endTime: data.plannedEndTime,
    endsNextDay: data.endsNextDay,
  });
  if (!candidate) throw createHttpError(400, "Tanggal atau jam appointment tidak valid.");
  if (blockedByMaintenance(configResult.rows[0], data.dockId, candidate)) {
    throw createHttpError(409, "Dock dalam periode maintenance.", { apiCode: "DOCK_MAINTENANCE" });
  }
  await validateVehicleSlot(client, data, configResult.rows[0], candidate);

  const occupiedResult = await client.query(
    `select id, appointment_number, dock_id, truck_id, planned_date,
            planned_start_time, planned_end_time, ends_next_day
     from logistics_appointments
     where planned_date between ($1::date - 1) and ($1::date + 1)
       and status = any($2::text[])
       and ($3::bigint is null or id <> $3)
       and (dock_id = $4 or ($5::bigint is not null and truck_id = $5))
     union all
     select m.id,'Master #' || m.id,m.dock_id,m.truck_id,day::date+${masterStartDayOffsetSql},
            m.planned_start_time,m.planned_end_time,m.ends_next_day
     from generate_series(($1::date - 2)::timestamp,($1::date + 1)::timestamp,interval '1 day') day
     join logistics_schedule_masters m on m.weekday=extract(dow from day)::int
     join logistics_shifts sh on sh.id=m.shift_id
     where m.active and m.weekday=any($6::int[]) and not(day::date::text=any($7::text[]))
       and ($8::bigint is null or m.id<>$8)
       and (m.dock_id=$4 or ($5::bigint is not null and m.truck_id=$5))
       and not exists (select 1 from logistics_appointments a where a.master_schedule_id=m.id
         and a.planned_date=day::date+${masterStartDayOffsetSql})`,
    [data.plannedDate, ACTIVE_APPOINTMENT_STATUSES, excludeId, data.dockId, data.truckId,
      configResult.rows[0]?.working_weekdays || [1, 2, 3, 4, 5],
      (configResult.rows[0]?.holidays || []).map((value) => String(value).slice(0, 10)), data.masterScheduleId ?? null],
  );
  const buffer = Number(configResult.rows[0]?.buffer_between_trucks_minutes || 0);
  const occupiedDockWindows = [];
  for (const row of occupiedResult.rows) {
    const occupied = buildAppointmentWindow({
      date: row.planned_date,
      startTime: row.planned_start_time,
      endTime: row.planned_end_time,
      endsNextDay: row.ends_next_day,
    });
    if (!occupied || !windowsOverlap(candidate, occupied, buffer)) continue;
    if (data.truckId && Number(row.truck_id) === Number(data.truckId)) {
      throw createHttpError(409, `Kendaraan bentrok dengan appointment ${row.appointment_number}.`, {
        apiCode: "TRUCK_APPOINTMENT_CONFLICT",
      });
    }
    if (Number(row.dock_id) === Number(data.dockId)) occupiedDockWindows.push(occupied);
  }
  if (peakOccupiedSlots(candidate, occupiedDockWindows, buffer) >= Number(dock.capacity || 1)) {
    throw createHttpError(409, `Kapasitas ${dock.name} sudah penuh pada slot tersebut.`, {
      apiCode: "DOCK_CAPACITY_FULL",
    });
  }
};

const parseAppointmentPayload = (body, current = {}) => {
  const cycleCode = String(body.cycleCode ?? current.cycle_code ?? "").trim() || null;
  const cycleParts = cycleCode?.split("-").map(Number) || [];
  const activityType = String(body.activityType ?? current.activity_type ?? "unloading").toLowerCase();
  if (!ACTIVITY_TYPES.has(activityType)) throw createHttpError(400, "activityType tidak valid.");
  const status = String(body.status ?? current.status ?? "DRAFT").toUpperCase();
  if (!APPOINTMENT_STATUSES.has(status)) throw createHttpError(400, "status appointment tidak valid.");
  if (cycleCode && (cycleParts.length !== 3 || cycleParts.some((part) => !Number.isInteger(part) || part <= 0))) {
    throw createHttpError(400, "cycleCode wajib memakai format X-Y-Z.");
  }
  return {
    supplierId: body.supplierId ?? current.supplier_id,
    customerId: String((Object.hasOwn(body, "customerId") ? body.customerId : current.customer_id) ?? "").trim() || null,
    deliveryNoteId: toPositiveInt(body.deliveryNoteId ?? current.delivery_note_id, "deliveryNoteId", { nullable: true }),
    truckId: toPositiveInt(Object.hasOwn(body, "truckId") ? body.truckId : current.truck_id, "truckId", { nullable: true }),
    dockId: toPositiveInt(body.dockId ?? current.dock_id, "dockId", { nullable: true }),
    shiftId: toPositiveInt(body.shiftId ?? current.shift_id, "shiftId", { nullable: true }),
    plannedDate: String(body.plannedDate ?? current.planned_date ?? "").slice(0, 10),
    plannedStartTime: String(body.plannedStartTime ?? current.planned_start_time ?? "").slice(0, 5) || null,
    plannedEndTime: String(body.plannedEndTime ?? current.planned_end_time ?? "").slice(0, 5) || null,
    endsNextDay: Boolean(body.endsNextDay ?? current.ends_next_day),
    activityType,
    cycleCode,
    cycleX: cycleParts[0] || null,
    cycleY: cycleParts[1] || null,
    cycleZ: cycleParts[2] || null,
    rit: String(body.rit ?? current.rit ?? "").trim() || null,
    source: String(body.source ?? current.source ?? "manual").toLowerCase(),
    status,
    overrideReason: String(body.overrideReason ?? current.override_reason ?? "").trim() || null,
    notes: String(body.notes ?? current.notes ?? "").trim() || null,
    isException: Boolean(body.isException ?? current.is_exception),
    exceptionReason: String(body.exceptionReason ?? current.exception_reason ?? "").trim() || null,
    scheduleIds: [...new Set((body.scheduleIds || []).map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))],
  };
};

const parseMasterSchedulePayload = (body, current = {}) => {
  const data = parseAppointmentPayload({ ...body, plannedDate: "2026-01-05", status: "SCHEDULED", source: "cycle" }, current);
  const weekday = Number(body.weekday ?? current.weekday);
  if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) throw createHttpError(400, "Hari jadwal master tidak valid.");
  const changeReason = String(body.changeReason || "").trim();
  if (!changeReason) throw createHttpError(400, "Alasan penetapan/perubahan jadwal master wajib diisi.");
  if (!data.dockId || !data.shiftId || !data.plannedStartTime || !data.plannedEndTime) {
    throw createHttpError(400, "Dock, shift, jam mulai, dan jam selesai wajib diisi.");
  }
  return { ...data, weekday, active: body.active ?? current.active ?? true, changeReason };
};

const masterScheduleSelect = `
  select m.*,coalesce(c.name,v.name) as supplier_name,c.name as customer_name,t.plate_number,t.truck_type,
         v.delivery_schedule as vendor_schedule,v.cycle as vendor_cycle,v.rit as vendor_rit,
         (select working_weekdays from logistics_config where id=1) as working_weekdays,
         d.dock_number,d.name as dock_name,sh.name as shift_name
  from logistics_schedule_masters m
  left join master_vendors v on v.id=m.supplier_id
  left join master_customers c on c.id=m.customer_id
  left join logistics_trucks t on t.id=m.truck_id
  join logistics_docks d on d.id=m.dock_id
  join logistics_shifts sh on sh.id=m.shift_id
`;

const appointmentSelect = `
  select a.*, coalesce(c.name,v.name) as supplier_name,c.name as customer_name,dn.dn_number,
         t.plate_number, t.truck_type,
         d.dock_number, d.name as dock_name,
         sh.name as shift_name,
         coalesce((
           select jsonb_agg(jsonb_build_object(
             'scheduleId', links.schedule_id,
             'linkedQty', links.linked_qty,
             'poNumber', s.po_number,
             'itemCode', coalesce(s.item_code, s.item),
             'requestDate', s.request_date,
             'requestQty', s.request_qty
           ) order by links.schedule_id)
           from logistics_appointment_schedules links
           join schedules s on s.id = links.schedule_id
           where links.appointment_id = a.id
         ), '[]'::jsonb) as schedules
  from logistics_appointments a
  left join master_vendors v on v.id = a.supplier_id
  left join master_customers c on c.id = a.customer_id
  left join delivery_notes dn on dn.id = a.delivery_note_id
  left join logistics_trucks t on t.id = a.truck_id
  left join logistics_docks d on d.id = a.dock_id
  left join logistics_shifts sh on sh.id = a.shift_id
`;

export const registerLogisticsRoutes = (app, {
  pool,
  authenticate,
  sendHtmlEmail,
  parseEmailRecipients = () => [],
  isValidEmailRecipient = () => false,
  getPublicAppUrl = () => "",
}) => {
  app.post("/api/logistics/cycle/preview", authenticate, asyncRoute(async (req, res) => {
    const supplierId = resolveSupplierId(req, req.body?.supplierId);
    const vendorResult = await pool.query(
      "select id, name, cycle, rit, delivery_time, delivery_schedule from master_vendors where id = $1",
      [supplierId],
    );
    const vendor = vendorResult.rows[0];
    if (!vendor) throw createHttpError(404, "Supplier tidak ditemukan.");
    const schedule = Array.isArray(vendor.delivery_schedule) && vendor.delivery_schedule.length > 0
      ? vendor.delivery_schedule
      : [{ rit: vendor.rit, time: vendor.delivery_time, cycle: vendor.cycle }];
    const validation = validateSupplierCycleSchedule(schedule);
    if (!validation.valid) throw createHttpError(409, "Cycle supplier belum valid.", { issues: validation.issues });
    const requestedCycle = String(req.body?.cycle || "").trim()
      || validation.rows.find((row) => row.rit === Number(req.body?.orderRit))?.cycle?.code
      || validation.rows[0]?.cycle?.code;
    const config = (await pool.query("select holidays, working_weekdays from logistics_config where id = 1")).rows[0] || {};
    const result = calculateCycleArrival({
      schedule,
      orderDate: req.body?.orderDate,
      orderTime: req.body?.orderTime,
      orderRit: req.body?.orderRit,
      cycle: requestedCycle,
      holidays: Array.isArray(config.holidays) ? config.holidays : [],
      workingWeekdays: Array.isArray(config.working_weekdays) ? config.working_weekdays : [1, 2, 3, 4, 5],
    });
    res.json({ supplier: { id: vendor.id, name: vendor.name }, validation, result });
  }));

  app.get("/api/logistics/config", authenticate, asyncRoute(async (_req, res) => {
    const result = await pool.query("select * from logistics_config where id = 1");
    res.json(result.rows[0]);
  }));

  app.put("/api/logistics/config", authenticate, asyncRoute(async (req, res) => {
    assertMasterEdit(req);
    const body = req.body || {};
    const result = await pool.query(
      `update logistics_config set
         slot_interval_minutes = coalesce($1, slot_interval_minutes),
         buffer_between_trucks_minutes = coalesce($2, buffer_between_trucks_minutes),
         arrival_tolerance_minutes = coalesce($3, arrival_tolerance_minutes),
         default_loading_minutes = coalesce($4, default_loading_minutes),
         default_unloading_minutes = coalesce($5, default_unloading_minutes),
         holidays = coalesce($6::jsonb, holidays),
         working_weekdays = coalesce($7::jsonb, working_weekdays),
         vehicle_rules = coalesce($8::jsonb, vehicle_rules),
         dock_maintenance = coalesce($9::jsonb, dock_maintenance)
       where id = 1 returning *`,
      [
        body.slotIntervalMinutes ?? null,
        body.bufferBetweenTrucksMinutes ?? null,
        body.arrivalToleranceMinutes ?? null,
        body.defaultLoadingMinutes ?? null,
        body.defaultUnloadingMinutes ?? null,
        body.holidays ? JSON.stringify(body.holidays) : null,
        body.workingWeekdays ? JSON.stringify(body.workingWeekdays) : null,
        body.vehicleRules == null ? null : JSON.stringify(normalizeVehicleRules(body.vehicleRules)),
        body.dockMaintenance == null ? null : JSON.stringify(normalizeDockMaintenance(body.dockMaintenance)),
      ],
    );
    res.json(result.rows[0]);
  }));

  app.get("/api/logistics/docks", authenticate, asyncRoute(async (_req, res) => {
    const result = await pool.query("select * from logistics_docks order by dock_number");
    res.json(result.rows);
  }));

  app.post("/api/logistics/docks", authenticate, asyncRoute(async (req, res) => {
    assertLogisticsMasterCreate(req);
    const body = req.body || {};
    const dockNumber = toPositiveInt(body.dockNumber, "dockNumber");
    const name = String(body.name || "").trim();
    const activityType = String(body.activityType || "both").toLowerCase();
    if (!name) throw createHttpError(400, "name wajib diisi.");
    if (!["loading", "unloading", "both"].includes(activityType)) throw createHttpError(400, "activityType tidak valid.");
    const result = await pool.query(
      `insert into logistics_docks
       (dock_number, name, activity_type, max_time_minutes, capacity, active, notes, created_by, updated_by)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$8) returning *`,
      [dockNumber, name, activityType, Number(body.maxTimeMinutes || 120), Number(body.capacity || 1), body.active !== false, body.notes || null, req.user.id],
    );
    res.status(201).json(result.rows[0]);
  }));

  app.put("/api/logistics/docks/:id", authenticate, asyncRoute(async (req, res) => {
    assertLogisticsMasterAdmin(req);
    const id = toPositiveInt(req.params.id, "id");
    const body = req.body || {};
    const result = await pool.query(
      `update logistics_docks set
         dock_number = coalesce($1, dock_number), name = coalesce($2, name),
         activity_type = coalesce($3, activity_type), max_time_minutes = coalesce($4, max_time_minutes),
         capacity = coalesce($5, capacity), active = coalesce($6, active),
         notes = $7, updated_by = $8
       where id = $9 returning *`,
      [body.dockNumber ?? null, body.name ?? null, body.activityType ?? null, body.maxTimeMinutes ?? null, body.capacity ?? null, body.active ?? null, body.notes ?? null, req.user.id, id],
    );
    if (!result.rows[0]) throw createHttpError(404, "Dock tidak ditemukan.");
    res.json(result.rows[0]);
  }));

  app.delete("/api/logistics/docks/:id", authenticate, asyncRoute(async (req, res) => {
    assertLogisticsMasterAdmin(req);
    await deleteCapacityMaster(pool, "Dock", toPositiveInt(req.params.id, "id"));
    res.json({ ok: true });
  }));

  app.get("/api/logistics/shifts", authenticate, asyncRoute(async (_req, res) => {
    res.json(await loadShiftRows(pool));
  }));

  const saveShift = async (req, res, id = null) => {
    if (id) assertLogisticsMasterAdmin(req);
    else assertLogisticsMasterCreate(req);
    const body = req.body || {};
    const result = await withTransaction(pool, async (client) => {
      await lockWeeklySchedule(client);
      if (Array.isArray(body.breaks)) {
        const shiftWindow = { startTime: body.startTime, endTime: body.endTime, crossesMidnight: Boolean(body.crossesMidnight) };
        for (const period of body.breaks) {
          const checked = validateWindowAgainstShift({
            startTime: period.startTime, endTime: period.endTime, endsNextDay: Boolean(period.crossesMidnight), shift: shiftWindow,
          });
          if (!String(period.label || "").trim() || !checked.valid || period.startTime === period.endTime) {
            throw createHttpError(400, "Nama dan rentang break wajib diisi. Jam break harus berada dalam shift.");
          }
        }
      }
      const shiftResult = id
        ? await client.query(
          `update logistics_shifts set name=$1,start_time=$2,end_time=$3,crosses_midnight=$4,
             capacity=$5,active=$6,updated_by=$7 where id=$8 returning *`,
          [body.name, body.startTime, body.endTime, Boolean(body.crossesMidnight), Number(body.capacity || 20), body.active !== false, req.user.id, id],
        )
        : await client.query(
          `insert into logistics_shifts
           (name,start_time,end_time,crosses_midnight,capacity,active,created_by,updated_by)
           values ($1,$2,$3,$4,$5,$6,$7,$7) returning *`,
          [body.name, body.startTime, body.endTime, Boolean(body.crossesMidnight), Number(body.capacity || 20), body.active !== false, req.user.id],
        );
      const shift = shiftResult.rows[0];
      if (!shift) throw createHttpError(404, "Shift tidak ditemukan.");
      if (Array.isArray(body.breaks)) {
        await client.query("delete from logistics_shift_breaks where shift_id = $1", [shift.id]);
        for (let index = 0; index < body.breaks.length; index += 1) {
          const period = body.breaks[index];
          await client.query(
            `insert into logistics_shift_breaks
             (shift_id,label,start_time,end_time,crosses_midnight,sort_order)
             values ($1,$2,$3,$4,$5,$6)`,
            [shift.id, period.label, period.startTime, period.endTime, Boolean(period.crossesMidnight), index],
          );
        }
      }
      return (await loadShiftRows(client)).find((row) => String(row.id) === String(shift.id));
    });
    res.status(id ? 200 : 201).json(result);
  };
  app.post("/api/logistics/shifts", authenticate, asyncRoute((req, res) => saveShift(req, res)));
  app.put("/api/logistics/shifts/:id", authenticate, asyncRoute((req, res) => saveShift(req, res, toPositiveInt(req.params.id, "id"))));
  app.delete("/api/logistics/shifts/:id", authenticate, asyncRoute(async (req, res) => {
    assertLogisticsMasterAdmin(req);
    await deleteCapacityMaster(pool, "Shift", toPositiveInt(req.params.id, "id"));
    res.json({ ok: true });
  }));

  app.get("/api/logistics/truck-requests", authenticate, asyncRoute(async (req, res) => {
    const values = [];
    const filters = [];
    if (isSupplierUser(req)) {
      if (!req.user?.supplierId) throw createHttpError(403, "supplier_id wajib diisi pada user.");
      values.push(String(req.user.supplierId));
      filters.push(`r.supplier_id = $${values.length}`);
    }
    const result = await pool.query(
      `select r.id,r.supplier_id,v.name as supplier_name,v.email as supplier_email,r.status,r.expires_at,
              r.submission_count,r.last_submitted_at,r.created_at,r.email_sent_at,r.email_sent_to,
              r.email_last_subject,r.email_send_count,r.email_last_error,r.email_smtp_status,
              r.email_message_id,r.email_rejected_to,
              coalesce((select count(distinct s.truck_id) from logistics_truck_request_submissions s where s.request_id=r.id),0)::int as vehicle_count,
              (r.token_ciphertext is not null) as has_recoverable_link,
              case when r.status='open' and r.expires_at <= now() then true else false end as expired
       from logistics_truck_requests r
       join master_vendors v on v.id=r.supplier_id
       ${filters.length ? `where ${filters.join(" and ")}` : ""}
       order by r.created_at desc limit 100`,
      values,
    );
    res.json(result.rows);
  }));

  app.post("/api/logistics/truck-requests", authenticate, asyncRoute(async (req, res) => {
    if (isSupplierUser(req) || (!canEditLogistics(req) && !canManageLogisticsMaster(req))) throw createHttpError(403, "forbidden");
    const supplierId = String(req.body?.supplierId || "").trim();
    if (!supplierId) throw createHttpError(400, "supplierId wajib diisi.");
    const expiryDays = Math.min(90, Math.max(1, Number(req.body?.expiryDays || 30)));
    if (!Number.isInteger(expiryDays)) throw createHttpError(400, "expiryDays wajib berupa hari bulat.");
    const vendorResult = await pool.query("select id,name from master_vendors where id=$1", [supplierId]);
    if (!vendorResult.rows[0]) throw createHttpError(404, "Supplier tidak ditemukan.");
    const token = createPublicToken();
    const result = await withTransaction(pool, async (client) => {
      await client.query(
        `update logistics_truck_requests set status='revoked',revoked_by=$1,revoked_at=now()
         where supplier_id=$2 and status='open' and expires_at>now()`,
        [req.user.id, supplierId],
      );
      return client.query(
        `insert into logistics_truck_requests
         (supplier_id,token_hash,token_ciphertext,status,expires_at,created_by)
         values ($1,$2,$3,'open',now()+($4::text||' days')::interval,$5)
         returning id,supplier_id,status,expires_at,submission_count,created_at`,
        [supplierId, hashPublicToken(token), encryptPublicToken(token), expiryDays, req.user.id],
      );
    });
    res.status(201).json({ ...result.rows[0], supplier_name: vendorResult.rows[0].name, token });
  }));

  app.post("/api/logistics/truck-requests/:id/revoke", authenticate, asyncRoute(async (req, res) => {
    if (isSupplierUser(req) || (!canEditLogistics(req) && !canManageLogisticsMaster(req))) throw createHttpError(403, "forbidden");
    const result = await pool.query(
      `update logistics_truck_requests set status='revoked',revoked_by=$1,revoked_at=now()
       where id=$2 and status='open' returning id,status`,
      [req.user.id, toPositiveInt(req.params.id, "id")],
    );
    if (!result.rows[0]) throw createHttpError(404, "Permintaan aktif tidak ditemukan.");
    res.json(result.rows[0]);
  }));

  app.get("/api/logistics/truck-requests/:id/link", authenticate, asyncRoute(async (req, res) => {
    if (isSupplierUser(req) || (!canEditLogistics(req) && !canManageLogisticsMaster(req))) throw createHttpError(403, "forbidden");
    const result = await pool.query(
      `select id,status,expires_at,token_ciphertext from logistics_truck_requests where id=$1`,
      [toPositiveInt(req.params.id, "id")],
    );
    const request = result.rows[0];
    if (!request) throw createHttpError(404, "Riwayat link tidak ditemukan.");
    if (request.status !== "open" || new Date(request.expires_at).getTime() <= Date.now()) {
      throw createHttpError(410, "Link sudah berakhir atau dicabut.");
    }
    res.json({ id: request.id, token: decryptPublicToken(request.token_ciphertext) });
  }));

  app.post("/api/logistics/truck-requests/:id/email", authenticate, asyncRoute(async (req, res) => {
    if (isSupplierUser(req) || (!canEditLogistics(req) && !canManageLogisticsMaster(req))) throw createHttpError(403, "forbidden");
    if (typeof sendHtmlEmail !== "function") throw createHttpError(503, "Layanan email belum tersedia.");
    const id = toPositiveInt(req.params.id, "id");
    const result = await pool.query(
      `select r.id,r.status,r.expires_at,r.token_ciphertext,r.supplier_id,
              v.name as supplier_name,v.email as supplier_email
       from logistics_truck_requests r
       join master_vendors v on v.id=r.supplier_id
       where r.id=$1`,
      [id],
    );
    const request = result.rows[0];
    if (!request) throw createHttpError(404, "Permintaan data armada tidak ditemukan.");
    if (request.status !== "open" || new Date(request.expires_at).getTime() <= Date.now()) {
      throw createHttpError(410, "Link sudah berakhir atau dicabut.");
    }
    const toEmails = parseEmailRecipients(req.body?.to || request.supplier_email || "");
    const ccEmails = parseEmailRecipients(req.body?.cc || "");
    const invalidEmails = [...toEmails, ...ccEmails].filter((email) => !isValidEmailRecipient(email));
    if (invalidEmails.length > 0) throw createHttpError(400, `Format email supplier tidak valid: ${invalidEmails.join(", ")}`);
    if (toEmails.length === 0) throw createHttpError(400, "Email supplier belum diisi di Master Supplier.");
    const appUrl = String(getPublicAppUrl() || "").trim().replace(/\/+$/, "");
    if (!appUrl) throw createHttpError(409, "PUBLIC_APP_URL belum dikonfigurasi sehingga link publik tidak dapat dikirim.");
    const token = decryptPublicToken(request.token_ciphertext);
    const link = `${appUrl}/public/logistics/truck-request/${token}`;
    const email = buildTruckRequestEmail({ supplierName: request.supplier_name, link, expiresAt: request.expires_at });
    let sendResult;
    try {
      sendResult = await sendHtmlEmail({
        to: toEmails, cc: ccEmails, subject: email.subject, html: email.html, text: email.text, connectionTimeout: 8000,
      });
    } catch (error) {
      await pool.query(
        `update logistics_truck_requests
         set email_last_error=$1,email_smtp_status='failed',updated_at=now()
         where id=$2`,
        [error.message, id],
      );
      let message = "Pengiriman email gagal. Periksa Riwayat Link.";
      if (error.code === "EAUTH" || error.responseCode === 535) {
        message = "Login SMTP ditolak (535). Minta admin memeriksa akun pengirim.";
      } else if (["ETIMEDOUT", "ECONNECTION", "ECONNREFUSED", "EDNS", "ESOCKET", "ETLS"].includes(error.code)) {
        message = "Koneksi SMTP bermasalah. Minta admin menjalankan Uji SMTP di Pengaturan.";
      }
      throw createHttpError(424, message);
    }
    const accepted = Array.isArray(sendResult.accepted) ? sendResult.accepted.filter(Boolean) : [];
    const pending = Array.isArray(sendResult.pending) ? sendResult.pending.filter(Boolean) : [];
    const rejected = Array.isArray(sendResult.rejected) ? sendResult.rejected.filter(Boolean) : [];
    const smtpStatus = sendResult.smtpStatus || (rejected.length > 0 ? (accepted.length + pending.length > 0 ? "partial" : "failed") : "accepted");
    const sent = Boolean(sendResult.sent) && smtpStatus !== "failed";
    const errorMessage = sent ? (rejected.length ? `Penerima ditolak SMTP: ${rejected.join(", ")}` : null) : (sendResult.notice || "Email belum diterima server SMTP.");
    const recipientLabel = toEmails.join(", ");
    const updated = await pool.query(
      `update logistics_truck_requests set
         email_sent_at=case when $2::boolean then now() else email_sent_at end,
         email_sent_to=case when $2::boolean then $3 else email_sent_to end,
         email_sent_by=case when $2::boolean then $4 else email_sent_by end,
         email_last_subject=$5,
         email_send_count=email_send_count + case when $2::boolean then 1 else 0 end,
         email_last_error=$6,email_smtp_status=$7,email_message_id=$8,email_rejected_to=$9,
         updated_at=now()
       where id=$1
       returning email_sent_at,email_sent_to,email_send_count,email_last_error,email_smtp_status,email_message_id,email_rejected_to`,
      [id, sent, recipientLabel, req.user.id, email.subject, errorMessage, smtpStatus, sendResult.messageId || "", rejected.join(", ")],
    );
    if (!sent) throw createHttpError(502, errorMessage || "Email belum terkirim.");
    res.json({
      sent: true,
      to: recipientLabel,
      subject: email.subject,
      link,
      acceptedTo: accepted.join(", "),
      pendingTo: pending.join(", "),
      ...updated.rows[0],
    });
  }));

  app.get("/api/public/logistics/truck-request/:token", asyncRoute(async (req, res) => {
    const token = String(req.params.token || "").trim();
    if (token.length < 32) throw createHttpError(404, "Link permintaan tidak valid.");
    const result = await pool.query(
      `select r.id,r.status,r.expires_at,r.submission_count,r.supplier_id,
              v.name as supplier_name
       from logistics_truck_requests r
       join master_vendors v on v.id=r.supplier_id
       where r.token_hash=$1`,
      [hashPublicToken(token)],
    );
    const request = result.rows[0];
    if (!request) throw createHttpError(404, "Link permintaan tidak ditemukan.");
    if (request.status !== "open" || new Date(request.expires_at).getTime() <= Date.now()) {
      throw createHttpError(410, "Link permintaan sudah berakhir atau dicabut.");
    }
    const vehiclesResult = await pool.query(
      `select distinct on (s.truck_id)
              t.id,t.plate_number,t.truck_type,t.capacity_kg,t.capacity_cbm,
              t.driver_name,t.driver_phone,t.status,s.submitter_name,s.submitted_at,
              (select count(1)::int from logistics_truck_request_submissions s2
               where s2.request_id=s.request_id and s2.truck_id=s.truck_id) as revision_count
       from logistics_truck_request_submissions s
       join logistics_trucks t on t.id=s.truck_id
       where s.request_id=$1
       order by s.truck_id,s.submitted_at desc`,
      [request.id],
    );
    res.json({ ...request, vehicle_count: vehiclesResult.rows.length, vehicles: vehiclesResult.rows });
  }));

  app.post("/api/public/logistics/truck-request/:token", asyncRoute(async (req, res) => {
    const token = String(req.params.token || "").trim();
    if (token.length < 32) throw createHttpError(404, "Link permintaan tidak valid.");
    const body = req.body || {};
    const submitterName = String(body.submitterName || "").trim();
    const plateNumber = String(body.plateNumber || "").trim().toUpperCase();
    const plateNormalized = normalizePlate(plateNumber);
    const truckType = String(body.truckType || "").trim();
    const driverName = String(body.driverName || "").trim();
    const driverPhone = String(body.driverPhone || "").trim();
    const requestedTruckId = body.truckId == null || body.truckId === "" ? null : toPositiveInt(body.truckId, "truckId");
    const capacityKg = Number(body.capacityKg);
    if (!submitterName) throw createHttpError(400, "Nama pengisi wajib diisi.");
    if (!plateNormalized) throw createHttpError(400, "Nomor polisi wajib diisi.");
    if (!truckType) throw createHttpError(400, "Jenis armada wajib diisi.");
    if (!Number.isFinite(capacityKg) || capacityKg <= 0) throw createHttpError(400, "Kapasitas kendaraan wajib lebih dari 0 kg.");
    if (!driverName) throw createHttpError(400, "Nama driver wajib diisi.");
    if (!driverPhone) throw createHttpError(400, "Nomor telepon driver wajib diisi.");
    const capacityCbm = body.capacityCbm === "" || body.capacityCbm == null ? null : Number(body.capacityCbm);
    if (capacityCbm != null && (!Number.isFinite(capacityCbm) || capacityCbm < 0)) throw createHttpError(400, "Kapasitas CBM tidak valid.");

    const saved = await withTransaction(pool, async (client) => {
      const requestResult = await client.query(
        `select r.*,v.name as supplier_name from logistics_truck_requests r
         join master_vendors v on v.id=r.supplier_id
         where r.token_hash=$1 for update of r`,
        [hashPublicToken(token)],
      );
      const request = requestResult.rows[0];
      if (!request) throw createHttpError(404, "Link permintaan tidak ditemukan.");
      if (request.status !== "open" || new Date(request.expires_at).getTime() <= Date.now()) {
        throw createHttpError(410, "Link permintaan sudah berakhir atau dicabut.");
      }
      if (Number(request.submission_count || 0) >= 100) throw createHttpError(409, "Batas pengiriman data armada pada link ini sudah tercapai.");
      let targetTruck = null;
      if (requestedTruckId) {
        const targetResult = await client.query(
          `select t.id,t.supplier_id from logistics_trucks t
           where t.id=$1 and t.supplier_id=$2
             and exists (select 1 from logistics_truck_request_submissions s where s.request_id=$3 and s.truck_id=t.id)
           for update`,
          [requestedTruckId, request.supplier_id, request.id],
        );
        targetTruck = targetResult.rows[0] || null;
        if (!targetTruck) throw createHttpError(404, "Armada yang akan direvisi tidak ditemukan pada link ini.");
      }
      const existing = await client.query(
        `select id,supplier_id from logistics_trucks where plate_normalized=$1${targetTruck ? " and id<>$2" : ""} for update`,
        targetTruck ? [plateNormalized, targetTruck.id] : [plateNormalized],
      );
      if (existing.rows[0] && String(existing.rows[0].supplier_id) !== String(request.supplier_id)) {
        throw createHttpError(409, "Nomor polisi sudah terdaftar pada supplier lain.");
      }
      if (targetTruck && existing.rows[0]) throw createHttpError(409, "Nomor polisi sudah digunakan armada lain.");
      const updateTruckId = targetTruck?.id || existing.rows[0]?.id || null;
      const truckResult = updateTruckId
        ? await client.query(
          `update logistics_trucks set plate_number=$1,plate_normalized=$2,truck_type=$3,company=$4,capacity_kg=$5,
           capacity_cbm=$6,driver_name=$7,driver_phone=$8,status='available'
           where id=$9 returning *`,
          [plateNumber, plateNormalized, truckType, request.supplier_name, capacityKg, capacityCbm, driverName, driverPhone, updateTruckId],
        )
        : await client.query(
          `insert into logistics_trucks
           (supplier_id,plate_number,plate_normalized,truck_type,company,capacity_kg,capacity_cbm,
            driver_name,driver_phone,status)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,'available') returning *`,
          [request.supplier_id, plateNumber, plateNormalized, truckType, request.supplier_name,
            capacityKg, capacityCbm, driverName, driverPhone],
        );
      const truck = truckResult.rows[0];
      await client.query(
        `insert into logistics_truck_request_submissions
         (request_id,truck_id,submitter_name,company,payload)
         values ($1,$2,$3,$4,$5::jsonb)`,
        [request.id, truck.id, submitterName, request.supplier_name, JSON.stringify({
          plateNumber, truckType, capacityKg, capacityCbm, driverName, driverPhone,
        })],
      );
      await client.query(
        `update logistics_truck_requests set submission_count=submission_count+1,last_submitted_at=now()
         where id=$1`,
        [request.id],
      );
      return { truck, supplierName: request.supplier_name };
    });
    res.status(201).json({
      ok: true,
      supplierName: saved.supplierName,
      truck: {
        id: saved.truck.id,
        plateNumber: saved.truck.plate_number,
        truckType: saved.truck.truck_type,
        capacityKg: saved.truck.capacity_kg,
        driverName: saved.truck.driver_name,
      },
    });
  }));

  app.get("/api/logistics/customers", authenticate, asyncRoute(async (req, res) => {
    if (isSupplierUser(req)) throw createHttpError(403, "forbidden");
    const result = await pool.query("select id,name from master_customers order by name,id");
    res.json(result.rows);
  }));

  app.get("/api/logistics/route-timetables/mrp", authenticate, asyncRoute(async (req, res) => {
    if (isSupplierUser(req)) throw createHttpError(403, "forbidden");
    const result = await pool.query("select title,timetable from logistics_route_timetables where id=$1", ["mrp-truck-timetable"]);
    if (!result.rows[0]) throw createHttpError(404, "Table Time PT MRP belum tersedia.");
    res.json(result.rows[0]);
  }));

  app.get("/api/logistics/trucks", authenticate, asyncRoute(async (req, res) => {
    const values = [];
    const filters = [];
    const supplierId = isSupplierUser(req) ? resolveSupplierId(req) : String(req.query.supplierId || "").trim();
    if (supplierId) { values.push(supplierId); filters.push(`t.supplier_id = $${values.length}`); }
    if (req.query.status) { values.push(String(req.query.status)); filters.push(`t.status = $${values.length}`); }
    const result = await pool.query(
      `select t.*, v.name as supplier_name,c.name as customer_name from logistics_trucks t
       left join master_vendors v on v.id = t.supplier_id
       left join master_customers c on c.id=t.customer_id
       ${filters.length ? `where ${filters.join(" and ")}` : ""}
       order by t.plate_normalized`,
      values,
    );
    res.json(result.rows);
  }));

  const saveTruck = async (req, res, id = null) => {
    if (!isSupplierUser(req) && !canEditLogistics(req) && !canManageLogisticsMaster(req)) throw createHttpError(403, "forbidden");
    const body = req.body || {};
    const customerId = String(body.customerId || "").trim() || null;
    if (customerId && isSupplierUser(req)) throw createHttpError(403, "forbidden");
    const supplierId = customerId ? null : resolveSupplierId(req, body.supplierId);
    if (customerId) await assertCustomerExists(pool, customerId);
    const plateNumber = String(body.plateNumber || "").trim();
    const plateNormalized = normalizePlate(plateNumber);
    if (!plateNormalized) throw createHttpError(400, "plateNumber wajib diisi.");
    if (!body.truckType) throw createHttpError(400, "truckType wajib diisi.");
    if (id && isSupplierUser(req)) {
      const owned = await pool.query("select id from logistics_trucks where id = $1 and supplier_id = $2", [id, supplierId]);
      if (!owned.rows[0]) throw createHttpError(404, "Armada tidak ditemukan.");
    }
    const params = [supplierId, plateNumber, plateNormalized, body.truckType, body.company || null,
      body.capacityKg ?? null, body.capacityCbm ?? null, body.innerLengthCm ?? null,
      body.innerWidthCm ?? null, body.innerHeightCm ?? null, body.driverName || null,
      body.driverPhone || null, body.status || "available", req.user.id];
    const result = id
      ? await pool.query(
        `update logistics_trucks set supplier_id=$1,plate_number=$2,plate_normalized=$3,truck_type=$4,
         company=$5,capacity_kg=$6,capacity_cbm=$7,inner_length_cm=$8,inner_width_cm=$9,
         inner_height_cm=$10,driver_name=$11,driver_phone=$12,status=$13,updated_by=$14
         where id=$15 and not is_internal and customer_id is not distinct from $16::text returning *`, [...params, id, customerId],
      )
      : await pool.query(
        `insert into logistics_trucks
         (supplier_id,plate_number,plate_normalized,truck_type,company,capacity_kg,capacity_cbm,
          inner_length_cm,inner_width_cm,inner_height_cm,driver_name,driver_phone,status,created_by,updated_by,customer_id)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$14,$15) returning *`, [...params, customerId],
      );
    if (!result.rows[0]) throw createHttpError(404, "Armada tidak ditemukan.");
    res.status(id ? 200 : 201).json(result.rows[0]);
  };
  app.post("/api/logistics/trucks", authenticate, asyncRoute((req, res) => saveTruck(req, res)));
  app.put("/api/logistics/trucks/:id", authenticate, asyncRoute((req, res) => saveTruck(req, res, toPositiveInt(req.params.id, "id"))));
  app.delete("/api/logistics/trucks/:id", authenticate, asyncRoute(async (req, res) => {
    const id = toPositiveInt(req.params.id, "id");
    if (!isSupplierUser(req) && !canManageLogisticsMaster(req)) throw createHttpError(403, "forbidden");
    const params = [id];
    let sql = "delete from logistics_trucks where id = $1";
    if (isSupplierUser(req)) { params.push(req.user.supplierId); sql += " and supplier_id = $2"; }
    const result = await pool.query(`${sql} returning id`, params);
    if (!result.rows[0]) throw createHttpError(404, "Armada tidak ditemukan.");
    res.json({ ok: true });
  }));

  app.get("/api/logistics/booking-rits", authenticate, asyncRoute(async (req, res) => {
    if (!isSupplierUser(req)) throw createHttpError(403, "forbidden");
    const vendor = (await pool.query(
      "select cycle,rit,delivery_time,delivery_schedule from master_vendors where id=$1", [resolveSupplierId(req)],
    )).rows[0];
    if (!vendor) throw createHttpError(404, "Supplier tidak ditemukan.");
    const schedule = vendor.delivery_schedule?.length ? vendor.delivery_schedule
      : [{ rit: vendor.rit, time: vendor.delivery_time, cycle: vendor.cycle }];
    const validation = validateSupplierCycleSchedule(schedule);
    if (!validation.valid) throw createHttpError(409, "Cycle atau rit order belum valid di Master Supplier.");
    res.json(validation.rows.map(({ rit, time }) => ({ rit, time })));
  }));

  app.get("/api/logistics/weekly-slots", authenticate, asyncRoute(async (req, res) => {
    const date = String(req.query.date || "");
    if (!isDate(date)) throw createHttpError(400, "Tanggal minggu tidak valid.");
    const monday = addCalendarDays(date, -((new Date(date).getUTCDay() + 6) % 7));
    const dates = Array.from({ length: 7 }, (_, day) => addCalendarDays(monday, day));
    const picker = req.query.picker === "1";
    const supplierId = !picker && isSupplierUser(req) ? resolveSupplierId(req) : null;
    const { days, shift, durationMinutes, bufferMinutes, cycle, leadTimeDays, reservations, candidateStarts } = await loadWeeklySlots(pool, {
      dates, supplierId, orderDate: req.query.orderDate, orderRit: req.query.orderRit,
      dockId: toPositiveInt(req.query.dockId, "dockId"),
      shiftId: toPositiveInt(req.query.shiftId, "shiftId"),
      activityType: !supplierId && req.query.activityType === "loading" ? "loading" : "unloading",
      picker,
      special: picker && req.query.special === "1",
      routine: picker && req.query.special !== "1",
      durationMinutes: picker ? toPositiveInt(req.query.durationMinutes, "durationMinutes") : undefined,
      truckId: picker && !isSupplierUser(req) ? toPositiveInt(req.query.truckId, "truckId", { nullable: true }) : null,
      excludeMasterId: picker && !isSupplierUser(req) ? toPositiveInt(req.query.excludeMasterId, "excludeMasterId", { nullable: true }) : null,
    });
    const visibleReservations = picker ? [] : days.flatMap(({ date: shiftDate }) => {
      const shiftWindow = buildAppointmentWindow({ date: shiftDate, startTime: shift.start_time, endTime: shift.end_time, endsNextDay: shift.crosses_midnight });
      return reservations.filter(({ window }) => shiftWindow && windowsOverlap(shiftWindow, window))
        .sort((left, right) => left.window.startAt - right.window.startAt)
        .map(({ row }) => {
          const canSeeDetails = !isSupplierUser(req) || String(row.supplier_id) === String(req.user.supplierId);
          return {
            date: row.planned_date, shiftDate, startTime: row.planned_start_time, endTime: row.planned_end_time,
            endsNextDay: row.ends_next_day,
            ...(canSeeDetails ? { appointmentNumber: row.appointment_number, supplierId: row.supplier_id, supplierName: row.supplier_name,
              customerId: row.customer_id, customerName: row.customer_name,
              rit: row.rit, activityType: row.activity_type, status: row.status, recurring: row.recurring } : {}),
          };
        });
    });
    res.json({ days, breaks: shift.breaks, durationMinutes, bufferMinutes, cycle, leadTimeDays, candidateStarts,
      reservations: visibleReservations,
    });
  }));

  app.get("/api/logistics/slots", authenticate, asyncRoute(async (req, res) => {
    const date = String(req.query.date || "").slice(0, 10);
    if (!isDate(date)) throw createHttpError(400, "Tanggal jadwal tidak valid.");
    const dockId = toPositiveInt(req.query.dockId, "dockId");
    const shiftId = toPositiveInt(req.query.shiftId, "shiftId");
    const dock = (await pool.query("select activity_type from logistics_docks where id=$1 and active=true", [dockId])).rows[0];
    if (!dock) throw createHttpError(404, "Dock aktif tidak ditemukan.");
    const { days, durationMinutes } = await loadWeeklySlots(pool, {
      dates: [date], dockId, shiftId, picker: true, special: true,
      activityType: req.query.activityType || (dock.activity_type === "loading" ? "loading" : "unloading"),
      durationMinutes: toPositiveInt(req.query.durationMinutes || 60, "durationMinutes"),
    });
    res.json({ date, dockId, shiftId, durationMinutes, slots: days[0].slots });
  }));

  const validateMasterScheduleSlot = async (client, data, excludeId = null) => {
    await assertAppointmentReferences(client, data);
    if (data.active === false) return;
    const [existingResult, dockResult, configResult, shift, futureResult] = await Promise.all([
      client.query(
        `select m.weekday,m.dock_id,m.truck_id,m.planned_start_time,m.planned_end_time,m.ends_next_day,
                ${masterStartDayOffsetSql} as day_offset
         from logistics_schedule_masters m join logistics_shifts sh on sh.id=m.shift_id
         where m.active=true and ($1::bigint is null or m.id<>$1)
           and (m.dock_id=$2 or ($3::bigint is not null and m.truck_id=$3))`,
        [excludeId, data.dockId, data.truckId],
      ),
      client.query("select capacity,activity_type,active from logistics_docks where id=$1", [data.dockId]),
      client.query("select buffer_between_trucks_minutes,working_weekdays,holidays,vehicle_rules from logistics_config where id=1"),
      loadShift(client, data.shiftId),
      client.query(
        `select planned_date::text,dock_id,truck_id,planned_start_time,planned_end_time,ends_next_day
         from logistics_appointments
         where planned_date >= (now() at time zone 'Asia/Jakarta')::date - 1
           and master_schedule_id is null and status=any($1::text[])
           and (dock_id=$2 or ($3::bigint is not null and truck_id=$3))`,
        [ACTIVE_APPOINTMENT_STATUSES, data.dockId, data.truckId],
      ),
    ]);
    const dock = dockResult.rows[0];
    if (!dock?.active) throw createHttpError(404, "Dock aktif tidak ditemukan.");
    if (!shift?.active) throw createHttpError(404, "Shift aktif tidak ditemukan.");
    if (dock.activity_type !== "both" && dock.activity_type !== data.activityType) {
      throw createHttpError(409, "Aktivitas tidak sesuai dengan jenis dock.");
    }
    const shiftValidation = validateWindowAgainstShift({
      startTime: data.plannedStartTime,
      endTime: data.plannedEndTime,
      endsNextDay: data.endsNextDay,
      shift,
      breaks: shift.breaks,
    });
    if (!shiftValidation.valid) throw createHttpError(409, shiftValidation.issues.join(" "));
    const workingWeekdays = Array.isArray(configResult.rows[0]?.working_weekdays)
      ? configResult.rows[0].working_weekdays.map(Number)
      : [1, 2, 3, 4, 5];
    if (!workingWeekdays.includes(data.weekday)) {
      throw createHttpError(409, "Hari tersebut bukan hari kerja. Gunakan Jadwal Khusus untuk Sabtu, Minggu, atau hari libur.");
    }
    const dayOffset = Math.floor(shiftValidation.start / 1440);
    const calendarWeekday = (data.weekday + dayOffset) % 7;
    const referenceDate = "2026-01-05";
    const candidateOn = (date) => buildAppointmentWindow({ date, startTime: data.plannedStartTime, endTime: data.plannedEndTime, endsNextDay: data.endsNextDay });
    const candidate = candidateOn(referenceDate);
    await validateVehicleSlot(client, data, configResult.rows[0], candidate);
    const buffer = Number(configResult.rows[0]?.buffer_between_trucks_minutes || 0);
    const recurringDockWindows = [];
    for (const row of existingResult.rows) {
      const offset = weekdayOffset((row.weekday + row.day_offset) % 7, calendarWeekday);
      const occupied = buildAppointmentWindow({ date: addCalendarDays(referenceDate, offset), startTime: row.planned_start_time, endTime: row.planned_end_time, endsNextDay: row.ends_next_day });
      if (!candidate || !occupied || !windowsOverlap(candidate, occupied, buffer)) continue;
      if (data.truckId && Number(row.truck_id) === Number(data.truckId)) {
        throw createHttpError(409, "Armada master bentrok pada jam yang sama.");
      }
      if (Number(row.dock_id) === Number(data.dockId)) recurringDockWindows.push(occupied);
    }
    if (peakOccupiedSlots(candidate, recurringDockWindows, buffer) >= Number(dock.capacity || 1)) {
      throw createHttpError(409, "Kapasitas dock master sudah penuh pada jam tersebut.");
    }
    const futureDockWindows = new Map();
    const holidays = new Set((configResult.rows[0]?.holidays || []).map((day) => String(day).slice(0, 10)));
    for (const row of futureResult.rows) {
      const occurrenceDate = addCalendarDays(row.planned_date, weekdayOffset(calendarWeekday, weekdayOf(row.planned_date)));
      if (holidays.has(addCalendarDays(occurrenceDate, -dayOffset))) continue;
      const occupied = buildAppointmentWindow({ date: row.planned_date, startTime: row.planned_start_time, endTime: row.planned_end_time, endsNextDay: row.ends_next_day });
      if (!occupied || !windowsOverlap(candidateOn(occurrenceDate), occupied, buffer)) continue;
      if (data.truckId && Number(row.truck_id) === Number(data.truckId)) {
        throw createHttpError(409, `Armada master bentrok dengan booking pada ${row.planned_date}.`);
      }
      if (Number(row.dock_id) !== Number(data.dockId)) continue;
      if (!futureDockWindows.has(occurrenceDate)) futureDockWindows.set(occurrenceDate, []);
      const windows = futureDockWindows.get(occurrenceDate);
      windows.push(occupied);
      const realCandidate = candidateOn(occurrenceDate);
      const delta = realCandidate.startAt - candidate.startAt;
      const recurring = recurringDockWindows.map((window) => ({
        startAt: window.startAt + delta, endAt: window.endAt + delta,
      }));
      if (peakOccupiedSlots(realCandidate, [...recurring, ...windows], buffer) >= Number(dock.capacity || 1)) {
        throw createHttpError(409, `Kapasitas dock sudah terisi oleh booking pada ${row.planned_date}.`);
      }
    }
  };

  app.get("/api/logistics/schedule-masters", authenticate, asyncRoute(async (req, res) => {
    const values = [];
    const filters = [];
    if (isSupplierUser(req)) { values.push(resolveSupplierId(req)); filters.push(`m.supplier_id=$${values.length}`); }
    if (req.query.active !== "all") filters.push("m.active=true");
    const result = await pool.query(
      `${masterScheduleSelect} ${filters.length ? `where ${filters.join(" and ")}` : ""}
       order by (m.weekday+6)%7,m.planned_start_time,d.dock_number,m.id`,
      values,
    );
    res.json(result.rows.map(({ vendor_schedule, vendor_cycle, vendor_rit, working_weekdays, ...row }) => {
      const supplierRit = normalizeSupplierCycleRows(vendor_schedule).find((item) => item.rit === Number(row.rit));
      const cycle = parseCycleCode(row.cycle_code) || supplierRit?.cycle
        || (Number(vendor_rit) === Number(row.rit) ? parseCycleCode(vendor_cycle) : null);
      const weekdays = [...(working_weekdays || [1, 2, 3, 4, 5])].map(Number).sort((a, b) => a - b);
      const arrivalIndex = weekdays.indexOf(Number(row.weekday));
      let cycleOrderWeekday = null;
      if (cycle && cycle.z % cycle.y === 0 && arrivalIndex >= 0) {
        const offset = ((cycle.z / cycle.y) % weekdays.length) * (cycle.x % weekdays.length);
        cycleOrderWeekday = weekdays[(arrivalIndex + weekdays.length - (offset % weekdays.length)) % weekdays.length];
      }
      return { ...row, cycle_info: cycle, cycle_order_weekday: cycleOrderWeekday };
    }));
  }));

  app.post("/api/logistics/schedule-masters", authenticate, asyncRoute(async (req, res) => {
    assertScheduleMasterManage(req);
    const data = parseMasterSchedulePayload(req.body || {});
    resolveScheduleParty(req, data);
    const created = await withTransaction(pool, async (client) => {
      await lockWeeklySchedule(client);
      await validateMasterScheduleSlot(client, data);
      const result = await client.query(
        `insert into logistics_schedule_masters
         (supplier_id,truck_id,dock_id,shift_id,weekday,planned_start_time,planned_end_time,ends_next_day,
          activity_type,cycle_code,cycle_x,cycle_y,cycle_z,rit,active,notes,change_reason,created_by,updated_by,customer_id)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$18,$19) returning *`,
        [data.supplierId, data.truckId, data.dockId, data.shiftId, data.weekday, data.plannedStartTime,
          data.plannedEndTime, data.endsNextDay, data.activityType, data.cycleCode, data.cycleX,
          data.cycleY, data.cycleZ, data.rit, data.active !== false, data.notes, data.changeReason, req.user.id, data.customerId],
      );
      return result.rows[0];
    });
    res.status(201).json(created);
  }));

  app.put("/api/logistics/schedule-masters/:id", authenticate, asyncRoute(async (req, res) => {
    assertScheduleMasterManage(req);
    const id = toPositiveInt(req.params.id, "id");
    const updated = await withTransaction(pool, async (client) => {
      await lockWeeklySchedule(client);
      const current = (await client.query("select * from logistics_schedule_masters where id=$1 for update", [id])).rows[0];
      if (!current) throw createHttpError(404, "Jadwal master tidak ditemukan.");
      const data = parseMasterSchedulePayload(req.body || {}, current);
      resolveScheduleParty(req, data);
      await validateMasterScheduleSlot(client, data, id);
      const result = await client.query(
        `update logistics_schedule_masters set
           supplier_id=$1,truck_id=$2,dock_id=$3,shift_id=$4,weekday=$5,planned_start_time=$6,planned_end_time=$7,
           ends_next_day=$8,activity_type=$9,cycle_code=$10,cycle_x=$11,cycle_y=$12,cycle_z=$13,
           rit=$14,active=$15,notes=$16,change_reason=$17,updated_by=$18,updated_at=now(),customer_id=$20
         where id=$19 returning *`,
        [data.supplierId, data.truckId, data.dockId, data.shiftId, data.weekday, data.plannedStartTime,
          data.plannedEndTime, data.endsNextDay, data.activityType, data.cycleCode, data.cycleX,
          data.cycleY, data.cycleZ, data.rit, data.active !== false, data.notes, data.changeReason, req.user.id, id, data.customerId],
      );
      await client.query(
        `update logistics_appointments a set
           supplier_id=$1,truck_id=$2,dock_id=$3,shift_id=$4,planned_start_time=$5,planned_end_time=$6,
           ends_next_day=$7,activity_type=$8,cycle_code=$9,cycle_x=$10,cycle_y=$11,cycle_z=$12,
           rit=$13,notes=$14,updated_by=$15,customer_id=$18,
           status=case when $17::boolean and extract(dow from planned_date)::int=(m.weekday+${masterStartDayOffsetSql})%7 then a.status else 'CANCELLED' end
         from logistics_schedule_masters m join logistics_shifts sh on sh.id=m.shift_id
         where a.master_schedule_id=m.id and m.id=$16 and a.planned_date>=(now() at time zone 'Asia/Jakarta')::date and a.status='SCHEDULED'`,
        [data.supplierId, data.truckId, data.dockId, data.shiftId, data.plannedStartTime,
          data.plannedEndTime, data.endsNextDay, data.activityType, data.cycleCode, data.cycleX,
          data.cycleY, data.cycleZ, data.rit, data.notes, req.user.id, id, data.active !== false, data.customerId],
      );
      return result.rows[0];
    });
    res.json(updated);
  }));

  app.post("/api/logistics/schedule-masters/materialize", authenticate, asyncRoute(async (req, res) => {
    assertInternalEdit(req);
    const date = String(req.body?.date || "").slice(0, 10);
    if (!isDate(date)) throw createHttpError(400, "Tanggal jadwal tidak valid.");
    const config = (await pool.query("select holidays,working_weekdays from logistics_config where id=1")).rows[0] || {};
    const weekday = weekdayOf(date);
    const workingWeekdays = Array.isArray(config.working_weekdays) ? config.working_weekdays.map(Number) : [1, 2, 3, 4, 5];
    const holidays = new Set(Array.isArray(config.holidays) ? config.holidays.map((value) => String(value).slice(0, 10)) : []);
    const workingDay = workingWeekdays.includes(weekday) && !holidays.has(date);
    const outcome = await withTransaction(pool, async (client) => {
      await lockWeeklySchedule(client);
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-master-materialize-${date}`]);
      const masters = (await client.query(
        `select m.*,(day::date+${masterStartDayOffsetSql})::text as actual_date
         from generate_series(($1::date-1)::timestamp,$1::date::timestamp,interval '1 day') day
         join logistics_schedule_masters m on m.weekday=extract(dow from day)::int
         join logistics_shifts sh on sh.id=m.shift_id
         where m.active and m.weekday=any($2::int[]) and not(day::date::text=any($3::text[]))
           and (day::date=$1::date or day::date+${masterStartDayOffsetSql}=$1::date)
         order by actual_date,m.planned_start_time,m.id`,
        [date, workingWeekdays, [...holidays]],
      )).rows;
      let created = 0;
      let skipped = 0;
      for (const master of masters) {
        const actualDate = master.actual_date;
        const exists = await client.query("select id from logistics_appointments where master_schedule_id=$1 and planned_date=$2", [master.id, actualDate]);
        if (exists.rows[0]) { skipped += 1; continue; }
        const data = parseAppointmentPayload({
          supplierId: master.supplier_id, customerId: master.customer_id, truckId: master.truck_id, dockId: master.dock_id, shiftId: master.shift_id,
          plannedDate: actualDate, plannedStartTime: master.planned_start_time, plannedEndTime: master.planned_end_time,
          endsNextDay: master.ends_next_day, activityType: master.activity_type, cycleCode: master.cycle_code,
          rit: master.rit, source: "cycle", status: "SCHEDULED", notes: master.notes,
        });
        try {
          await assertAppointmentReferences(client, data);
          data.masterScheduleId = master.id;
          await validateAppointmentSlot(client, data);
        } catch (error) {
          if ([409, 404].includes(Number(error?.statusCode))) { skipped += 1; continue; }
          throw error;
        }
        const counter = await client.query(
          `select coalesce(max((regexp_match(appointment_number, '(\\d+)$'))[1]::int),0)+1 as next
           from logistics_appointments where planned_date=$1`, [actualDate],
        );
        const appointmentNumber = `APT-${actualDate.replaceAll("-", "")}-${String(counter.rows[0].next).padStart(4, "0")}`;
        await client.query(
          `insert into logistics_appointments
           (appointment_number,master_schedule_id,supplier_id,truck_id,dock_id,shift_id,planned_date,
            planned_start_time,planned_end_time,ends_next_day,activity_type,cycle_code,cycle_x,cycle_y,
            cycle_z,rit,source,status,notes,requested_by,created_by,updated_by,customer_id)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'cycle','SCHEDULED',$17,$18,$18,$18,$19)`,
          [appointmentNumber, master.id, master.supplier_id, master.truck_id, master.dock_id, master.shift_id,
            actualDate, master.planned_start_time, master.planned_end_time, master.ends_next_day, master.activity_type,
            master.cycle_code, master.cycle_x, master.cycle_y, master.cycle_z, master.rit, master.notes, req.user.id, master.customer_id],
        );
        created += 1;
      }
      return { created, skipped };
    });
    res.json({ date, workingDay, ...outcome });
  }));

  app.get("/api/logistics/appointments", authenticate, asyncRoute(async (req, res) => {
    const values = [];
    const filters = [];
    const supplierId = isSupplierUser(req) ? resolveSupplierId(req) : String(req.query.supplierId || "").trim();
    if (supplierId) { values.push(supplierId); filters.push(`a.supplier_id = $${values.length}`); }
    if (req.query.date) { values.push(String(req.query.date).slice(0, 10)); filters.push(`a.planned_date = $${values.length}`); }
    if (req.query.documentNumber != null) {
      assertInternalEdit(req);
      const documentNumber = normalizeDocumentNumber(req.query.documentNumber);
      if (!documentNumber || documentNumber.length > 120) throw createHttpError(400, "Nomor DN/surat jalan tidak valid.");
      values.push(documentNumber);
      filters.push(`upper(trim(dn.dn_number)) = $${values.length}`);
    }
    if (req.query.status) { values.push(String(req.query.status).toUpperCase()); filters.push(`a.status = $${values.length}`); }
    const result = await pool.query(
      `${appointmentSelect} ${filters.length ? `where ${filters.join(" and ")}` : ""}
       order by a.planned_date desc, a.planned_start_time nulls last, a.id desc limit 500`,
      values,
    );
    res.json(result.rows);
  }));

  app.post("/api/logistics/appointments", authenticate, asyncRoute(async (req, res) => {
    if (!isSupplierUser(req) && !canEditLogistics(req)) throw createHttpError(403, "forbidden");
    const data = parseAppointmentPayload(req.body || {});
    resolveScheduleParty(req, data);
    if (!data.plannedDate) throw createHttpError(400, "plannedDate wajib diisi.");
    if (data.isException && !data.exceptionReason) throw createHttpError(400, "Alasan jadwal khusus wajib diisi.");
    const weeklyBooking = isSupplierUser(req) && req.body?.weeklyBooking === true;
    if (isSupplierUser(req)) data.status = weeklyBooking ? "CONFIRMED" : "REQUESTED";
    if (weeklyBooking && (data.activityType !== "unloading" || data.isException)) {
      throw createHttpError(400, "Booking mingguan hanya untuk unloading reguler.");
    }
    if (weeklyBooking && data.truckId) {
      throw createHttpError(400, "Armada aktual dicatat saat kedatangan di Gate.");
    }
    if (["URGENT", "HOLD"].includes(data.status) && !data.overrideReason) {
      throw createHttpError(400, "Alasan override wajib diisi untuk status urgent/hold.");
    }
    if (["SCHEDULED", "CONFIRMED"].includes(data.status) && (!data.dockId || !data.shiftId)) {
      throw createHttpError(400, "Appointment terjadwal wajib memiliki dock dan shift.");
    }
    const created = await withTransaction(pool, async (client) => {
      await lockWeeklySchedule(client);
      await assertAppointmentReferences(client, data);
      await lockAppointmentResources(client, data);
      if (weeklyBooking) {
        const { shiftDate, orderDate, orderRit } = req.body;
        if (!isDate(shiftDate) || ![shiftDate, addCalendarDays(shiftDate, 1)].includes(data.plannedDate)) {
          throw createHttpError(400, "Tanggal shift tidak sesuai dengan slot.");
        }
        const { days, cycle } = await loadWeeklySlots(client, {
          dates: [shiftDate], orderDate, orderRit, supplierId: data.supplierId,
          dockId: data.dockId, shiftId: data.shiftId, activityType: data.activityType,
        });
        const slot = days[0].slots.find((candidate) => candidate.plannedDate === data.plannedDate
          && candidate.startTime === data.plannedStartTime && candidate.endTime === data.plannedEndTime);
        if (!slot) throw createHttpError(409, "Slot sudah terisi atau di luar batas cycle dan lead time. Pilih slot lain.");
        Object.assign(data, { endsNextDay: slot.endsNextDay, cycleCode: cycle.code, rit: String(cycle.rit), source: "supplier" });
        [data.cycleX, data.cycleY, data.cycleZ] = cycle.code.split("-").map(Number);
      }
      await validateAppointmentSlot(client, data);
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-appointment-${data.plannedDate}`]);
      const counterResult = await client.query(
        `select coalesce(max((regexp_match(appointment_number, '(\\d+)$'))[1]::int), 0) + 1 as next
         from logistics_appointments where planned_date = $1`,
        [data.plannedDate],
      );
      const appointmentNumber = `APT-${data.plannedDate.replaceAll("-", "")}-${String(counterResult.rows[0].next).padStart(4, "0")}`;
      const result = await client.query(
        `insert into logistics_appointments
         (appointment_number,supplier_id,delivery_note_id,truck_id,dock_id,shift_id,planned_date,
          planned_start_time,planned_end_time,ends_next_day,activity_type,cycle_code,cycle_x,cycle_y,
          cycle_z,rit,source,status,override_reason,notes,is_exception,exception_reason,requested_by,created_by,updated_by,customer_id)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$23,$23,$24)
         returning *`,
        [appointmentNumber, data.supplierId, data.deliveryNoteId, data.truckId, data.dockId,
          data.shiftId, data.plannedDate, data.plannedStartTime, data.plannedEndTime, data.endsNextDay,
          data.activityType, data.cycleCode, data.cycleX, data.cycleY, data.cycleZ, data.rit,
          data.source, data.status, data.overrideReason, data.notes, data.isException, data.exceptionReason, req.user.id, data.customerId],
      );
      for (const scheduleId of data.scheduleIds) {
        await client.query(
          "insert into logistics_appointment_schedules (appointment_id,schedule_id,created_by) values ($1,$2,$3)",
          [result.rows[0].id, scheduleId, req.user.id],
        );
      }
      return result.rows[0];
    });
    res.status(201).json(created);
  }));

  app.put("/api/logistics/appointments/:id", authenticate, asyncRoute(async (req, res) => {
    if (!isSupplierUser(req) && !canEditLogistics(req)) throw createHttpError(403, "forbidden");
    const id = toPositiveInt(req.params.id, "id");
    const updated = await withTransaction(pool, async (client) => {
      await lockWeeklySchedule(client);
      const existingResult = await client.query("select * from logistics_appointments where id=$1 for update", [id]);
      const existing = existingResult.rows[0];
      if (!existing) throw createHttpError(404, "Appointment tidak ditemukan.");
      if (isSupplierUser(req) && (existing.supplier_id !== req.user.supplierId || !["DRAFT", "REQUESTED"].includes(existing.status))) {
        throw createHttpError(403, "Appointment supplier tidak dapat diubah pada status ini.");
      }
      const data = parseAppointmentPayload(req.body || {}, existing);
      resolveScheduleParty(req, data);
      if (data.isException && !data.exceptionReason) throw createHttpError(400, "Alasan jadwal khusus wajib diisi.");
      if (isSupplierUser(req)) data.status = "REQUESTED";
      if (["URGENT", "HOLD"].includes(data.status) && !data.overrideReason) {
        throw createHttpError(400, "Alasan override wajib diisi untuk status urgent/hold.");
      }
      await assertAppointmentReferences(client, data);
      await lockAppointmentResources(client, data);
      await validateAppointmentSlot(client, data, id);
      const result = await client.query(
        `update logistics_appointments set supplier_id=$1,delivery_note_id=$2,truck_id=$3,dock_id=$4,
         shift_id=$5,planned_date=$6,planned_start_time=$7,planned_end_time=$8,ends_next_day=$9,
         activity_type=$10,cycle_code=$11,cycle_x=$12,cycle_y=$13,cycle_z=$14,rit=$15,source=$16,
         status=$17,override_reason=$18,notes=$19,is_exception=$20,exception_reason=$21,updated_by=$22,customer_id=$24,
         approved_by=case when $17 in ('SCHEDULED','CONFIRMED') then $22 else approved_by end,
         approved_at=case when $17 in ('SCHEDULED','CONFIRMED') then now() else approved_at end
         where id=$23 returning *`,
        [data.supplierId, data.deliveryNoteId, data.truckId, data.dockId, data.shiftId,
          data.plannedDate, data.plannedStartTime, data.plannedEndTime, data.endsNextDay,
          data.activityType, data.cycleCode, data.cycleX, data.cycleY, data.cycleZ,
          data.rit, data.source, data.status, data.overrideReason, data.notes, data.isException, data.exceptionReason, req.user.id, id, data.customerId],
      );
      if (Array.isArray(req.body?.scheduleIds)) {
        await client.query("delete from logistics_appointment_schedules where appointment_id=$1", [id]);
        for (const scheduleId of data.scheduleIds) {
          await client.query(
            "insert into logistics_appointment_schedules (appointment_id,schedule_id,created_by) values ($1,$2,$3)",
            [id, scheduleId, req.user.id],
          );
        }
      }
      return result.rows[0];
    });
    res.json(updated);
  }));

  app.delete("/api/logistics/appointments/:id", authenticate, asyncRoute(async (req, res) => {
    const id = toPositiveInt(req.params.id, "id");
    const values = [id];
    let sql = "delete from logistics_appointments where id=$1 and status in ('DRAFT','REQUESTED','REJECTED','CANCELLED')";
    if (isSupplierUser(req)) { values.push(req.user.supplierId); sql += " and supplier_id=$2"; }
    else if (!canEditLogistics(req)) throw createHttpError(403, "forbidden");
    const result = await pool.query(`${sql} returning id`, values);
    if (!result.rows[0]) throw createHttpError(409, "Appointment tidak ditemukan atau statusnya tidak dapat dihapus.");
    res.json({ ok: true });
  }));

  app.post("/api/logistics/appointments/:id/priority", authenticate, asyncRoute(async (req, res) => {
    assertInternalEdit(req);
    const id = toPositiveInt(req.params.id, "id");
    const action = String(req.body?.action || "").trim().toLowerCase();
    const reason = String(req.body?.reason || "").trim();
    if (!reason) throw createHttpError(400, "Alasan perubahan prioritas wajib diisi.");
    if (!["urgent", "hold", "release", "reject"].includes(action)) throw createHttpError(400, "action prioritas tidak valid.");
    const updated = await withTransaction(pool, async (client) => {
      const currentResult = await client.query("select * from logistics_appointments where id=$1 for update", [id]);
      const current = currentResult.rows[0];
      if (!current) throw createHttpError(404, "Appointment tidak ditemukan.");
      if (current.is_exception && ["urgent", "release"].includes(action)
        && !["admin", "ppic"].includes(String(req.user?.role || "").toLowerCase())) {
        throw createHttpError(403, "Persetujuan kendaraan di luar jadwal memerlukan Admin atau PPIC.");
      }
      const allowed = {
        urgent: ["REQUESTED", "SCHEDULED", "CONFIRMED", "IN_TRANSIT", "LATE"],
        hold: ["REQUESTED", "SCHEDULED", "CONFIRMED", "IN_TRANSIT", "ARRIVED", "WAITING", "CALLED", "IN_PROGRESS", "LATE", "URGENT"],
        release: ["URGENT", "HOLD"],
        reject: ["REQUESTED"],
      };
      if (!allowed[action].includes(current.status)) throw createHttpError(409, `Aksi ${action} tidak diizinkan dari ${current.status}.`);
      let nextStatus = { urgent: "URGENT", hold: "HOLD", reject: "REJECTED" }[action];
      if (action === "release") {
        const registered = await client.query(
          "select 1 from logistics_operations where appointment_id=$1 and status in ('HOLD','URGENT')", [id],
        );
        nextStatus = registered.rowCount ? "WAITING" : current.dock_id && current.shift_id && current.planned_start_time && current.planned_end_time
          ? "SCHEDULED" : "REQUESTED";
      }
      const result = await client.query(
        `update logistics_appointments set status=$1,override_reason=$2,
         source=case when $3='urgent' then 'urgent' else source end,updated_by=$4 where id=$5 returning *`,
        [nextStatus, reason, action, req.user.id, id],
      );
      const operationStatus = ["URGENT", "HOLD", "CANCELLED"].includes(nextStatus) ? nextStatus : null;
      if (operationStatus) {
        await client.query(
          `update logistics_operations set status=$1,
           hold_reason=case when $1='HOLD' then $2 else hold_reason end,updated_at=now()
           where appointment_id=$3 and status not in ('COMPLETED','EXITED','CANCELLED')`,
          [operationStatus, reason, id],
        );
      } else if (action === "release") {
        await client.query(
          `update logistics_operations set status='WAITING',updated_at=now()
           where appointment_id=$1 and status in ('HOLD','URGENT')`,
          [id],
        );
      }
      return result.rows[0];
    });
    res.json(updated);
  }));

  app.get("/api/logistics/andon", authenticate, asyncRoute(async (req, res) => {
    const date = req.query.date ? parseDateKey(req.query.date, "date") : getJakartaNow().date;
    const values = [date];
    let supplierFilter = "";
    if (isSupplierUser(req)) {
      values.push(req.user.supplierId);
      supplierFilter = `and a.supplier_id=$${values.length}`;
    }
    const [appointmentResult, operationResult, dockResult, configResult] = await Promise.all([
      pool.query(
        `${appointmentSelect} where a.planned_date=$1 ${supplierFilter}
         order by a.planned_start_time nulls last,a.id`, values,
      ),
      pool.query(
        `select o.*,a.appointment_number,a.supplier_id,a.customer_id,a.activity_type,a.planned_date,
                a.planned_start_time,a.planned_end_time,a.override_reason,
                coalesce(c.name,v.name) as supplier_name,coalesce(o.actual_plate_number,t.plate_number) as plate_number,
                t.plate_number as planned_plate_number,d.dock_number,d.name as dock_name
         from logistics_operations o
         left join logistics_appointments a on a.id=o.appointment_id
         left join master_vendors v on v.id=a.supplier_id
         left join master_customers c on c.id=a.customer_id
         left join logistics_trucks t on t.id=coalesce(o.truck_id,a.truck_id)
         left join logistics_docks d on d.id=coalesce(o.dock_id,a.dock_id)
         where o.operation_date=$1 ${supplierFilter}
         order by o.queue_number`, values,
      ),
      pool.query("select * from logistics_docks where active=true order by dock_number"),
      pool.query("select * from logistics_config where id=1"),
    ]);
    const appointments = appointmentResult.rows;
    const operations = operationResult.rows;
    const summary = {};
    for (const status of APPOINTMENT_STATUSES) summary[status.toLowerCase()] = appointments.filter((row) => row.status === status).length;
    const visibleDocks = isSupplierUser(req)
      ? dockResult.rows.filter((dock) => operations.some((row) => Number(row.dock_id) === Number(dock.id)))
      : dockResult.rows;
    const docks = visibleDocks.map((dock) => {
      const dockOperations = operations.filter((row) => Number(row.dock_id) === Number(dock.id));
      const active = dockOperations.find((row) => row.status === "IN_PROGRESS")
        || dockOperations.find((row) => row.status === "CALLED") || null;
      const queued = dockOperations.filter((row) => ["ARRIVED", "WAITING", "LATE", "URGENT"].includes(row.status));
      const completed = dockOperations.filter((row) => ["COMPLETED", "EXITED"].includes(row.status));
      return { ...dock, activeOperation: active, queuedCount: queued.length, nextQueue: queued[0] || null, completedCount: completed.length };
    });
    const alerts = operations.filter((row) => ["LATE", "URGENT", "HOLD"].includes(row.status) || row.over_limit_reason)
      .map((row) => ({ id: row.id, type: row.over_limit_reason ? "OVER_LIMIT" : row.status, appointmentNumber: row.appointment_number, supplierName: row.supplier_name, dockName: row.dock_name, reason: row.over_limit_reason || row.hold_reason || row.override_reason || null }));
    res.json({
      date,
      generatedAt: new Date().toISOString(),
      summary: { total: appointments.length, ...summary },
      metrics: buildOperationMetrics(operations, configResult.rows[0]?.arrival_tolerance_minutes),
      docks,
      queue: operations,
      alerts,
    });
  }));

  app.get("/api/logistics/kpi", authenticate, asyncRoute(async (req, res) => {
    const today = getJakartaNow().date;
    const dateFrom = parseDateKey(req.query.dateFrom || today, "dateFrom");
    const dateTo = parseDateKey(req.query.dateTo || today, "dateTo");
    if (dateFrom > dateTo) throw createHttpError(400, "dateFrom tidak boleh melebihi dateTo.");
    if (Date.parse(dateTo) - Date.parse(dateFrom) > 366 * 86400000) throw createHttpError(400, "Periode KPI maksimal satu tahun.");
    const values = [dateFrom, dateTo];
    let supplierId = isSupplierUser(req) ? req.user.supplierId : String(req.query.supplierId || "").trim();
    let supplierFilter = "";
    if (supplierId) {
      values.push(supplierId);
      supplierFilter = `and a.supplier_id=$${values.length}`;
    }
    const [operationResult, appointmentResult, configResult, docksResult, shifts, occupancyResult, bookedResult] = await Promise.all([
      pool.query(
        `select o.*,a.supplier_id,a.customer_id,a.planned_date,a.planned_start_time,a.planned_end_time,a.ends_next_day,
                coalesce(c.name,v.name) as supplier_name,d.name as dock_name
         from logistics_operations o
         left join logistics_appointments a on a.id=o.appointment_id
         left join master_vendors v on v.id=a.supplier_id
         left join master_customers c on c.id=a.customer_id
         left join logistics_docks d on d.id=coalesce(o.dock_id,a.dock_id)
         where o.operation_date between $1 and $2 ${supplierFilter}
         order by o.operation_date,o.queue_number`, values,
      ),
      pool.query(
        `select a.status,a.supplier_id,a.customer_id,coalesce(c.name,v.name) as supplier_name,count(*)::int as total,
           count(*) filter (where a.status in ('SCHEDULED','CONFIRMED','IN_TRANSIT','LATE','URGENT')
             and now() > ((a.planned_date + a.planned_end_time +
               case when a.ends_next_day or a.planned_end_time < a.planned_start_time then interval '1 day' else interval '0' end)
               at time zone 'Asia/Jakarta') + make_interval(mins => (select coalesce(arrival_tolerance_minutes,0) from logistics_config where id=1))
             and not exists (select 1 from logistics_operations o where o.appointment_id=a.id))::int as no_show_count
         from logistics_appointments a left join master_vendors v on v.id=a.supplier_id
         left join master_customers c on c.id=a.customer_id
         where a.planned_date between $1 and $2 ${supplierFilter}
         group by a.status,a.supplier_id,a.customer_id,c.name,v.name`, values,
      ),
      pool.query("select arrival_tolerance_minutes, holidays, working_weekdays, dock_maintenance from logistics_config where id=1"),
      supplierId ? { rows: [] } : pool.query("select id,capacity from logistics_docks where active=true"),
      supplierId ? [] : loadShiftRows(pool),
      supplierId ? { rows: [] } : pool.query(
        `select dock_id,start_time,finish_time,status from logistics_operations
          where start_time < (($2::date + 1)::timestamp at time zone 'Asia/Jakarta')
            and coalesce(finish_time, case when status='IN_PROGRESS' then now() end)
              > ($1::date::timestamp at time zone 'Asia/Jakarta')`, [dateFrom, dateTo],
      ),
      supplierId ? { rows: [] } : pool.query(
        `select id, dock_id, truck_id, planned_date, planned_start_time, planned_end_time, ends_next_day
           from logistics_appointments where planned_date between $1 and $2 and status = any($3::text[])`,
        [dateFrom, dateTo, [...ACTIVE_APPOINTMENT_STATUSES, "COMPLETED", "EXITED"]],
      ),
    ]);
    const bySupplier = new Map();
    for (const row of operationResult.rows) {
      const partyId = row.customer_id ? `customer:${row.customer_id}` : row.supplier_id;
      if (!bySupplier.has(partyId)) bySupplier.set(partyId, []);
      bySupplier.get(partyId).push(row);
    }
    res.json({
      dateFrom,
      dateTo,
      supplierId: supplierId || null,
      metrics: {
        ...buildOperationMetrics(operationResult.rows, configResult.rows[0]?.arrival_tolerance_minutes),
        noShowCount: appointmentResult.rows.reduce((total, row) => total + Number(row.no_show_count || 0), 0),
        scheduleConflictCount: supplierId ? null : scheduleConflictCount(bookedResult.rows, docksResult.rows),
        dockUtilizationRate: supplierId ? null : dockUtilizationRate({
          dateFrom, dateTo, docks: docksResult.rows, shifts, operations: occupancyResult.rows,
          holidays: configResult.rows[0]?.holidays, weekdays: configResult.rows[0]?.working_weekdays,
          maintenance: configResult.rows[0]?.dock_maintenance,
        }),
      },
      appointmentsByStatus: appointmentResult.rows,
      suppliers: [...bySupplier.entries()].map(([id, rows]) => ({ id, name: rows[0]?.supplier_name || id, ...buildOperationMetrics(rows, configResult.rows[0]?.arrival_tolerance_minutes) })),
    });
  }));

  app.get("/api/logistics/operations", authenticate, asyncRoute(async (req, res) => {
    const values = [];
    const filters = [];
    if (req.query.date) { values.push(String(req.query.date).slice(0, 10)); filters.push(`o.operation_date=$${values.length}`); }
    if (isSupplierUser(req)) { values.push(req.user.supplierId); filters.push(`a.supplier_id=$${values.length}`); }
    const result = await pool.query(
      `select o.*,a.appointment_number,a.supplier_id,a.customer_id,a.activity_type,a.planned_date,a.planned_start_time,a.planned_end_time,a.ends_next_day,
              ((a.planned_date + a.planned_end_time + case when a.ends_next_day then interval '1 day' else interval '0' end)
                at time zone 'Asia/Jakarta') as planned_finish_at,
              coalesce(c.name,v.name) as supplier_name,coalesce(o.actual_plate_number,t.plate_number) as plate_number,
              t.plate_number as planned_plate_number,t.truck_type,d.dock_number,d.name as dock_name
       from logistics_operations o
       left join logistics_appointments a on a.id=o.appointment_id
       left join master_vendors v on v.id=a.supplier_id
       left join master_customers c on c.id=a.customer_id
       left join logistics_trucks t on t.id=coalesce(o.truck_id,a.truck_id)
       left join logistics_docks d on d.id=coalesce(o.dock_id,a.dock_id)
       ${filters.length ? `where ${filters.join(" and ")}` : ""}
       order by o.operation_date desc,o.queue_number`,
      values,
    );
    res.json(result.rows);
  }));

  app.post("/api/logistics/operations/register", authenticate, asyncRoute(async (req, res) => {
    assertInternalEdit(req);
    const walkIn = req.body?.walkIn;
    if (walkIn) {
      const arrivalStatus = String(walkIn.status || "").toUpperCase();
      const actualPlate = String(req.body.actualPlate || "").trim().toUpperCase();
      const reason = String(walkIn.reason || "").trim();
      const dockId = toPositiveInt(walkIn.dockId, "dockId");
      const activity = String(walkIn.activityType || "").toLowerCase();
      if (!["ARRIVED", "HOLD", "URGENT"].includes(arrivalStatus) || !ACTIVITY_TYPES.has(activity) || !actualPlate || !reason) {
        throw createHttpError(400, "Aktivitas, nomor polisi aktual, status dan alasan kedatangan wajib diisi.");
      }
      if (arrivalStatus !== "HOLD" && !["admin", "ppic"].includes(String(req.user?.role || "").toLowerCase())) {
        throw createHttpError(403, "Kendaraan di luar jadwal harus menunggu persetujuan Admin atau PPIC.");
      }
      const party = { supplierId: walkIn.supplierId, customerId: String(walkIn.customerId || "").trim() || null, activityType: activity };
      resolveScheduleParty(req, party);
      const { date } = getJakartaNow();
      const created = await withTransaction(pool, async (client) => {
        await lockWeeklySchedule(client);
        if (party.customerId) await assertCustomerExists(client, party.customerId);
        else await assertAppointmentReferences(client, { supplierId: party.supplierId, scheduleIds: [] });
        const dock = (await client.query("select activity_type from logistics_docks where id=$1 and active=true", [dockId])).rows[0];
        if (!dock || ![activity, "both"].includes(dock.activity_type)) throw createHttpError(409, "Dock aktif yang sesuai aktivitas wajib dipilih.");
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-appointment-${date}`]);
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-queue-${date}`]);
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-gate-plate-${normalizePlate(actualPlate)}`]);
        const existing = await client.query(
          `select o.queue_number from logistics_operations o left join logistics_trucks t on t.id=o.truck_id
           where regexp_replace(upper(coalesce(o.actual_plate_number,t.plate_number)),'[^A-Z0-9]','','g')=$1
           and o.status not in ('EXITED','CANCELLED')`,
          [normalizePlate(actualPlate)],
        );
        if (existing.rows.length) throw createHttpError(409, `Kendaraan sudah terdaftar di antrean ${existing.rows[0].queue_number}.`);
        const { rows: [counters] } = await client.query(
          `select
            (select coalesce(max((regexp_match(appointment_number, '(\\d+)$'))[1]::int),0)+1 from logistics_appointments where planned_date=$1) as appointment_no,
            (select coalesce(max(queue_number),0)+1 from logistics_operations where operation_date=$1) as queue_no`, [date],
        );
        const number = `APT-${date.replaceAll("-", "")}-${String(counters.appointment_no).padStart(4, "0")}`;
        const { rows: [appointment] } = await client.query(
          `insert into logistics_appointments (appointment_number,supplier_id,dock_id,planned_date,activity_type,source,status,
             is_exception,exception_reason,override_reason,requested_by,created_by,updated_by,customer_id)
           values ($1,$2,$3,$4,$5,'manual',$6,true,$7,case when $6 in ('HOLD','URGENT') then $7 end,$8,$8,$8,$9) returning id`,
          [number, party.supplierId, dockId, date, activity, arrivalStatus, reason, req.user.id, party.customerId],
        );
        const { rows: [operation] } = await client.query(
          `insert into logistics_operations (appointment_id,operation_date,queue_number,status,dock_id,actual_plate_number,
             method,arrival_time,hold_reason,registered_by)
           values ($1,$2,$3,$4,$5,$6,'officer',now(),case when $4='HOLD' then $7 end,$8) returning *`,
          [appointment.id, date, counters.queue_no, arrivalStatus, dockId, actualPlate, reason, req.user.id],
        );
        return operation;
      });
      res.status(201).json(created);
      return;
    }
    const appointmentId = toPositiveInt(req.body?.appointmentId, "appointmentId");
    const scannedDocument = normalizeDocumentNumber(req.body?.documentNumber);
    if (req.body?.method === "scan" && (!scannedDocument || scannedDocument.length > 120)) {
      throw createHttpError(400, "Nomor DN/surat jalan hasil scan wajib diisi.");
    }
    const now = getJakartaNow();
    const operation = await withTransaction(pool, async (client) => {
      const appointmentResult = await client.query(
        `${appointmentSelect} where a.id=$1 for update of a`, [appointmentId],
      );
      const appointment = appointmentResult.rows[0];
      if (!appointment) throw createHttpError(404, "Appointment tidak ditemukan.");
      if (req.body?.method === "scan" && normalizeDocumentNumber(appointment.dn_number) !== scannedDocument) {
        throw createHttpError(409, "DN/surat jalan hasil scan tidak cocok dengan appointment.");
      }
      if (String(appointment.planned_date).slice(0, 10) !== now.date) {
        throw createHttpError(409, `Appointment terjadwal ${appointment.planned_date}, bukan hari ini.`);
      }
      if (!["SCHEDULED", "CONFIRMED", "IN_TRANSIT", "LATE", "URGENT"].includes(appointment.status)) {
        throw createHttpError(409, `Appointment berstatus ${appointment.status} tidak dapat diregistrasi.`);
      }
      const actualPlate = String(req.body?.actualPlate || req.body?.confirmPlate || appointment.plate_number || "").trim().toUpperCase() || null;
      const config = (await client.query("select * from logistics_config where id=1")).rows[0];
      const start = parseTimeMinutes(appointment.planned_start_time);
      const tolerance = Number(config?.arrival_tolerance_minutes || 0);
      let status = "ARRIVED";
      if (start != null && now.minutes < start - tolerance) status = "WAITING";
      if (start != null && now.minutes > start + tolerance) status = "LATE";
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-queue-${now.date}`]);
      const plateKey = normalizePlate(actualPlate);
      if (plateKey) {
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-gate-plate-${plateKey}`]);
        const occupied = await client.query(
          `select 1 from logistics_operations o left join logistics_trucks t on t.id=o.truck_id
            where regexp_replace(upper(coalesce(o.actual_plate_number,t.plate_number)),'[^A-Z0-9]','','g')=$1
              and o.status not in ('EXITED','CANCELLED') limit 1`, [plateKey],
        );
        if (occupied.rowCount) throw createHttpError(409, "Nomor polisi sudah berada dalam antrean atau proses aktif.");
      }
      if (appointment.delivery_note_id) {
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-gate-dn-${appointment.delivery_note_id}`]);
        const used = await client.query(
          `select 1 from logistics_operations o join logistics_appointments a on a.id=o.appointment_id
            where a.delivery_note_id=$1 and o.status<>'CANCELLED' limit 1`, [appointment.delivery_note_id],
        );
        if (used.rowCount) throw createHttpError(409, "DN/surat jalan sudah pernah diregistrasi.");
      }
      const queue = await client.query(
        "select coalesce(max(queue_number),0)+1 as next from logistics_operations where operation_date=$1",
        [now.date],
      );
      const inserted = await client.query(
        `insert into logistics_operations
         (appointment_id,operation_date,queue_number,status,dock_id,truck_id,actual_plate_number,method,arrival_time,registered_by)
         values ($1,$2,$3,$4,$5,$6,$7,$8,now(),$9) returning *`,
        [appointment.id, now.date, queue.rows[0].next, status, appointment.dock_id,
          appointment.truck_id, actualPlate, req.body?.method === "scan" ? "scan" : "officer", req.user.id],
      );
      await client.query("update logistics_appointments set status=$1,updated_by=$2 where id=$3", [status, req.user.id, appointment.id]);
      return inserted.rows[0];
    });
    res.status(201).json(operation);
  }));

  app.post("/api/logistics/operations/:id/transition", authenticate, asyncRoute(async (req, res) => {
    assertInternalEdit(req);
    const id = toPositiveInt(req.params.id, "id");
    const action = String(req.body?.action || "").toLowerCase();
    const allowed = {
      call: ["ARRIVED", "WAITING", "LATE", "URGENT"],
      start: ["CALLED", "ARRIVED", "WAITING", "LATE", "URGENT"],
      finish: ["IN_PROGRESS"],
      exit: ["COMPLETED"],
      hold: ["ARRIVED", "WAITING", "CALLED", "IN_PROGRESS", "LATE", "URGENT"],
      cancel: ["ARRIVED", "WAITING", "CALLED", "IN_PROGRESS", "LATE", "URGENT", "HOLD"],
    };
    const nextStatus = { call: "CALLED", start: "IN_PROGRESS", finish: "COMPLETED", exit: "EXITED", hold: "HOLD", cancel: "CANCELLED" }[action];
    if (!nextStatus) throw createHttpError(400, "action tidak valid.");
    const updated = await withTransaction(pool, async (client) => {
      const currentResult = await client.query("select * from logistics_operations where id=$1 for update", [id]);
      const current = currentResult.rows[0];
      if (!current) throw createHttpError(404, "Operasi tidak ditemukan.");
      if (req.body?.expectedStatus != null && req.body.expectedStatus !== current.status) {
        throw createHttpError(409, "Status kendaraan sudah berubah. Periksa langkah terbaru sebelum melanjutkan.");
      }
      if (!allowed[action].includes(current.status)) throw createHttpError(409, `Aksi ${action} tidak diizinkan dari ${current.status}.`);
      const dockId = toPositiveInt(req.body?.dockId ?? current.dock_id, "dockId", { nullable: true });
      if (["call", "start"].includes(action) && !dockId) throw createHttpError(400, "dockId wajib diisi.");
      if (action === "start") {
        await client.query("select pg_advisory_xact_lock(hashtext($1))", [`logistics-start-dock-${dockId}`]);
        const dockResult = await client.query(
          `select d.capacity,d.activity_type,a.activity_type as appointment_activity,t.truck_type,
             c.vehicle_rules,c.dock_maintenance
             from logistics_docks d left join logistics_appointments a on a.id=$2
             left join logistics_trucks t on t.id=coalesce($3,a.truck_id)
             cross join logistics_config c
            where d.id=$1 and d.active=true`, [dockId, current.appointment_id, current.truck_id],
        );
        const dock = dockResult.rows[0];
        if (!dock) throw createHttpError(409, "Dock tidak aktif atau tidak ditemukan.");
        if (dock.appointment_activity && ![dock.appointment_activity, "both"].includes(dock.activity_type)) {
          throw createHttpError(409, "Aktivitas jadwal tidak sesuai dengan jenis dock.");
        }
        applyVehicleDockRule(dockId, getVehicleRule(dock, dock.truck_type));
        const gateNow = getJakartaNow();
        const minute = Date.parse(gateNow.date) / 60000 + gateNow.minutes;
        if (blockedByMaintenance(dock, dockId, { startAt: minute, endAt: minute + 1 })) {
          throw createHttpError(409, "Dock dalam periode maintenance.", { apiCode: "DOCK_MAINTENANCE" });
        }
        const conflict = await client.query(
          `select id,queue_number from logistics_operations
           where dock_id=$1 and status='IN_PROGRESS' and id<>$2 order by queue_number`,
          [dockId, id],
        );
        if (conflict.rows.length >= Number(dock.capacity || 1)) {
          throw createHttpError(409, `Dock sedang digunakan antrean ${conflict.rows.map((row) => row.queue_number).join(", ")}. Kapasitas penuh.`);
        }
      }
      let overLimitReason = null;
      if (action === "finish") {
        if (!current.start_time) throw createHttpError(409, "Operasi belum dimulai.");
        const limitResult = await client.query(
          `select coalesce(d.max_time_minutes,
             case when a.activity_type='loading' then c.default_loading_minutes else c.default_unloading_minutes end) as max_minutes,
             a.activity_type,t.truck_type,c.vehicle_rules,
             ((a.planned_date + a.planned_end_time + case when a.ends_next_day then interval '1 day' else interval '0' end)
                at time zone 'Asia/Jakarta') as planned_finish_at
           from logistics_operations o
           left join logistics_appointments a on a.id=o.appointment_id
           left join logistics_docks d on d.id=coalesce(o.dock_id,a.dock_id)
           left join logistics_trucks t on t.id=coalesce(o.truck_id,a.truck_id)
           cross join logistics_config c where o.id=$1`, [id],
        );
        const elapsed = (Date.now() - new Date(current.start_time).getTime()) / 60000;
        const limits = limitResult.rows[0];
        const typeLimit = getVehicleRule(limits, limits?.truck_type)?.[limits?.activity_type];
        const maxMinutes = Math.min(Number(limits?.max_minutes || 120), Number(typeLimit) || Infinity);
        const deadline = limits?.planned_finish_at;
        if (elapsed > maxMinutes || (deadline && Date.now() > new Date(deadline).getTime())) {
          overLimitReason = String(req.body?.overLimitReason || "").trim();
          if (!overLimitReason) throw createHttpError(400, "Alasan over-limit wajib diisi.", { apiCode: "OVER_LIMIT_REASON_REQUIRED" });
        }
      }
      if (action === "hold" && !String(req.body?.holdReason || "").trim()) throw createHttpError(400, "holdReason wajib diisi.");
      const timeColumn = { call: "called_time", start: "start_time", finish: "finish_time", exit: "exit_time" }[action];
      const result = await client.query(
        `update logistics_operations set status=$1,dock_id=$2,pic=coalesce($3,pic),
         hold_reason=case when $4='hold' then $5 else hold_reason end,
         over_limit_reason=coalesce($6,over_limit_reason),
         ${timeColumn ? `${timeColumn}=now(),` : ""} updated_at=now()
         where id=$7 returning *`,
        [nextStatus, dockId, req.body?.pic || null, action, req.body?.holdReason || null, overLimitReason, id],
      );
      if (current.appointment_id) {
        await client.query("update logistics_appointments set status=$1,updated_by=$2 where id=$3", [nextStatus, req.user.id, current.appointment_id]);
      }
      return result.rows[0];
    });
    res.json(updated);
  }));
};

