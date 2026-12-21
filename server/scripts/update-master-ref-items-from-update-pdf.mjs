import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import pg from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const COMMIT = process.argv.includes("--commit");
const EXPECTED_ITEM_COUNT = 68;
const SOURCE = "UPDATE.pdf";

// Data transcribed from UPDATE.pdf supplied on 2026-12-19.
// Only the seven columns present in that document are changed.
const items = [
  ["5U3", "COIL SPC270C-0D,W=140,T=1.2", "SPC27-12140-00"],
  ["5U4", "COIL SPC270C,W=150,T=1.2", "SPC27-12150-00"],
  ["5U5", "COIL SPC270C,W=192,T=1.2", "SPC27-12192-00"],
  ["5U6", "COIL SPC270C,W=243,T=1.2", "SPC27-12243-00"],
  ["5U9", "COIL SPH440-0D,W=109,T=1.6", "SPH44-16109-00"],
  ["6S6", "COIL SPC270C,W=130,T=1", "SPC27-10130-00"],
  ["6U0", "COIL SPH440-0D,W=170,T=1.6", "SPH44-16170-00"],
  ["6U1", "COIL SPH270C-0D,W=231,T=1.6", "SPH27-16231-00"],
  ["6U6", "COIL SPH440-0D,W=141,T=2", "SPH44-20141-00"],
  ["6U9", "COIL SPH440-0D,W=240,T=2.3", "SPH44-23240-00"],
  ["7S4", "COIL SPC980-DU,W=510,T=1.4", "SPC98-14510-00"],
  ["7U0", "COIL SPH440-0D,W=330,T=2.3", "SPH44-23330-00"],
  ["7U4", "COIL SPH440-0D,W=195,T=2.9", "SPH44-29195-00"],
  ["7U5", "COIL SPH440-0D,W=250,T=2.9", "SPH44-29250-00"],
  ["7U7", "COIL SPH440-OD,W=252,T=3.2", "SPH44-32252-00"],
  ["7U8", "COIL SPH440-0D,W=265,T=3.2", "SPH44-32265-00"],
  ["C01", "COIL SPC270-OD,W=406,T=1.0", "SPC27-10406-00"],
  ["C05", "COIL SPC440,W=118,T=1.4", "SPC44-14118-00"],
  ["C06", "COIL SPC440-OD,W=131,T=1.6", "SPC44-16131-00"],
  ["C09", "COIL SPH440-OD,W=148,T=1.8", "SPH44-18148-00"],
  ["C10", "COIL SPH440-OD,W=151,T=1.8", "SPH44-18151-00"],
  ["C14", "COIL SPH440-OD,W=205,T=2", "SPH44-20205-00"],
  ["C15", "COIL SPH440-OD,W=231,T=2", "SPH44-20231-00"],
  ["C16", "COIL SPH440-OD,W=295,T=2", "SPH44-20295-00"],
  ["C19", "COIL SPH440-OD,W=104,T=2.3", "SPH44-23104-00"],
  ["C20", "COIL SPH440-OD,W=130,T=2.3", "SPH44-23130-00"],
  ["C21", "COIL SPH440-OD,W=138,T=2.3", "SPH44-23138-00"],
  ["C22", "COIL SPH440-OD,W=170,T=2.3", "SPH44-23170-00"],
  ["C23", "COIL SPH440-OD T=2.3,W=230,P=70", "SPH440-OD"],
  ["C28", "COIL SPH440-OD,W=171,T=2.9", "SPH44-29171-00"],
  ["C29", "COIL SPH440-OD,W=178,T=2.6", "SPH44-26178-00"],
  ["C30", "COIL SPH440-OD,W=188,T=2.6", "SPH44-26188-00"],
  ["C32", "COIL SPH440-OD,W=200,T=2.6", "SPH44-26200-00"],
  ["C33", "COIL SPH440-OD,W=248,T=2.6", "SPH44-26248-00"],
  ["C35", "COIL SPH440-OD,W=286,T=2.6", "SPH44-26286-00"],
  ["C36", "COIL SPH440-OD,W=305,T=2.6", "SPH44-26305-00"],
  ["C37", "COIL SPH440-OD,W=320,T=2.6", "SPH44-26320-00"],
  ["C38", "COIL SPH440-OD,W=295,T=2.9", "SPH44-29295-00"],
  ["C48", "COIL SPH440-OD,W=218,T=2", "SPH44-20218-00"],
  ["C49", "COIL SPH440-OD,W=200,T=2.3", "SPH44-23200-00"],
  ["C51", "COIL SPH590-OD,W=253,T=2.6", "SPH59-26253-00"],
  ["C53", "COIL SPH440-OD,W=182,T=2", "SPH44-20182-00"],
  ["C54", "COIL SPH440-OD,W=129,T=2.6", "SPH44-26129-00"],
  ["C55", "COIL SPH440-OD,W=154,T=2.6", "SPH44-26154-00"],
  ["C57", "COIL SPH440-OD,W=150,T=3.2", "SPH44-32150-00"],
  ["C65", "COIL SPH590-OD,W=260,T=3.2", "SPH59-32260-00"],
  ["HH6", "COIL SPC440,W=120,T=0.8", "SPC44-08120-00"],
  ["HH7", "COIL SPC440,W=452,T=1", "SPC44-01452-00"],
  ["HH8", "COIL SPC440,W=244,T=1.2", "SPC44-12244-00"],
  ["HI0", "COIL SPH440-OD,W=250,T=1.6", "SPH44-16250-00"],
  ["HI2", "COIL SPH440-OD,W=157,T=2", "SPH44-02157-00"],
  ["HI3", "COIL SPH440-OD,W=235,T=2.3", "SPH44-23235-00"],
  ["HI4", "COIL SPH440-OD,W=241,T=2.3", "SPH44-23241-00"],
  ["HI6", "COIL SPH440-OD,W=134,T=3.2", "SPH44-32134-00"],
  ["HI7", "COIL SPH440-OD,W=143,T=3.2", "SPH44-32143-00"],
  ["HI8", "COIL SPH440-OD,W=154,T=3.2", "SPH44-32154-00"],
  ["HI9", "COIL SPH440-OD,W=158,T=3.2", "SPH44-32158-00"],
  ["HJ1", "COIL SPH590-OD,W=217,T=2", "SPH59-02217-00"],
  ["HJ2", "COIL SPH590-OD,W=288,T=2.3", "SPH59-23288-00"],
  ["HJ3", "COIL SPH590-OD,W=285,T=2.6", "SPH59-26285-00"],
  ["MD6", "COIL SPC590, W=77, T=1.4", "TTMI"],
  ["MD7", "COIL SPH440-OD, W=128, T=2.3", "SCI"],
  ["MD8", "COIL SPH440-OD, W=160, T=1.6", "SCI"],
  ["MD9", "COIL SPC440, W=180, T=1.4", "TTMI"],
  ["N12", "COIL SPH270C-OD,W=370,T=2.6", "SPH27-26370-00"],
  ["N33", "COIL SPH440-OD,W=110,T=2.6", "SPH44-26110-00"],
  ["N47", "COIL SPH270C-0D,W=140 T=3.20", "SPH440-0D"],
  ["SC027", "COIL SPH270C-0D,W=171 T=1.60", "SPH440-0D"],
].map(([code, name, partNo]) => ({
  code,
  name,
  partNo,
  type: "SSP",
  unit: "KG",
  packQty: 500,
  typePack: "CLI",
}));

const getPostgresConfig = () => {
  const databaseUrl = String(process.env.DATABASE_URL || "").trim();
  if (databaseUrl) {
    const sslMode = String(process.env.PGSSLMODE || "").trim().toLowerCase();
    const ssl = ["require", "verify-ca", "verify-full"].includes(sslMode)
      ? { rejectUnauthorized: String(process.env.PGSSL_REJECT_UNAUTHORIZED || "").toLowerCase() !== "false" }
      : false;
    return { connectionString: databaseUrl, ...(ssl ? { ssl } : {}) };
  }
  return {
    host: process.env.PGHOST || "localhost",
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || "postgres",
    password: process.env.PGPASSWORD || "",
    database: process.env.PGDATABASE || "monitoring_supplier",
  };
};

const assertSourceData = () => {
  if (items.length !== EXPECTED_ITEM_COUNT) {
    throw new Error(`Jumlah item ${items.length}; seharusnya ${EXPECTED_ITEM_COUNT}.`);
  }
  const codes = items.map((item) => item.code);
  const duplicateCodes = codes.filter((code, index) => codes.indexOf(code) !== index);
  if (duplicateCodes.length > 0) {
    throw new Error(`Kode item duplikat: ${[...new Set(duplicateCodes)].join(", ")}`);
  }
  for (const item of items) {
    for (const field of ["code", "name", "partNo", "type", "unit", "typePack"]) {
      if (!String(item[field] || "").trim()) throw new Error(`${item.code || "(tanpa kode)"}: ${field} kosong.`);
    }
    if (!Number.isFinite(item.packQty) || item.packQty <= 0) {
      throw new Error(`${item.code}: SNP tidak valid.`);
    }
  }
};

const main = async () => {
  assertSourceData();
  const pool = new pg.Pool(getPostgresConfig());
  const client = await pool.connect();
  try {
    await client.query("begin");

    const category = await client.query(
      "select code, name from master_categories where upper(code) = 'SSP' or upper(name) = 'SSP' limit 1",
    );
    if (!category.rows[0]) throw new Error("Master kategori SSP tidak ditemukan.");

    const packing = await client.query(
      "select code, name from master_packings where upper(code) = 'CLI' or upper(name) = 'CLI' limit 1",
    );
    if (!packing.rows[0]) throw new Error("Master packing CLI tidak ditemukan.");

    const resolvedType = category.rows[0].code;
    const resolvedPackingCode = packing.rows[0].code;
    const resolvedPackingName = packing.rows[0].name || resolvedPackingCode;
    const counters = { inserted: 0, updated: 0, unchanged: 0 };

    for (const item of items) {
      const existing = await client.query(
        "select name, part_no, type, unit, pack_qty, type_pack, packing_name from items where code = $1",
        [item.code],
      );
      const before = existing.rows[0] || null;
      const unchanged = before
        && before.name === item.name
        && before.part_no === item.partNo
        && before.type === resolvedType
        && before.unit === item.unit
        && Number(before.pack_qty) === item.packQty
        && before.type_pack === resolvedPackingCode
        && before.packing_name === resolvedPackingName;

      await client.query(
        `
          insert into items (code, name, part_no, type, unit, pack_qty, type_pack, packing_name)
          values ($1, $2, $3, $4, $5, $6, $7, $8)
          on conflict (code) do update set
            name = excluded.name,
            part_no = excluded.part_no,
            type = excluded.type,
            unit = excluded.unit,
            pack_qty = excluded.pack_qty,
            type_pack = excluded.type_pack,
            packing_name = excluded.packing_name
        `,
        [item.code, item.name, item.partNo, resolvedType, item.unit, item.packQty, resolvedPackingCode, resolvedPackingName],
      );

      if (!before) counters.inserted += 1;
      else if (unchanged) counters.unchanged += 1;
      else counters.updated += 1;
    }

    const verified = await client.query(
      `
        select count(*)::int as count
        from items
        where code = any($1::text[])
          and type = $2
          and unit = 'KG'
          and pack_qty = 500
          and type_pack = $3
      `,
      [items.map((item) => item.code), resolvedType, resolvedPackingCode],
    );
    if (verified.rows[0].count !== EXPECTED_ITEM_COUNT) {
      throw new Error(`Verifikasi hanya menemukan ${verified.rows[0].count}/${EXPECTED_ITEM_COUNT} item yang sesuai.`);
    }

    if (COMMIT) await client.query("commit");
    else await client.query("rollback");

    console.log(JSON.stringify({
      mode: COMMIT ? "commit" : "dry-run",
      source: SOURCE,
      total: items.length,
      ...counters,
      verified: verified.rows[0].count,
      preservedUnspecifiedColumns: true,
    }, null, 2));
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
};

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
