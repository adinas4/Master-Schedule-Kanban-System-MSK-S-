import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import pg from "pg";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(scriptDir, "../.env") });
dotenv.config({ path: path.resolve(scriptDir, "../../.env"), override: false });

const apply = process.argv.includes("--apply");
const migrationPath = path.resolve(scriptDir, "../migrations/20261119_logistics_core.sql");
const sql = await fs.readFile(migrationPath, "utf8");
const customerLoadingSql = await fs.readFile(path.resolve(scriptDir, "../migrations/20261127_logistics_customer_loading.sql"), "utf8");
const mrpTimetableSql = await fs.readFile(path.resolve(scriptDir, "../migrations/20261128_logistics_mrp_timetable.sql"), "utf8");
const vehicleRulesSql = await fs.readFile(path.resolve(scriptDir, "../migrations/20261203_logistics_vehicle_rules.sql"), "utf8");
const { Pool } = pg;
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.PGSSL === "true" ? { rejectUnauthorized: false } : undefined,
});

const expectedTables = [
  "logistics_config",
  "logistics_docks",
  "logistics_shifts",
  "logistics_shift_breaks",
  "logistics_trucks",
  "logistics_schedule_masters",
  "logistics_truck_requests",
  "logistics_truck_request_submissions",
  "logistics_appointments",
  "logistics_appointment_schedules",
  "logistics_operations",
  "logistics_route_timetables",
];

const client = await pool.connect();
try {
  await client.query("begin");
  await client.query(sql);
  await client.query(customerLoadingSql);
  await client.query(mrpTimetableSql);
  await client.query(vehicleRulesSql);

  const verification = await client.query(
    `select table_name
     from information_schema.tables
     where table_schema = 'public' and table_name = any($1::text[])
     order by table_name`,
    [expectedTables],
  );
  const found = new Set(verification.rows.map((row) => row.table_name));
  const missing = expectedTables.filter((table) => !found.has(table));
  if (missing.length > 0) throw new Error(`Tabel tidak terbentuk: ${missing.join(", ")}`);

  if (apply) {
    await client.query("commit");
    console.log(`Migration applied: ${path.basename(migrationPath)}`);
  } else {
    await client.query("rollback");
    console.log(`Migration dry-run valid (rolled back): ${path.basename(migrationPath)}`);
  }
  console.log(`Verified tables: ${expectedTables.length}`);
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}

