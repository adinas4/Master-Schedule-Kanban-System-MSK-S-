import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import pg from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, "../.env") });

const COMMIT = process.argv.includes("--commit");
const renames = [
  { from: "AJ7", to: "ST-AJ7" },
  { from: "AJ8", to: "ST-AJ8" },
];

const quoteIdentifier = (value) => `"${String(value).replaceAll('"', '""')}"`;
const qualifiedName = (schema, table) => `${quoteIdentifier(schema)}.${quoteIdentifier(table)}`;

const getPostgresConfig = () => {
  const databaseUrl = String(process.env.DATABASE_URL || "").trim();
  if (databaseUrl) return { connectionString: databaseUrl };
  return {
    host: process.env.PGHOST || "localhost",
    port: Number(process.env.PGPORT || 5432),
    user: process.env.PGUSER || "postgres",
    password: process.env.PGPASSWORD || "",
    database: process.env.PGDATABASE || "monitoring_supplier",
  };
};

const getCloneableItemColumns = async (client) => {
  const result = await client.query(`
    select a.attname as column_name
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'items'
      and a.attnum > 0
      and not a.attisdropped
      and a.attgenerated = ''
      and a.attidentity = ''
    order by a.attnum
  `);
  return result.rows.map((row) => row.column_name);
};

const getItemForeignKeys = async (client) => {
  const result = await client.query(`
    select
      source_ns.nspname as table_schema,
      source_table.relname as table_name,
      source_col.attname as column_name,
      constraint_row.conname as constraint_name
    from pg_constraint constraint_row
    join pg_class source_table on source_table.oid = constraint_row.conrelid
    join pg_namespace source_ns on source_ns.oid = source_table.relnamespace
    join pg_class target_table on target_table.oid = constraint_row.confrelid
    join pg_namespace target_ns on target_ns.oid = target_table.relnamespace
    join lateral unnest(constraint_row.conkey) with ordinality source_key(attnum, position) on true
    join lateral unnest(constraint_row.confkey) with ordinality target_key(attnum, position)
      on target_key.position = source_key.position
    join pg_attribute source_col
      on source_col.attrelid = source_table.oid and source_col.attnum = source_key.attnum
    join pg_attribute target_col
      on target_col.attrelid = target_table.oid and target_col.attnum = target_key.attnum
    where constraint_row.contype = 'f'
      and target_ns.nspname = 'public'
      and target_table.relname = 'items'
      and target_col.attname = 'code'
    order by source_ns.nspname, source_table.relname, source_col.attname
  `);
  return result.rows;
};

const getUnconstrainedLiveItemColumns = async (client, foreignKeys) => {
  const foreignKeySet = new Set(
    foreignKeys.map((row) => `${row.table_schema}.${row.table_name}.${row.column_name}`),
  );
  const result = await client.query(`
    select table_schema, table_name, column_name
    from information_schema.columns
    where table_schema = 'public'
      and data_type in ('text', 'character varying', 'character')
      and (
        column_name in ('item', 'item_code', 'resolved_item_code', 'schedule_item', 'product_code', 'material_code')
        or column_name like '%\\_item\\_code' escape '\\'
        or column_name in ('parent_code', 'child_code')
      )
      and table_name <> 'items'
    order by table_schema, table_name, ordinal_position
  `);
  return result.rows.filter((row) => (
    !foreignKeySet.has(`${row.table_schema}.${row.table_name}.${row.column_name}`)
    // Audit data is an immutable historical snapshot and intentionally keeps the old code.
    && !/(^|_)audit(_|$)|history|event|log/i.test(row.table_name)
  ));
};

const updateMatchingRows = async (client, columns, from, to) => {
  const changes = [];
  for (const column of columns) {
    const table = qualifiedName(column.table_schema, column.table_name);
    const field = quoteIdentifier(column.column_name);
    const result = await client.query(
      `update ${table} set ${field} = $1 where ${field} = $2`,
      [to, from],
    );
    if (result.rowCount > 0) {
      changes.push({
        table: `${column.table_schema}.${column.table_name}`,
        column: column.column_name,
        rows: result.rowCount,
      });
    }
  }
  return changes;
};

const temporarilyDropLegacyScheduleConstraint = async (client) => {
  const affected = await client.query(
    `select count(*)::int as count
     from public.schedules
     where item_code = any($1::text[]) or item = any($1::text[])`,
    [renames.map((rename) => rename.from)],
  );
  if (affected.rows[0].count === 0) return null;
  const constraint = await client.query(`
    select conname, pg_get_constraintdef(oid) as definition
    from pg_constraint
    where conrelid = 'public.schedules'::regclass
      and conname = 'schedules_po_header_fkey'
  `);
  if (!constraint.rows[0]) return null;
  await client.query(
    `alter table public.schedules drop constraint ${quoteIdentifier(constraint.rows[0].conname)}`,
  );
  return constraint.rows[0];
};

const restoreLegacyScheduleConstraint = async (client, constraint) => {
  if (!constraint) return { restored: false, validated: null };
  await client.query(
    `alter table public.schedules add constraint ${quoteIdentifier(constraint.conname)} ${constraint.definition} not valid`,
  );
  await client.query("savepoint validate_legacy_schedule_fk");
  try {
    await client.query(
      `alter table public.schedules validate constraint ${quoteIdentifier(constraint.conname)}`,
    );
    await client.query("release savepoint validate_legacy_schedule_fk");
    return { restored: true, validated: true };
  } catch {
    await client.query("rollback to savepoint validate_legacy_schedule_fk");
    await client.query("release savepoint validate_legacy_schedule_fk");
    return { restored: true, validated: false };
  }
};

const main = async () => {
  const pool = new pg.Pool(getPostgresConfig());
  const client = await pool.connect();
  try {
    await client.query("begin");

    const allCodes = renames.flatMap((rename) => [rename.from, rename.to]);
    const existing = await client.query(
      "select code, name, part_no from items where code = any($1::text[]) order by code",
      [allCodes],
    );
    const byCode = new Map(existing.rows.map((row) => [row.code, row]));
    for (const rename of renames) {
      if (!byCode.has(rename.from)) throw new Error(`Kode sumber ${rename.from} tidak ditemukan.`);
      if (byCode.has(rename.to)) throw new Error(`Kode tujuan ${rename.to} sudah digunakan.`);
    }

    const itemColumns = await getCloneableItemColumns(client);
    if (!itemColumns.includes("code")) throw new Error("Kolom items.code tidak ditemukan.");
    const columnSql = itemColumns.map(quoteIdentifier).join(", ");
    const selectSql = itemColumns
      .map((column) => (column === "code" ? "$1" : quoteIdentifier(column)))
      .join(", ");
    const foreignKeys = await getItemForeignKeys(client);
    const liveColumns = await getUnconstrainedLiveItemColumns(client, foreignKeys);
    // A pre-existing orphan PO reference prevents PostgreSQL from touching the
    // affected legacy schedule rows. Preserve the constraint definition, move
    // the item references, then restore and revalidate it when possible.
    const legacyScheduleConstraint = await temporarilyDropLegacyScheduleConstraint(client);
    const results = [];

    for (const rename of renames) {
      await client.query(
        `insert into public.items (${columnSql}) select ${selectSql} from public.items where code = $2`,
        [rename.to, rename.from],
      );

      const foreignKeyChanges = await updateMatchingRows(client, foreignKeys, rename.from, rename.to);
      const liveColumnChanges = await updateMatchingRows(client, liveColumns, rename.from, rename.to);

      const deleted = await client.query("delete from public.items where code = $1", [rename.from]);
      if (deleted.rowCount !== 1) throw new Error(`Gagal menghapus kode lama ${rename.from}.`);

      results.push({
        from: rename.from,
        to: rename.to,
        name: byCode.get(rename.from).name,
        partNo: byCode.get(rename.from).part_no,
        foreignKeyChanges,
        liveColumnChanges,
      });
    }

    const verified = await client.query(
      "select code, name, part_no, type, unit, pack_qty from items where code = any($1::text[]) order by code",
      [renames.map((rename) => rename.to)],
    );
    const oldCodes = await client.query(
      "select code from items where code = any($1::text[])",
      [renames.map((rename) => rename.from)],
    );
    if (verified.rowCount !== renames.length || oldCodes.rowCount !== 0) {
      throw new Error("Verifikasi hasil rename gagal.");
    }

    for (const rename of renames) {
      for (const column of [...foreignKeys, ...liveColumns]) {
        const table = qualifiedName(column.table_schema, column.table_name);
        const field = quoteIdentifier(column.column_name);
        const stale = await client.query(
          `select count(*)::int as count from ${table} where ${field} = $1`,
          [rename.from],
        );
        if (stale.rows[0].count !== 0) {
          throw new Error(`Referensi lama ${rename.from} masih ada di ${column.table_schema}.${column.table_name}.${column.column_name}.`);
        }
      }
    }

    const legacyScheduleConstraintResult = await restoreLegacyScheduleConstraint(client, legacyScheduleConstraint);

    if (COMMIT) await client.query("commit");
    else await client.query("rollback");

    console.log(JSON.stringify({
      mode: COMMIT ? "commit" : "dry-run",
      renames: results,
      verified: verified.rows,
      standaloneAuditLogsPreserved: true,
      legacyScheduleConstraint: legacyScheduleConstraintResult,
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
