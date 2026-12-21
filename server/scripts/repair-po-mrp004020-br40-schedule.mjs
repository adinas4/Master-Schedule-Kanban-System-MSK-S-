import dotenv from 'dotenv';
import pg from 'pg';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: false });

const isApply = process.argv.includes('--apply');
const scheduleId = 3014;
const poNumber = 'PO-MRP004020';
const itemCode = 'BR40';

const databaseUrl = String(process.env.DATABASE_URL || '').trim();
const sslMode = String(process.env.PGSSLMODE || '').trim().toLowerCase();
const rejectUnauthorized = String(process.env.PGSSL_REJECT_UNAUTHORIZED || '').trim().toLowerCase() !== 'false';
const ssl = ['require', 'verify-ca', 'verify-full'].includes(sslMode)
  ? { rejectUnauthorized }
  : false;
const pool = new pg.Pool(databaseUrl ? {
  connectionString: databaseUrl,
  ...(ssl ? { ssl } : {}),
} : {
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT || 5432),
  user: process.env.PGUSER || 'postgres',
  password: process.env.PGPASSWORD || '',
  database: process.env.PGDATABASE || 'monitoring_supplier',
});

const client = await pool.connect();
try {
  await client.query('begin');
  const existing = await client.query('select id from schedules where id = $1 for update', [scheduleId]);
  const deletedAudit = await client.query(
    `select old_data
     from audit_logs
     where table_name = 'schedules'
       and action = 'DELETE'
       and record_id = $1
       and old_data ->> 'po_number' = $2
       and lower(old_data ->> 'item_code') = lower($3)
     order by created_at desc
     limit 1`,
    [String(scheduleId), poNumber, itemCode],
  );
  const allocations = await client.query(
    `select ra.id, ra.rn_id, ra.rn_item_id, ra.allocated_qty,
            rnh.document_date, rnh.do_number
     from receipt_allocations ra
     join receive_note_headers rnh on rnh.id = ra.rn_id
     where lower(trim(ra.po_number)) = lower(trim($1))
       and lower(trim(ra.item_code)) = lower(trim($2))
       and ra.po_line_id = 984
     order by ra.id
     for update of ra`,
    [poNumber, itemCode],
  );

  if (existing.rows.length > 0) throw new Error(`Schedule ${scheduleId} sudah ada; repair dibatalkan.`);
  if (deletedAudit.rows.length !== 1) throw new Error('Audit schedule terhapus tidak ditemukan atau tidak unik.');
  if (allocations.rows.length !== 1) throw new Error(`Ekspektasi 1 alokasi BR40, ditemukan ${allocations.rows.length}.`);
  const allocation = allocations.rows[0];
  if (Number(allocation.allocated_qty || 0) !== 1117) {
    throw new Error(`Qty alokasi berubah menjadi ${allocation.allocated_qty}; repair dibatalkan.`);
  }

  const result = {
    mode: isApply ? 'apply' : 'dry-run',
    scheduleId,
    poNumber,
    itemCode,
    receivedQty: Number(allocation.allocated_qty),
    allocationId: allocation.id,
    status: 'CLOSE UNDER',
  };

  if (isApply) {
    await client.query(
      `insert into schedules
       select restored.*
       from jsonb_populate_record(null::schedules, $1::jsonb) restored`,
      [JSON.stringify(deletedAudit.rows[0].old_data)],
    );
    await client.query(
      `update schedules
       set received_qty = $2,
           arrival_date = $3,
           do_number = $4,
           status = 'CLOSE UNDER',
           actual_locked = true,
           notes = concat_ws(' | ', nullif(notes, ''), 'Dipulihkan dari audit historis khusus PO MRP004020 / BR40'),
           updated_at = now()
       where id = $1`,
      [scheduleId, allocation.allocated_qty, allocation.document_date, allocation.do_number],
    );
    await client.query(
      `update receipt_allocations
       set schedule_id = $2,
           source_type = 'schedule',
           request_date = coalesce(request_date, (select request_date from schedules where id = $2))
       where id = $1`,
      [allocation.id, scheduleId],
    );
    await client.query(
      `update receive_note_items
       set schedule_id = $2
       where id = $1
         and schedule_id is null`,
      [allocation.rn_item_id, scheduleId],
    );
    await client.query('select setval(pg_get_serial_sequence(\'schedules\', \'id\'), greatest((select max(id) from schedules), $1), true)', [scheduleId]);
    const verification = await client.query(
      `select s.id, s.po_number, s.po_line_id, s.item_code, s.request_qty,
              s.received_qty, s.status, ra.id as allocation_id, ra.source_type,
              ra.schedule_id as allocation_schedule_id, rni.schedule_id as rn_item_schedule_id
       from schedules s
       join receipt_allocations ra on ra.schedule_id = s.id
       join receive_note_items rni on rni.id = ra.rn_item_id
       where s.id = $1`,
      [scheduleId],
    );
    if (verification.rows.length !== 1) {
      throw new Error(`Verifikasi repair gagal; ditemukan ${verification.rows.length} relasi.`);
    }
    result.verification = verification.rows[0];
    await client.query('commit');
  } else {
    await client.query('rollback');
  }
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  await client.query('rollback').catch(() => {});
  console.error(error.message || error);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
