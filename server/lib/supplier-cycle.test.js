import test from "node:test";
import assert from "node:assert/strict";

import {
  calculateCycleArrival,
  parseCycleCode,
  validateSupplierCycleSchedule,
} from "./supplier-cycle.js";

test("parseCycleCode normalizes the confirmed X-Y-Z format", () => {
  assert.deepEqual(parseCycleCode(" 1 x 2 x 1 "), { code: "1-2-1", x: 1, y: 2, z: 1 });
  assert.equal(parseCycleCode("1-0-1"), null);
  assert.equal(parseCycleCode("Cycle 1-2-1"), null);
});

test("cycle 1-1-1: order 10:00 arrives next working day at 10:00", () => {
  const schedule = [{ rit: 1, time: "10:00", cycle: "1-1-1" }];
  assert.deepEqual(
    calculateCycleArrival({ schedule, orderDate: "2026-11-19", orderTime: "10:00", cycle: "1-1-1" }),
    {
      order: { date: "2026-11-19", rit: 1, time: "10:00" },
      arrival: { date: "2026-11-20", rit: 1, time: "10:00" },
      cycle: { code: "1-1-1", x: 1, y: 1, z: 1 },
      slotsAdvanced: 1,
    },
  );
});

test("cycle 1-2-1: order 10:00 arrives today at 14:00", () => {
  const schedule = [
    { rit: 1, time: "10:00", cycle: "1-2-1" },
    { rit: 2, time: "14:00", cycle: "1-2-1" },
  ];
  const result = calculateCycleArrival({
    schedule,
    orderDate: "2026-11-19",
    orderTime: "10:00",
    cycle: "1-2-1",
  });
  assert.deepEqual(result.arrival, { date: "2026-11-19", rit: 2, time: "14:00" });
});

test("cycle 1-2-1: order 14:00 wraps to tomorrow at 10:00", () => {
  const schedule = [
    { rit: 1, time: "10:00", cycle: "1-2-1" },
    { rit: 2, time: "14:00", cycle: "1-2-1" },
  ];
  const result = calculateCycleArrival({
    schedule,
    orderDate: "2026-11-19",
    orderTime: "14:00",
    cycle: "1-2-1",
  });
  assert.deepEqual(result.arrival, { date: "2026-11-20", rit: 1, time: "10:00" });
});

test("cycle 1-2-2: order 10:00 arrives tomorrow at 10:00", () => {
  const schedule = [
    { rit: 1, time: "10:00", cycle: "1-2-2" },
    { rit: 2, time: "14:00", cycle: "1-2-2" },
  ];
  const result = calculateCycleArrival({
    schedule,
    orderDate: "2026-11-19",
    orderTime: "10:00",
    cycle: "1-2-2",
  });
  assert.deepEqual(result.arrival, { date: "2026-11-20", rit: 1, time: "10:00" });
});

test("cycle skips weekends and explicit holidays", () => {
  const schedule = [{ rit: 1, time: "10:00", cycle: "1-1-1" }];
  const result = calculateCycleArrival({
    schedule,
    orderDate: "2026-11-20",
    orderRit: 1,
    cycle: "1-1-1",
    holidays: ["2026-11-23"],
  });
  assert.deepEqual(result.arrival, { date: "2026-11-24", rit: 1, time: "10:00" });
});

test("validator rejects an incomplete two-delivery configuration", () => {
  const result = validateSupplierCycleSchedule([
    { rit: 2, time: "14:00", cycle: "1-2-2" },
  ]);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((entry) => entry.code === "DELIVERY_COUNT_MISMATCH"));
});

test("rit is an operational label and does not have to be between 1 and Y", () => {
  const result = validateSupplierCycleSchedule([
    { rit: 2, time: "13:30", cycle: "2-1-1" },
  ]);
  assert.equal(result.valid, true);
  assert.deepEqual(result.family, { x: 2, y: 1 });
});

test("cycle 2-1-1 and 5-1-1 advance dynamic X working days", () => {
  const twoDay = [{ rit: 2, time: "13:30", cycle: "2-1-1" }];
  const fiveDay = [{ rit: 7, time: "09:00", cycle: "5-1-1" }];
  assert.equal(calculateCycleArrival({
    schedule: twoDay,
    orderDate: "2026-11-19",
    orderRit: 2,
    cycle: "2-1-1",
  }).arrival.date, "2026-11-23");
  assert.equal(calculateCycleArrival({
    schedule: fiveDay,
    orderDate: "2026-11-19",
    orderRit: 7,
    cycle: "5-1-1",
  }).arrival.date, "2026-11-26");
});

test("validator accepts per-rit Z values while X and Y stay consistent", () => {
  const result = validateSupplierCycleSchedule([
    { rit: 1, time: "08:00", cycle: "1-4-1" },
    { rit: 2, time: "10:00", cycle: "1-4-2" },
    { rit: 3, time: "13:00", cycle: "1-4-3" },
    { rit: 4, time: "15:00", cycle: "1-4-4" },
  ]);
  assert.equal(result.valid, true);
  assert.deepEqual(result.family, { x: 1, y: 4 });
});

