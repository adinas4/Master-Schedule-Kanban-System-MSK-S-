import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import pg from "pg";

import { validateSupplierCycleSchedule } from "../lib/supplier-cycle.js";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(scriptDir, "../.env") });
dotenv.config({ path: path.resolve(scriptDir, "../../.env"), override: false });

const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined,
});

const strict = process.argv.includes("--strict");

try {
  const result = await pool.query(`
    select id, name, cycle, rit, delivery_time, delivery_schedule
    from master_vendors
    order by id
  `);

  const reports = result.rows.map((vendor) => {
    const schedule = Array.isArray(vendor.delivery_schedule) && vendor.delivery_schedule.length > 0
      ? vendor.delivery_schedule
      : [{ rit: vendor.rit, time: vendor.delivery_time, cycle: vendor.cycle }];
    const validation = validateSupplierCycleSchedule(schedule);
    return { vendor, validation };
  });

  const valid = reports.filter((entry) => entry.validation.valid);
  const empty = reports.filter((entry) => entry.validation.issues.some((item) => item.code === "EMPTY_SCHEDULE"));
  const invalid = reports.filter((entry) => !entry.validation.valid && !empty.includes(entry));

  console.log("Audit cycle supplier (read-only)");
  console.log(`Total vendor : ${reports.length}`);
  console.log(`Valid        : ${valid.length}`);
  console.log(`Belum diisi  : ${empty.length}`);
  console.log(`Perlu koreksi: ${invalid.length}`);

  if (invalid.length > 0) {
    console.log("\nVendor yang perlu koreksi:");
    invalid.forEach(({ vendor, validation }) => {
      console.log(`- ${vendor.id} - ${vendor.name}`);
      validation.issues.forEach((entry) => {
        const row = entry.rowNumber ? ` baris ${entry.rowNumber}` : "";
        console.log(`  [${entry.code}${row}] ${entry.message}`);
      });
    });
  }

  if (strict && invalid.length > 0) process.exitCode = 2;
} catch (error) {
  console.error(`Audit gagal: ${error.message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}

