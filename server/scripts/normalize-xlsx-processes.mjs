import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { normalizeXlsxProcesses } from "../lib/process-normalization.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../.env") });
dotenv.config({ path: path.resolve(__dirname, "../.env"), override: false });

const sslMode = String(process.env.PGSSLMODE || "").trim().toLowerCase();
const rejectUnauthorized = String(process.env.PGSSL_REJECT_UNAUTHORIZED || "").trim().toLowerCase();
const useSsl = ["no-verify", "allow-invalid"].includes(sslMode) || rejectUnauthorized === "false"
  ? { rejectUnauthorized: false }
  : ["require", "verify-ca", "verify-full"].includes(sslMode) || process.env.NODE_ENV === "production"
    ? { rejectUnauthorized: true }
    : false;
const databaseUrl = String(process.env.DATABASE_URL || "").trim();
const pool = new pg.Pool(databaseUrl
  ? { connectionString: databaseUrl, ...(useSsl ? { ssl: useSsl } : {}) }
  : {
      host: process.env.PGHOST || "localhost",
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER || "postgres",
      password: process.env.PGPASSWORD || "",
      database: process.env.PGDATABASE || "monitoring_supplier",
      ...(useSsl ? { ssl: useSsl } : {}),
    });

try {
  const apply = process.argv.includes("--apply");
  const result = await normalizeXlsxProcesses(pool, { apply });
  const printable = process.argv.includes("--verbose")
    ? result
    : { ...result, mapping: undefined, mappingCount: Object.keys(result.mapping || {}).length };
  console.log(JSON.stringify(printable, null, 2));
  if (!apply && result.imported > 0) console.log("Dry run saja. Tambahkan --apply untuk menjalankan migrasi.");
} finally {
  await pool.end();
}
