import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import pg from "pg";

import { registerLogisticsRoutes } from "../routes/logistics.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(scriptDir, "../.env") });
dotenv.config({ path: path.resolve(scriptDir, "../../.env"), override: false });

const { Pool } = pg;
pg.types.setTypeParser(1082, (value) => value);
const realPool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined,
});
const baseClient = await realPool.connect();

const routes = new Map();
const app = {};
for (const method of ["get", "post", "put", "delete"]) {
  app[method] = (routePath, ...handlers) => {
    routes.set(`${method.toUpperCase()} ${routePath}`, handlers);
  };
}

const noOpResult = { rows: [], rowCount: 0 };
const transactionClient = {
  query: async (...args) => {
    const text = String(typeof args[0] === "string" ? args[0] : args[0]?.text || "").trim().toLowerCase();
    if (["begin", "commit", "rollback"].includes(text)) return noOpResult;
    return baseClient.query(...args);
  },
  release: () => {},
};
const testPool = {
  query: (...args) => baseClient.query(...args),
  connect: async () => transactionClient,
};

const authenticate = (_req, _res, next) => next();
const smokeEmails = [];
const parseEmailRecipients = (value) => String(value || "").split(/[;,\n]+/).map((item) => item.trim()).filter(Boolean);
registerLogisticsRoutes(app, {
  pool: testPool,
  authenticate,
  parseEmailRecipients,
  isValidEmailRecipient: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value || "")),
  getPublicAppUrl: () => "https://uat.example.test",
  sendHtmlEmail: async (payload) => {
    smokeEmails.push(payload);
    return { sent: true, accepted: payload.to, pending: [], rejected: [], smtpStatus: "accepted", messageId: "uat-truck-request-email" };
  },
});

const invoke = async (method, routePath, { user, body = {}, query = {}, params = {} } = {}) => {
  const handlers = routes.get(`${method} ${routePath}`);
  if (!handlers) throw new Error(`Route tidak terdaftar: ${method} ${routePath}`);
  const req = { user, body, query, params };
  const res = {
    statusCode: 200,
    payload: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.payload = payload; return this; },
  };
  await handlers.at(-1)(req, res);
  if (res.statusCode >= 400) {
    throw new Error(`${method} ${routePath} -> ${res.statusCode}: ${res.payload?.error || "unknown"}`);
  }
  return res.payload;
};

const jakartaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());
const moveDate = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const todayWeekday = new Date(jakartaDate).getUTCDay();
const workDate = moveDate(jakartaDate, todayWeekday === 0 ? 1 : todayWeekday === 6 ? 2 : 0);
const workWeekday = new Date(workDate).getUTCDay();

try {
  await baseClient.query("begin");
  const userResult = await baseClient.query("select id,username from users order by (role='admin') desc,id limit 1");
  const vendorResult = await baseClient.query(`
    select id,delivery_schedule,cycle,rit,delivery_time
    from master_vendors
    where id in ('FT','ISTW','SPS','SSWP')
    order by id limit 1
  `);
  if (!userResult.rows[0] || !vendorResult.rows[0]) throw new Error("User atau vendor valid untuk smoke test tidak tersedia.");
  const user = {
    id: userResult.rows[0].id,
    username: userResult.rows[0].username,
    role: "admin",
    permissions: { editSchedules: true, manageMaster: true },
    supplierId: null,
  };
  const vendor = vendorResult.rows[0];
  const vendorSchedule = Array.isArray(vendor.delivery_schedule) && vendor.delivery_schedule.length > 0
    ? vendor.delivery_schedule
    : [{ rit: vendor.rit, time: vendor.delivery_time, cycle: vendor.cycle }];
  const firstSlot = vendorSchedule[0];

  const config = await invoke("GET", "/api/logistics/config", { user });
  const mrpTimetable = await invoke("GET", "/api/logistics/route-timetables/mrp", { user });
  const mrpFleet = (await invoke("GET", "/api/logistics/trucks", { user })).filter((row) => row.is_internal);
  const timetablePlates = new Set(mrpTimetable.timetable.flatMap(({ plates }) => plates));
  if (timetablePlates.size !== 10 || [...timetablePlates].some((plate) => !mrpFleet.some((row) => row.plate_number === plate))
    || mrpTimetable.timetable.reduce((count, group) => count + group.rows.length, 0) !== 58) {
    throw new Error("Data armada dan tabel rit PT MRP harus lengkap.");
  }
  const dock = await invoke("POST", "/api/logistics/docks", {
    user,
    body: { dockNumber: 9999, name: "TEST API Dock", activityType: "both", maxTimeMinutes: 120 },
  });
  const shift = await invoke("POST", "/api/logistics/shifts", {
    user,
    body: {
      name: `TEST API Shift ${Date.now()}`,
      startTime: "00:00",
      endTime: "23:59",
      breaks: [{ label: "Break 1", startTime: "09:30", endTime: "09:45" }, { label: "Test Break", startTime: "12:00", endTime: "12:15" }],
    },
  });
  const legacyBreak = await invoke("POST", "/api/logistics/shifts", {
    user,
    body: {
      name: `Break UAT ${Date.now()}`, startTime: "00:00", endTime: "23:59",
      breaks: [{ label: "Istirahat", startTime: "15:00", endTime: "15:15" }],
    },
  });
  const shiftRows = await invoke("GET", "/api/logistics/shifts", { user });
  if (!shiftRows.find((row) => row.id === legacyBreak.id)?.is_legacy_break
    || !shiftRows.find((row) => row.id === shift.id)?.effective_breaks.some((row) => row.start_time === "15:00:00")) {
    throw new Error("Break lama harus tampil sebagai jam istirahat pada shift yang sesuai.");
  }
  const picker = await invoke("GET", "/api/logistics/weekly-slots", {
    user, query: { date: workDate, dockId: dock.id, shiftId: shift.id, picker: "1", durationMinutes: 15 },
  });
  if (picker.days.length !== 7 || !picker.days.some((day) => day.slots.length)
    || picker.days.flatMap((day) => day.slots).some((slot) => slot.startTime === "15:00")) {
    throw new Error("Picker mingguan harus menyediakan pilihan hari dan mengunci break lama.");
  }
  if (!picker.candidateStarts.includes("15:15") || picker.candidateStarts.includes("15:00")) {
    throw new Error("Jam dasar picker harus dihitung menurut interval dan break.");
  }
  let legacyBreakBlocked = false;
  try {
    await invoke("POST", "/api/logistics/appointments", {
      user, body: { supplierId: vendor.id, dockId: dock.id, shiftId: shift.id, plannedDate: workDate,
        plannedStartTime: "15:00", plannedEndTime: "15:15", status: "SCHEDULED" },
    });
  } catch (error) {
    legacyBreakBlocked = /break uat/i.test(error.message);
  }
  if (!legacyBreakBlocked) throw new Error("Server harus menolak simpan pada jam break lama.");
  const truck = await invoke("POST", "/api/logistics/trucks", {
    user,
    body: { supplierId: vendor.id, plateNumber: `TEST ${Date.now()}`, truckType: "TEST" },
  });
  const customerId = `UAT-${Date.now()}`;
  await baseClient.query("insert into master_customers (id,name) values ($1,$2)", [customerId, "Customer UAT"]);
  const customerTruck = await invoke("POST", "/api/logistics/trucks", {
    user, body: { customerId, plateNumber: `UAT CUSTOMER ${Date.now()}`, truckType: "TEST" },
  });
  const customerList = await invoke("GET", "/api/logistics/customers", { user });
  if (!customerList.some((row) => row.id === customerId) || customerTruck.customer_id !== customerId || customerTruck.supplier_id) {
    throw new Error("Armada Loading harus terkait dengan Master Customer.");
  }
  const scheduleMaster = await invoke("POST", "/api/logistics/schedule-masters", {
    user,
    body: {
      supplierId: vendor.id,
      truckId: truck.id,
      dockId: dock.id,
      shiftId: shift.id,
      weekday: workWeekday,
      plannedStartTime: "20:00",
      plannedEndTime: "21:00",
      activityType: "unloading",
      cycleCode: firstSlot.cycle,
      rit: firstSlot.rit,
      changeReason: "Smoke test jadwal master tetap",
    },
  });
  const alternateWeekday = workWeekday >= 5 ? 1 : workWeekday + 1;
  const alternateDayMaster = await invoke("POST", "/api/logistics/schedule-masters", {
    user,
    body: {
      customerId, truckId: customerTruck.id, dockId: dock.id, shiftId: shift.id,
      weekday: alternateWeekday, plannedStartTime: "20:00", plannedEndTime: "21:00",
      activityType: "loading", changeReason: "Smoke test slot sama pada hari berbeda",
    },
  });
  if (!alternateDayMaster.id || alternateDayMaster.customer_id !== customerId) throw new Error("Jadwal Loading Customer pada hari berbeda seharusnya diizinkan.");
  let weeklyConflictBlocked = false;
  try {
    await invoke("POST", "/api/logistics/schedule-masters", {
      user,
      body: {
        customerId, truckId: customerTruck.id, dockId: dock.id, shiftId: shift.id, weekday: workWeekday,
        plannedStartTime: "20:15", plannedEndTime: "20:45", activityType: "loading",
        changeReason: "Smoke test bentrok mingguan harus ditolak",
      },
    });
  } catch (error) {
    weeklyConflictBlocked = /bentrok|kapasitas/i.test(String(error.message));
  }
  if (!weeklyConflictBlocked) throw new Error("Bentrok loading dengan unloading pada dock dan hari yang sama belum ditolak.");
  for (const [activityType, weekday] of [["loading", workWeekday], ["unloading", alternateWeekday]]) {
    const picker = await invoke("GET", "/api/logistics/weekly-slots", {
      user, query: { date: workDate, dockId: dock.id, shiftId: shift.id, picker: "1", durationMinutes: 15, activityType },
    });
    const day = picker.days.find(({ date }) => new Date(date).getUTCDay() === weekday);
    if (!day?.slots.length || day.slots.some(({ startTime }) => startTime >= "20:00" && startTime < "21:00")) {
      throw new Error(`Picker ${activityType} harus mengunci slot yang terisi aktivitas lain.`);
    }
  }
  let specialConflictBlocked = false;
  try {
    await invoke("POST", "/api/logistics/appointments", {
      user,
      body: {
        customerId, truckId: customerTruck.id, dockId: dock.id, shiftId: shift.id, plannedDate: workDate, activityType: "loading",
        plannedStartTime: "20:15", plannedEndTime: "20:45", status: "SCHEDULED",
        isException: true, exceptionReason: "Smoke test konflik lintas aktivitas",
      },
    });
  } catch (error) {
    specialConflictBlocked = /409.*kapasitas/i.test(error.message);
  }
  if (!specialConflictBlocked) throw new Error("Jadwal khusus loading bentrok dengan jadwal rutin unloading.");
  let breakBlocked = false;
  try {
    await invoke("POST", "/api/logistics/schedule-masters", {
      user,
      body: {
        supplierId: vendor.id, dockId: dock.id, shiftId: shift.id, weekday: workWeekday,
        plannedStartTime: "12:00", plannedEndTime: "12:30", activityType: "unloading",
        changeReason: "Smoke test break harus ditolak",
      },
    });
  } catch (error) {
    breakBlocked = /break|istirahat/i.test(String(error.message));
  }
  if (!breakBlocked) throw new Error("Slot yang menyentuh jam break belum ditolak.");
  const supplierUser = { ...user, role: "supplier", supplierId: vendor.id };
  const supplierTrucks = await invoke("GET", "/api/logistics/trucks", { user: supplierUser });
  if (supplierTrucks.some((row) => row.customer_id)) throw new Error("Armada Customer terlihat oleh akun supplier.");
  const customerDate = new Date(`${workDate}T00:00:00Z`);
  customerDate.setUTCDate(customerDate.getUTCDate() + ((alternateWeekday - workWeekday + 7) % 7));
  const plannedCustomerDate = customerDate.toISOString().slice(0, 10);
  await invoke("POST", "/api/logistics/schedule-masters/materialize", { user, body: { date: plannedCustomerDate } });
  const customerAppointments = await invoke("GET", "/api/logistics/appointments", { user, query: { date: plannedCustomerDate } });
  if (!customerAppointments.some((row) => row.master_schedule_id === alternateDayMaster.id && row.customer_id === customerId && row.customer_name === "Customer UAT")) {
    throw new Error("Customer hilang saat jadwal Loading menjadi appointment.");
  }
  const supplierAppointments = await invoke("GET", "/api/logistics/appointments", { user: supplierUser, query: { date: plannedCustomerDate } });
  if (supplierAppointments.some((row) => row.customer_id)) throw new Error("Appointment Customer terlihat oleh akun supplier.");
  const nightShift = await invoke("POST", "/api/logistics/shifts", {
    user, body: { name: `Shift Malam UAT ${Date.now()}`, startTime: "20:30", endTime: "04:30", crossesMidnight: true },
  });
  const friday = moveDate(workDate, (5 - workWeekday + 7) % 7);
  const saturday = moveDate(friday, 1);
  const fridayRoutine = { supplierId: vendor.id, dockId: dock.id, shiftId: nightShift.id, weekday: 5, activityType: "unloading", changeReason: "Uji jadwal lintas tengah malam" };
  await invoke("POST", "/api/logistics/schedule-masters", {
    user, body: { ...fridayRoutine, plannedStartTime: "23:45", plannedEndTime: "00:30", endsNextDay: true },
  });
  const nightPicker = await invoke("GET", "/api/logistics/weekly-slots", {
    user, query: { date: friday, dockId: dock.id, shiftId: nightShift.id, activityType: "loading", picker: "1", durationMinutes: 15 },
  });
  const fridaySlots = nightPicker.days.find(({ date }) => date === friday)?.slots;
  if (fridaySlots?.some(({ startTime }) => startTime === "00:30") || !fridaySlots?.some(({ startTime }) => startTime === "00:45")) {
    throw new Error("Slot Loading lintas tengah malam harus menghormati buffer Unloading.");
  }
  const customerNight = { customerId, truckId: customerTruck.id, dockId: dock.id, shiftId: nightShift.id, weekday: 5, activityType: "loading", changeReason: "Uji Loading setelah tengah malam" };
  let overnightConflictBlocked = false;
  try {
    await invoke("POST", "/api/logistics/schedule-masters", {
      user, body: { ...customerNight, plannedStartTime: "00:15", plannedEndTime: "00:30" },
    });
  } catch (error) {
    overnightConflictBlocked = /409.*kapasitas/i.test(error.message);
  }
  if (!overnightConflictBlocked) throw new Error("Jadwal rutin lintas tengah malam yang bentrok belum ditolak.");
  const earlyMaster = await invoke("POST", "/api/logistics/schedule-masters", {
    user, body: { ...customerNight, plannedStartTime: "00:45", plannedEndTime: "01:00" },
  });
  const nextDayPicker = await invoke("GET", "/api/logistics/slots", {
    user, query: { date: saturday, dockId: dock.id, shiftId: shift.id, activityType: "unloading", durationMinutes: 15 },
  });
  if (nextDayPicker.slots.some(({ startTime }) => startTime === "00:45")) {
    throw new Error("Slot Sabtu harus menghormati jadwal Loading Jumat setelah tengah malam.");
  }
  let specialOvernightConflictBlocked = false;
  try {
    await invoke("POST", "/api/logistics/appointments", {
      user, body: { supplierId: vendor.id, dockId: dock.id, shiftId: shift.id, plannedDate: saturday, activityType: "unloading",
        plannedStartTime: "00:45", plannedEndTime: "01:00", status: "SCHEDULED", isException: true, exceptionReason: "Uji bentrok jadwal khusus" },
    });
  } catch (error) {
    specialOvernightConflictBlocked = /409.*kapasitas/i.test(error.message);
  }
  if (!specialOvernightConflictBlocked) throw new Error("Jadwal khusus Sabtu bentrok dengan jadwal rutin Jumat malam.");
  await invoke("POST", "/api/logistics/appointments", {
    user, body: { supplierId: vendor.id, dockId: dock.id, shiftId: shift.id, plannedDate: saturday, activityType: "unloading",
      plannedStartTime: "02:00", plannedEndTime: "02:30", status: "SCHEDULED", isException: true, exceptionReason: "Uji bentrok dari jadwal khusus" },
  });
  let existingSpecialConflictBlocked = false;
  try {
    await invoke("POST", "/api/logistics/schedule-masters", {
      user, body: { ...customerNight, plannedStartTime: "02:15", plannedEndTime: "02:45" },
    });
  } catch (error) {
    existingSpecialConflictBlocked = /409.*booking/i.test(error.message);
  }
  if (!existingSpecialConflictBlocked) throw new Error("Master Jumat malam harus menghormati booking Sabtu yang lebih dulu dibuat.");
  for (const date of [saturday, friday, saturday]) {
    await invoke("POST", "/api/logistics/schedule-masters/materialize", { user, body: { date } });
  }
  await invoke("PUT", "/api/logistics/schedule-masters/:id", {
    user, params: { id: earlyMaster.id }, body: { notes: "Uji revisi appointment dini hari", changeReason: "Pemeriksaan alur jadwal malam" },
  });
  const earlyAppointments = (await invoke("GET", "/api/logistics/appointments", { user, query: { date: saturday } }))
    .filter((row) => row.master_schedule_id === earlyMaster.id);
  if (earlyAppointments.length !== 1 || earlyAppointments[0].status !== "SCHEDULED"
    || !earlyAppointments[0].appointment_number.startsWith(`APT-${saturday.replaceAll("-", "")}-`)) {
    throw new Error("Appointment setelah tengah malam harus dibuat satu kali pada tanggal aktual.");
  }
  const customerSpecial = await invoke("POST", "/api/logistics/appointments", {
    user, body: {
      customerId, truckId: mrpFleet.find((row) => row.plate_number === "B 9384 TCL").id,
      dockId: dock.id, shiftId: shift.id, plannedDate: plannedCustomerDate,
      plannedStartTime: "08:00", plannedEndTime: "08:30", activityType: "loading", status: "SCHEDULED",
      isException: true, exceptionReason: "Smoke test jadwal khusus Customer",
    },
  });
  const revisedCustomer = await invoke("PUT", "/api/logistics/appointments/:id", {
    user, params: { id: customerSpecial.id }, body: { notes: "Uji revisi jadwal Customer" },
  });
  if (revisedCustomer.customer_id !== customerId || revisedCustomer.supplier_id) throw new Error("Customer tidak bertahan saat revisi jadwal khusus.");
  const customerWalkIn = await invoke("POST", "/api/logistics/operations/register", {
    user, body: { actualPlate: "B 9876 UAT C", walkIn: { customerId, activityType: "loading", dockId: dock.id, status: "HOLD", reason: "Uji Gate Loading Customer" } },
  });
  const customerOperations = await invoke("GET", "/api/logistics/operations", { user });
  if (!customerOperations.some((row) => row.id === customerWalkIn.id && row.customer_id === customerId && row.supplier_name === "Customer UAT")) {
    throw new Error("Customer hilang pada antrean Gate Loading.");
  }
  const futureMonday = new Date(`${workDate}T00:00:00Z`);
  futureMonday.setUTCDate(futureMonday.getUTCDate() + 7 + ((8 - workWeekday) % 7));
  const orderDate = futureMonday.toISOString().slice(0, 10);
  await baseClient.query("update master_vendors set lead_time_days=1 where id=$1", [vendor.id]);
  const weekly = await invoke("GET", "/api/logistics/weekly-slots", {
    user: supplierUser, query: { date: orderDate, dockId: dock.id, shiftId: shift.id, orderDate, orderRit: firstSlot.rit },
  });
  if (weekly.days.length !== 7 || !weekly.cycle || weekly.leadTimeDays !== 1 || weekly.days[0].slots.length) {
    throw new Error("Papan mingguan gagal menerapkan cycle dan lead time.");
  }
  if (weekly.days.slice(5).some((day) => day.slots.length)) throw new Error("Sabtu/Minggu menerima booking reguler.");
  if (weekly.days.flatMap((day) => day.slots).some((slot) => slot.startTime < "12:15" && slot.endTime > "12:00")) {
    throw new Error("Papan menawarkan slot melintasi break.");
  }
  const selectedDay = weekly.days.find((day) => day.slots.length);
  const selected = selectedDay?.slots[0];
  if (!selected) throw new Error("Slot mingguan tersedia tidak ditemukan.");
  const booking = {
    weeklyBooking: true, shiftDate: selectedDay.date, orderDate, orderRit: firstSlot.rit,
    dockId: dock.id, shiftId: shift.id, plannedDate: selected.plannedDate,
    plannedStartTime: selected.startTime, plannedEndTime: selected.endTime,
  };
  const booked = await invoke("POST", "/api/logistics/appointments", { user: supplierUser, body: booking });
  if (booked.status !== "CONFIRMED" || booked.cycle_code !== weekly.cycle.code || Number(booked.rit) !== weekly.cycle.rit) {
    throw new Error("Booking supplier gagal terkonfirmasi dengan cycle dan rit master.");
  }
  let duplicateBlocked = false;
  try {
    await invoke("POST", "/api/logistics/appointments", { user: supplierUser, body: booking });
  } catch (error) {
    duplicateBlocked = /slot sudah terisi/i.test(error.message);
  }
  if (!duplicateBlocked) throw new Error("Booking slot yang sama belum ditolak.");
  const masterRows = await invoke("GET", "/api/logistics/schedule-masters", { user });
  if (!masterRows.some((row) => Number(row.id) === Number(scheduleMaster.id))) throw new Error("Jadwal master tidak terbaca kembali.");
  const ownRoutines = await invoke("GET", "/api/logistics/schedule-masters", { user: supplierUser });
  const ownMaster = ownRoutines.find((row) => row.id === scheduleMaster.id);
  if (!ownMaster?.cycle_info || ownMaster.cycle_info.x !== Number(firstSlot.cycle.split("-")[0])
    || ownRoutines.some((row) => row.supplier_id !== vendor.id)) {
    throw new Error("Portal harus menampilkan jadwal supplier sendiri dan lead time dari cycle.");
  }
  const board = await invoke("GET", "/api/logistics/weekly-slots", {
    user, query: { date: workDate, dockId: dock.id, shiftId: shift.id },
  });
  if (!board.reservations.some((row) => row.shiftDate === workDate && row.recurring
    && row.supplierName && row.activityType === "unloading" && Number(row.rit) === Number(firstSlot.rit))) {
    throw new Error("Papan mingguan belum menampilkan supplier, rit, dan aktivitas jadwal rutin.");
  }
  const longPicker = await invoke("GET", "/api/logistics/weekly-slots", {
    user, query: { date: workDate, dockId: dock.id, shiftId: shift.id, picker: "1", durationMinutes: 60 },
  });
  if (longPicker.candidateStarts.includes("08:45") || !longPicker.candidateStarts.includes("08:30")) {
    throw new Error("08:45 + 60 menit harus ditolak karena melintasi 09:30; akhir tepat pada 09:30 boleh.");
  }
  const materialized = await invoke("POST", "/api/logistics/schedule-masters/materialize", { user, body: { date: workDate } });
  const materializedRows = await invoke("GET", "/api/logistics/appointments", { user, query: { date: workDate } });
  const materializedMasterRow = materializedRows.find((row) => Number(row.master_schedule_id) === Number(scheduleMaster.id));
  if (!materializedMasterRow) throw new Error("Jadwal master tidak menjadi appointment hari kerja.");
  await invoke("PUT", "/api/logistics/schedule-masters/:id", {
    user,
    params: { id: scheduleMaster.id },
    body: { active: false, changeReason: "Smoke test nonaktif master" },
  });
  const cancelledRows = await invoke("GET", "/api/logistics/appointments", { user, query: { date: workDate } });
  if (cancelledRows.find((row) => Number(row.id) === Number(materializedMasterRow.id))?.status !== "CANCELLED") {
    throw new Error("Instance masa depan belum dibatalkan saat master dinonaktifkan.");
  }
  const truckRequest = await invoke("POST", "/api/logistics/truck-requests", {
    user,
    body: { supplierId: vendor.id, expiryDays: 7 },
  });
  const revealedTruckRequest = await invoke("GET", "/api/logistics/truck-requests/:id/link", {
    user,
    params: { id: truckRequest.id },
  });
  if (revealedTruckRequest.token !== truckRequest.token) throw new Error("Token link terenkripsi tidak dapat dipulihkan dengan benar.");
  const truckRequestEmail = await invoke("POST", "/api/logistics/truck-requests/:id/email", {
    user,
    params: { id: truckRequest.id },
    body: { to: "supplier-uat@example.test" },
  });
  if (!truckRequestEmail.sent || smokeEmails.length !== 1 || !smokeEmails[0].html.includes(truckRequest.token)) {
    throw new Error("Email permintaan armada tidak memuat link supplier yang valid.");
  }
  const publicTruckRequest = await invoke("GET", "/api/public/logistics/truck-request/:token", {
    params: { token: truckRequest.token },
  });
  const publicTruckSubmission = await invoke("POST", "/api/public/logistics/truck-request/:token", {
    params: { token: truckRequest.token },
    body: {
      submitterName: "API Smoke Supplier",
      plateNumber: `UAT ${Date.now()}`,
      truckType: "Wingbox Test",
      capacityKg: 8000,
      capacityCbm: 25,
      driverName: "Driver Test",
      driverPhone: "081234567890",
    },
  });
  const publicTruckHistory = await invoke("GET", "/api/public/logistics/truck-request/:token", {
    params: { token: truckRequest.token },
  });
  if (publicTruckHistory.vehicle_count !== 1 || publicTruckHistory.vehicles?.length !== 1) {
    throw new Error("Riwayat armada publik tidak menampilkan kendaraan yang sudah dikirim.");
  }
  await invoke("POST", "/api/public/logistics/truck-request/:token", {
    params: { token: truckRequest.token },
    body: {
      truckId: publicTruckSubmission.truck.id,
      submitterName: "API Smoke Supplier Revision",
      plateNumber: publicTruckSubmission.truck.plateNumber,
      truckType: "Wingbox Test Revision",
      capacityKg: 9000,
      capacityCbm: 27,
      driverName: "Driver Test Revision",
      driverPhone: "081234567891",
    },
  });
  const revisedTruckHistory = await invoke("GET", "/api/public/logistics/truck-request/:token", {
    params: { token: truckRequest.token },
  });
  if (revisedTruckHistory.vehicle_count !== 1 || revisedTruckHistory.vehicles?.[0]?.revision_count !== 2) {
    throw new Error("Revisi armada tidak tercatat sebagai versi baru pada riwayat.");
  }
  const cyclePreview = await invoke("POST", "/api/logistics/cycle/preview", {
    user,
    body: {
      supplierId: vendor.id,
      orderDate: jakartaDate,
      orderRit: firstSlot.rit,
      cycle: firstSlot.cycle,
    },
  });
  const appointment = await invoke("POST", "/api/logistics/appointments", {
    user,
    body: {
      supplierId: vendor.id,
      truckId: truck.id,
      dockId: dock.id,
      shiftId: shift.id,
      plannedDate: jakartaDate,
      plannedStartTime: "08:00",
      plannedEndTime: "09:00",
      activityType: "unloading",
      cycleCode: firstSlot.cycle,
      rit: firstSlot.rit,
      source: "cycle",
      status: "SCHEDULED",
    },
  });
  const urgent = await invoke("POST", "/api/logistics/appointments/:id/priority", {
    user,
    params: { id: appointment.id },
    body: { action: "urgent", reason: "Smoke test urgent" },
  });
  const released = await invoke("POST", "/api/logistics/appointments/:id/priority", {
    user,
    params: { id: appointment.id },
    body: { action: "release", reason: "Smoke test release" },
  });
  const slots = await invoke("GET", "/api/logistics/slots", {
    user,
    query: { date: jakartaDate, dockId: dock.id, shiftId: shift.id, durationMinutes: 60 },
  });
  const operation = await invoke("POST", "/api/logistics/operations/register", {
    user,
    body: { appointmentId: appointment.id, actualPlate: "B 9999 ACTUAL", method: "officer" },
  });
  if (operation.actual_plate_number !== "B 9999 ACTUAL") throw new Error("Nomor polisi aktual berbeda tidak tersimpan.");
  const operationRows = await invoke("GET", "/api/logistics/operations", { user, query: { date: jakartaDate } });
  const actualOperation = operationRows.find((row) => Number(row.id) === Number(operation.id));
  if (actualOperation?.plate_number !== "B 9999 ACTUAL" || actualOperation?.planned_plate_number !== truck.plate_number) {
    throw new Error("Operasi tidak membedakan armada aktual dan armada rencana.");
  }
  const called = await invoke("POST", "/api/logistics/operations/:id/transition", {
    user,
    params: { id: operation.id },
    body: { action: "call", dockId: dock.id },
  });
  const started = await invoke("POST", "/api/logistics/operations/:id/transition", {
    user,
    params: { id: operation.id },
    body: { action: "start", dockId: dock.id, pic: "API Smoke Test" },
  });
  const andon = await invoke("GET", "/api/logistics/andon", { user, query: { date: jakartaDate } });
  const kpi = await invoke("GET", "/api/logistics/kpi", { user, query: { dateFrom: jakartaDate, dateTo: jakartaDate } });
  const held = await invoke("POST", "/api/logistics/operations/register", {
    user,
    body: { actualPlate: "B 7777 UAT", walkIn: { supplierId: vendor.id, dockId: dock.id,
      activityType: "unloading", status: "HOLD", reason: "Datang di luar jadwal" } },
  });
  if (held.status !== "HOLD" || !held.hold_reason || !held.appointment_id) throw new Error("Registrasi luar jadwal Hold gagal.");
  const releasedWalkIn = await invoke("POST", "/api/logistics/appointments/:id/priority", {
    user, params: { id: held.appointment_id }, body: { action: "release", reason: "Siap antre" },
  });
  if (releasedWalkIn.status !== "WAITING" || releasedWalkIn.master_schedule_id) throw new Error("Release harus masuk antrean tanpa mengubah jadwal rutin.");
  const urgentWalkIn = await invoke("POST", "/api/logistics/operations/register", {
    user,
    body: { actualPlate: "B 8888 UAT", walkIn: { supplierId: vendor.id, dockId: dock.id,
      activityType: "unloading", status: "URGENT", reason: "Kebutuhan mendesak" } },
  });
  if (urgentWalkIn.status !== "URGENT") throw new Error("Registrasi luar jadwal Urgent gagal.");
  let busyDockBlocked = false;
  try {
    await invoke("POST", "/api/logistics/operations/:id/transition", {
      user, params: { id: urgentWalkIn.id }, body: { action: "start", dockId: dock.id },
    });
  } catch (error) {
    busyDockBlocked = /dock sedang digunakan/i.test(error.message);
  }
  if (!busyDockBlocked) throw new Error("Kendaraan urgent belum boleh masuk saat dock masih dipakai.");
  const ppic = { ...user, role: "ppic" };
  const unusedDock = await invoke("POST", "/api/logistics/docks", {
    user: ppic, body: { dockNumber: 9998, name: "TEST unused dock", activityType: "both" },
  });
  const unusedShift = await invoke("POST", "/api/logistics/shifts", {
    user: ppic, body: { name: `TEST unused shift ${Date.now()}`, startTime: "06:00", endTime: "07:00" },
  });
  for (const [resource, used, unused] of [["docks", dock, unusedDock], ["shifts", shift, unusedShift]]) {
    const path = `/api/logistics/${resource}/:id`;
    let forbidden = false;
    try {
      await invoke("DELETE", path, { user: ppic, params: { id: unused.id } });
    } catch (error) {
      forbidden = /hanya admin/i.test(error.message);
    }
    if (!forbidden) throw new Error("Hapus master kapasitas harus dibatasi untuk Admin.");
    let protectedHistory = false;
    try {
      await invoke("DELETE", path, { user, params: { id: used.id } });
    } catch (error) {
      protectedHistory = /sudah dipakai/.test(error.message);
    }
    if (!protectedHistory) throw new Error("Data kapasitas yang dipakai tidak boleh terhapus.");
    const deleted = await invoke("DELETE", path, { user, params: { id: unused.id } });
    if (!deleted.ok) throw new Error("Admin gagal menghapus data kapasitas yang kosong.");
  }

  console.log("Logistics API smoke test passed (transaction will be rolled back).");
  console.log(JSON.stringify({
    registeredRoutes: routes.size,
    publicTruckRequestSupplier: publicTruckRequest.supplier_name,
    truckRequestReveal: revealedTruckRequest.token === truckRequest.token,
    truckRequestEmailStatus: truckRequestEmail.email_smtp_status,
    publicTruckSubmissionPlate: publicTruckSubmission.truck.plateNumber,
    publicTruckUniqueVehicles: revisedTruckHistory.vehicle_count,
    publicTruckRevisionCount: revisedTruckHistory.vehicles[0].revision_count,
    configInterval: config.slot_interval_minutes,
    cycleArrival: cyclePreview.result.arrival,
    masterScheduleCreated: scheduleMaster.id,
    weeklyAlternateDayMaster: alternateDayMaster.id,
    weeklyConflictBlocked,
    breakSlotBlocked: breakBlocked,
    masterAppointmentsMaterialized: materialized.created,
    actualPlate: operation.actual_plate_number,
    availableSlots: slots.slots.length,
    queueNumber: operation.queue_number,
    callStatus: called.status,
    startStatus: started.status,
    urgentStatus: urgent.status,
    releasedStatus: released.status,
    andonQueue: andon.queue.length,
    kpiOperations: kpi.metrics.operationCount,
  }, null, 2));
} catch (error) {
  console.error(`Logistics API smoke test failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await baseClient.query("rollback").catch(() => {});
  baseClient.release();
  await realPool.end();
}

