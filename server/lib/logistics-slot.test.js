import test from "node:test";
import assert from "node:assert/strict";

import {
  buildAppointmentWindow,
  buildAvailableStarts,
  validateWindowAgainstShift,
  windowsOverlap,
} from "./logistics-slot.js";

const shift = { start_time: "07:00", end_time: "16:00", crosses_midnight: false };
const breaks = [
  { label: "Break 1", start_time: "09:30", end_time: "09:45" },
  { label: "Istirahat", start_time: "11:45", end_time: "12:40" },
];

test("appointment must stay inside shift and outside breaks", () => {
  assert.equal(validateWindowAgainstShift({
    startTime: "08:00", endTime: "09:00", shift, breaks,
  }).valid, true);
  const duringBreak = validateWindowAgainstShift({
    startTime: "09:00", endTime: "10:00", shift, breaks,
  });
  assert.equal(duringBreak.valid, false);
  assert.match(duringBreak.issues[0], /Break 1/);
});

test("overlap includes configured buffer on both appointment edges", () => {
  const first = buildAppointmentWindow({ date: "2026-11-19", startTime: "08:00", endTime: "09:00" });
  const next = buildAppointmentWindow({ date: "2026-11-19", startTime: "09:10", endTime: "10:00" });
  assert.equal(windowsOverlap(first, next, 0), false);
  assert.equal(windowsOverlap(first, next, 15), true);
});

test("parallel dock capacity uses simultaneous occupancy, not the number of intersecting appointments", () => {
  const date = "2026-11-19";
  const makeWindow = (startTime, endTime) => buildAppointmentWindow({ date, startTime, endTime });
  const occupied = [makeWindow("08:00", "08:30"), makeWindow("08:30", "09:00")];
  const options = { date, shift, breaks: [], occupied, durationMinutes: 60, intervalMinutes: 15, capacity: 2 };
  assert.ok(buildAvailableStarts(options).some((slot) => slot.startTime === "08:00"));
  assert.ok(!buildAvailableStarts({ ...options, bufferMinutes: 5 }).some((slot) => slot.startTime === "08:00"));
});

test("cross-midnight shift accepts appointment after midnight", () => {
  const result = validateWindowAgainstShift({
    startTime: "01:00",
    endTime: "02:00",
    shift: { start_time: "22:00", end_time: "06:00", crosses_midnight: true },
    breaks: [],
  });
  assert.equal(result.valid, true);
});

test("available starts omit break and occupied intervals", () => {
  const occupied = [buildAppointmentWindow({
    date: "2026-11-19", startTime: "08:00", endTime: "09:00",
  })];
  const starts = buildAvailableStarts({
    date: "2026-11-19",
    shift,
    breaks,
    occupied,
    durationMinutes: 60,
    intervalMinutes: 15,
    bufferMinutes: 15,
  });
  assert.equal(starts.some((slot) => slot.startTime === "08:00"), false);
  assert.equal(starts.some((slot) => slot.startTime === "09:00"), false);
  assert.equal(starts.some((slot) => slot.startTime === "10:00"), true);
});

test("dock capacity allows parallel slots until capacity is full", () => {
  const occupied = [buildAppointmentWindow({
    date: "2026-11-19", startTime: "08:00", endTime: "09:00",
  })];
  const starts = buildAvailableStarts({
    date: "2026-11-19",
    shift,
    breaks: [],
    occupied,
    durationMinutes: 60,
    intervalMinutes: 15,
    capacity: 2,
  });
  assert.equal(starts.some((slot) => slot.startTime === "08:00"), true);
});

test("night shift restarts at break end and checks occupancy on the actual next date", () => {
  const starts = buildAvailableStarts({
    date: "2026-11-19",
    shift: { start_time: "20:30", end_time: "04:30", crosses_midnight: true },
    breaks: [
      { start_time: "22:30", end_time: "22:40" },
      { start_time: "23:45", end_time: "00:40", crosses_midnight: true },
    ],
    occupied: [buildAppointmentWindow({ date: "2026-11-20", startTime: "00:40", endTime: "01:00" })],
    durationMinutes: 15,
    intervalMinutes: 15,
  });
  assert.ok(starts.some((slot) => slot.startTime === "22:40" && slot.dayOffset === 0));
  assert.ok(!starts.some((slot) => slot.startTime === "00:40"));
  assert.deepEqual(starts.find((slot) => slot.startTime === "01:10"), {
    startTime: "01:10", endTime: "01:25", dayOffset: 1, endsNextDay: false,
  });
});

