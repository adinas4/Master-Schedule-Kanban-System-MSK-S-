import dotenv from 'dotenv';
import pg from 'pg';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const apply = process.argv.includes('--apply');
const legacyCode = 'LOC-XLSX-LN-SPRING-S';
const standardCode = 'LOC-LN-014';
const pool = new pg.Pool(process.env.DATABASE_URL ? {
  connectionString: process.env.DATABASE_URL,
} : {
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'monitoring_supplier',
});

const scalarReferences = [
  ['items', 'location_id'], ['items', 'location_name'], ['items', 'line_production'],
  ['master_bom', 'location_name'], ['master_bom', 'line_production'],
  ['master_processes', 'work_center'], ['kanban_settings', 'drop_zone'],
  ['packing_assets', 'location_id'],
];
const jsonReferences = [
  ['items', 'process_routing'], ['master_bom', 'process_routing'],
];

try {
  const client = await pool.connect();
  try {
    await client.query(apply ? 'begin' : 'begin read only');
    const locations = await client.query(`
      select * from master_locations where id = any($1) order by id ${apply ? 'for update' : ''}
    `, [[legacyCode, standardCode]]);
    const legacy = locations.rows.find((row) => row.id === legacyCode);
    const standard = locations.rows.find((row) => row.id === standardCode);
    if (!legacy) {
      if (!standard) throw new Error('Lokasi standar tidak ditemukan.');
      console.log('Kode lama sudah tidak ada di Master Location.');
    } else {
      const processName = (row) => String(row.fifo_lane ?? '').replace(/^[A-Z0-9]+ - /, '').replace(/[^a-z0-9]/gi, '').toLowerCase();
      if (!standard || legacy.area_id !== standard.area_id || legacy.warehouse_id !== standard.warehouse_id
        || processName(legacy) !== 'springs' || processName(standard) !== 'springs') {
        throw new Error('Kode SPRING-S tidak cocok dengan area, warehouse, dan proses lokasi standar.');
      }

      const totals = {};
      for (const [table, column] of scalarReferences) {
        const target = `"${table}"`;
        const field = `"${column}"`;
        const result = apply
          ? await client.query(`update ${target} set ${field} = $2 where ${field} = $1`, [legacyCode, standardCode])
          : await client.query(`select count(*)::int as total from ${target} where ${field} = $1`, [legacyCode]);
        totals[`${table}.${column}`] = apply ? result.rowCount : result.rows[0].total;
      }
      for (const [table, column] of jsonReferences) {
        const target = `"${table}"`;
        const field = `"${column}"`;
        const condition = `strpos(${field}::text, to_jsonb($1::text)::text) > 0`;
        const result = apply
          ? await client.query(`update ${target} set ${field} = replace(${field}::text, to_jsonb($1::text)::text, to_jsonb($2::text)::text)::jsonb where ${condition}`, [legacyCode, standardCode])
          : await client.query(`select count(*)::int as total from ${target} where ${condition}`, [legacyCode]);
        totals[`${table}.${column}`] = apply ? result.rowCount : result.rows[0].total;
      }
      if (apply) {
        await client.query(`
          create table if not exists master_location_merge_history (
            legacy_code text primary key,
            standard_code text not null,
            previous_location jsonb not null,
            reference_counts jsonb not null,
            merged_at timestamptz not null default now()
          )
        `);
        await client.query(`
          insert into master_location_merge_history (legacy_code, standard_code, previous_location, reference_counts)
          values ($1, $2, $3, $4)
        `, [legacyCode, standardCode, legacy, totals]);
        await client.query('delete from master_locations where id = $1', [legacyCode]);
      }
      await client.query(apply ? 'commit' : 'rollback');
      console.log(JSON.stringify({ applied: apply, legacyCode, standardCode, references: totals }));
    }
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
} finally {
  await pool.end();
}
