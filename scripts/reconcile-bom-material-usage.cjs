'use strict';

const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { createHash } = require('node:crypto');
const XLSX = require('xlsx');
const { Pool, escapeIdentifier } = require('../server/node_modules/pg');
require('../server/node_modules/dotenv').config({ path: resolve(__dirname, '../server/.env') });

const text = (value) => String(value ?? '').trim();
const key = (value) => text(value).toUpperCase();
const positive = (value) => {
  const number = Number(text(value).replace(',', '.'));
  return Number.isFinite(number) && number > 0 ? number : null;
};
const forms = new Map([['PLATE', 'Plate'], ['COIL', 'Coil'], ['PIPE', 'Pipe'], ['WIRE', 'Wire']]);
const materialTypes = new Set(['RM', 'RAW MATERIAL', 'SSP', 'ISSP', 'INDIRECT']);
const isKg = (unit) => ['KG', 'KGS', 'KILOGRAM', 'KILOGRAMS'].includes(key(unit));
const unitKey = (unit) => ['PC', 'PCS', 'PCE', 'PIECE', 'PIECES', 'EA'].includes(key(unit)) ? 'PCS' : key(unit);
const equal = (a, b) => Math.abs(Number(a) - Number(b)) < 1e-10;
const edgeKey = (parent, material) => JSON.stringify([key(parent), key(material)]);

function readSource(file) {
  const buffer = readFileSync(file);
  const workbook = XLSX.read(buffer, { type: 'buffer' });
  const sheet = workbook.Sheets.Items;
  if (!sheet) throw new Error('Sheet Items tidak ditemukan.');
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: null });
  for (const column of ['uniq_code', 'material_grade', 'weight_kg', 'qty_per_uniq', 'form', 'type_material', 'status']) {
    if (!Object.hasOwn(rows[0] || {}, column)) throw new Error(`Kolom ${column} tidak ditemukan di sheet Items.`);
  }
  const materials = new Map();
  const edges = new Map();
  for (const [index, row] of rows.entries()) {
    const parent = key(row.uniq_code);
    const material = key(row.material_grade);
    if (!parent || !material || parent === material || key(row.status) !== 'ACTIVE'
      || !['RAW', 'INDIRECT'].includes(key(row.type_material))) continue;
    const weight = positive(row.weight_kg);
    const basis = weight ? 'KG' : !text(row.weight_kg) && positive(row.qty_per_uniq) ? 'COUNT' : 'INVALID';
    const entry = { row: index + 2, parent, material, basis, qty: weight || (basis === 'COUNT' ? positive(row.qty_per_uniq) : null),
      form: key(row.form), sourceUnit: key(row.uom) };
    const entries = edges.get(edgeKey(parent, material)) || [];
    entries.push(entry);
    edges.set(edgeKey(parent, material), entries);
    const records = materials.get(material) || [];
    records.push(entry);
    materials.set(material, records);
  }
  return { materials, edges, hash: createHash('sha256').update(buffer).digest('hex') };
}

async function inspect(db, source, date, missingOnly) {
  const codes = [...source.materials.keys()];
  const parents = [...new Set([...source.edges.values()].map(([entry]) => entry.parent))];
  const { rows: items } = await db.query('select code,unit,type,material_form from items where upper(code)=any($1)', [codes]);
  const { rows: refs } = await db.query(
    `with active as (
       select distinct on (upper(parent_code)) id,parent_code,revision_no,effective_end_date::text as effective_end_date
       from master_bom_headers
       where coalesce(effective_start_date,effective_date,created_at::date,current_date)<=$1::date
         and (effective_end_date is null or effective_end_date >= $1::date)
       order by upper(parent_code),revision_no desc nulls last,
         coalesce(effective_start_date,effective_date,created_at::date,current_date) desc,created_at desc,id desc
     )
     select h.*,b.id as line_id,b.child_code,b.quantity,
       i.unit, i.type,
       exists(select 1 from production_orders o where upper(o.product_code)=upper(h.parent_code)
         and o.production_date=$1::date) as has_production_on_date,
       exists(select 1 from master_bom_headers f where f.parent_code=h.parent_code
         and coalesce(f.effective_start_date,f.effective_date,f.created_at::date)>$1::date) as has_future_revision
     from active h join master_bom b on b.header_id=h.id join items i on i.code=b.child_code
     where upper(b.child_code)=any($2) or ($3 and coalesce(b.quantity,0)=0)`,
    [date, codes, missingOnly],
  );
  if (missingOnly) return planMissingQuantities(source, refs);
  const { rows: referenceColumns } = await db.query(
    `select c.table_name,c.column_name from information_schema.columns c
     join information_schema.tables t on t.table_schema=c.table_schema and t.table_name=c.table_name
     where c.table_schema='public' and t.table_type='BASE TABLE' and c.data_type in ('text','character varying')
       and c.column_name in ('item_code','material_code','item_id','product_code','rm_code','code_item','component_code','raw_material_code')
       order by c.table_name,c.column_name`,
  );
  const wrong = items.filter((item) => !isKg(item.unit) && source.materials.get(key(item.code)).some((entry) => entry.basis === 'KG'));
  const wrongCodes = wrong.map((item) => key(item.code));
  const activity = new Map();
  if (wrongCodes.length && referenceColumns.length) {
    const sql = referenceColumns.map(({ table_name, column_name }, index) => {
      const column = escapeIdentifier(column_name);
      return `select distinct upper(${column}) as code, ${index} as ref from public.${escapeIdentifier(table_name)} where upper(${column})=any($1)`;
    }).join(' union all ');
    for (const found of (await db.query(sql, [wrongCodes])).rows) {
      const record = referenceColumns[found.ref];
      const list = activity.get(found.code) || [];
      list.push(record.table_name);
      activity.set(found.code, list);
    }
  }
  const byCode = new Map(items.map((item) => [key(item.code), item]));
  const byEdge = Map.groupBy(refs, (ref) => edgeKey(ref.parent_code, ref.child_code));
  const byMaterial = Map.groupBy(refs, (ref) => key(ref.child_code));
  const changes = { forms: [], quantities: [] };
  const review = { units: [], quantities: [], forms: [], missingItems: codes.filter((code) => !byCode.has(code)) };
  const agreedKg = (entries = []) => entries.length > 0 && entries.every((item) => item.basis === 'KG' && equal(item.qty, entries[0].qty));

  for (const item of items) {
    const code = key(item.code);
    const entries = source.materials.get(code);
    const sourceForms = [...new Set(entries.map((entry) => entry.form).filter(Boolean))];
    const form = sourceForms.length === 1 ? forms.get(sourceForms[0]) : null;
    if (form && !text(item.material_form) && materialTypes.has(key(item.type))) {
      changes.forms.push({ code: item.code, form });
    } else if (sourceForms.length && (!form || (text(item.material_form) && key(item.material_form) !== key(form)))) {
      review.forms.push({ code: item.code, current: item.material_form, source: sourceForms });
    }
    if (!wrongCodes.includes(code)) continue;
    const reasons = [];
    if (!materialTypes.has(key(item.type))) reasons.push('Bukan kode material pada Master Item');
    if (entries.some((entry) => entry.basis !== 'KG')) reasons.push('Basis pemakaian sumber bercampur atau kosong');
    if (activity.has(code)) reasons.push(...activity.get(code));
    const uses = byMaterial.get(code) || [];
    if (!uses.length || uses.some((ref) => ref.has_future_revision || !agreedKg(source.edges.get(edgeKey(ref.parent_code, ref.child_code)))
      || byEdge.get(edgeKey(ref.parent_code, ref.child_code))?.length !== 1
      || (!equal(ref.quantity, 1) && !equal(ref.quantity, source.edges.get(edgeKey(ref.parent_code, ref.child_code))?.[0]?.qty)))) {
      reasons.push('Relasi aktif belum seluruhnya terverifikasi');
    }
    if (!reasons.length) reasons.push('Perlu persetujuan migrasi satuan');
    review.units.push({ code: item.code, current: item.unit, proposed: 'KG', reasons });
  }
  for (const [pair, entries] of source.edges) {
    const [entry] = entries;
    const matches = byEdge.get(pair) || [];
    const item = byCode.get(entry.material);
    const ref = matches[0];
    const conflict = entries.some((candidate) => candidate.basis !== entry.basis || !equal(candidate.qty, entry.qty));
    if (!ref || matches.length !== 1 || conflict || entry.basis === 'INVALID') {
      review.quantities.push({ ...entry, reason: !ref ? 'Relasi aktif tidak ditemukan' : 'Qty sumber kosong atau relasi ganda/konflik' });
    } else if (!equal(ref.quantity, entry.qty)) {
      const change = { ...entry, current: ref.quantity, headerId: ref.id, lineId: ref.line_id, parent: ref.parent_code, expires: ref.effective_end_date };
      if (entry.basis === 'KG' && item && isKg(item.unit) && !ref.has_future_revision && !ref.has_production_on_date && equal(ref.quantity, 1)) {
        changes.quantities.push(change);
      } else {
        review.quantities.push({ ...change, reason: ref.has_production_on_date ? 'Produksi sudah tercatat pada tanggal efektif koreksi'
          : 'Perlu validasi satuan, revisi mendatang, atau qty selain placeholder 1' });
      }
    }
  }
  return { sourceRelations: source.edges.size, sourceMaterials: codes.length, sourceParents: parents.length, changes, review };
}

function planMissingQuantities(source, refs) {
  const byEdge = Map.groupBy(refs, (ref) => edgeKey(ref.parent_code, ref.child_code));
  const changes = { forms: [], quantities: [] };
  const review = { quantities: [] };
  const materialKinds = new Set(['RM', 'RAWMATERIAL', 'SSP', 'ISSP', 'INDIRECT', 'INDIRECTSSP']);
  const empty = refs.filter((ref) => Number(ref.quantity) === 0 && materialKinds.has(key(ref.type).replace(/[^A-Z]/g, '')));
  for (const ref of empty) {
    const pair = edgeKey(ref.parent_code, ref.child_code);
    const entries = source.edges.get(pair) || [];
    const [entry] = entries;
    const detail = { parent: ref.parent_code, material: key(ref.child_code), current: ref.quantity,
      headerId: ref.id, lineId: ref.line_id, expires: ref.effective_end_date, currentUnit: ref.unit };
    const consistent = entry?.qty && entries.every((other) => other.basis === entry.basis
      && equal(other.qty, entry.qty) && (entry.basis === 'KG' || unitKey(other.sourceUnit) === unitKey(entry.sourceUnit)));
    const compatible = consistent && (entry.basis === 'KG' ? isKg(ref.unit)
      : entry.sourceUnit && !isKg(entry.sourceUnit) && unitKey(entry.sourceUnit) === unitKey(ref.unit));
    let reason;
    if (!entries.length) reason = 'Pasangan parent dan material tidak ditemukan di file';
    else if (!consistent || byEdge.get(pair).length !== 1) reason = 'Qty sumber kosong, tidak valid, atau relasi ganda/konflik';
    else if (!compatible) reason = 'Satuan sumber dan Master Item tidak cocok atau belum terkonfirmasi';
    else if (ref.has_future_revision) reason = 'Ada revisi BOM mendatang';
    else if (ref.has_production_on_date) reason = 'Produksi sudah tercatat pada tanggal efektif koreksi';
    if (reason) review.quantities.push({ ...detail, ...(entry ? { sourceRow: entry.row, basis: entry.basis, proposed: entry.qty } : {}), reason });
    else changes.quantities.push({ ...detail, row: entry.row, basis: entry.basis, qty: entry.qty });
  }
  return { emptyMaterialLines: empty.length, changes, review };
}

async function apply(db, plan, date, hash) {
  for (const item of plan.changes.forms) {
    const result = await db.query("update items set material_form=$2 where code=$1 and nullif(btrim(material_form),'') is null", [item.code, item.form]);
    if (result.rowCount !== 1) throw new Error(`Bentuk material berubah selama proses: ${item.code}.`);
  }
  const { rows: columns } = await db.query(
    `select column_name from information_schema.columns where table_schema='public' and table_name='master_bom'
       and column_name not in ('id','created_at','header_id','quantity') and is_generated='NEVER' order by ordinal_position`,
  );
  const copy = columns.map(({ column_name }) => escapeIdentifier(column_name)).join(',');
  for (const [headerId, changes] of Map.groupBy(plan.changes.quantities, (item) => item.headerId)) {
    const [{ parent, expires }] = changes;
    const { rows: [header] } = await db.query(
      `insert into master_bom_headers (parent_code,bom_version,effective_date,effective_start_date,effective_end_date,revision_no,reference)
       select $1,'QTY-USE-'||$2::text||'-'||(coalesce(max(revision_no),0)+1),$2::date,$2::date,$3,
         coalesce(max(revision_no),0)+1,$4 from master_bom_headers where parent_code=$1 returning id`,
      [parent, date, expires, `BOM 99,999% Items SHA256 ${hash}`],
    );
    await db.query(
      `insert into master_bom (header_id,quantity,${copy})
       select $1,coalesce(($2::jsonb->>id::text)::numeric,quantity),${copy} from master_bom where header_id=$3`,
      [header.id, JSON.stringify(Object.fromEntries(changes.map((item) => [item.lineId, item.qty]))), headerId],
    );
    const { rows } = await db.query('select child_code, quantity from master_bom where header_id=$1', [header.id]);
    if (!changes.every((item) => rows.some((row) => key(row.child_code) === item.material && equal(row.quantity, item.qty)))) {
      throw new Error(`Qty revisi baru tidak cocok untuk ${parent}.`);
    }
  }
}

async function main() {
  const [file, date, ...flags] = process.argv.slice(2);
  const flag = flags.find((value) => value === '--apply' || value === '--verify');
  const missingOnly = flags.includes('--missing-only');
  if (!file || !/^\d{4}-\d{2}-\d{2}$/.test(date || '') || flags.some((value) => !['--apply', '--verify', '--missing-only'].includes(value))
    || (flags.includes('--apply') && flags.includes('--verify'))) {
    throw new Error('Pemakaian: node scripts/reconcile-bom-material-usage.cjs <file.xlsx> <YYYY-MM-DD> [--verify|--apply] [--missing-only]');
  }
  const source = readSource(file);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : undefined });
  const db = await pool.connect();
  try {
    await db.query(flag ? 'begin isolation level serializable' : 'begin read only');
    if (flag) {
      await db.query("set local lock_timeout = '3s'");
      await db.query('lock table items, master_bom_headers, master_bom in share row exclusive mode');
    }
    const plan = await inspect(db, source, date, missingOnly);
    if (flag) await apply(db, plan, date, source.hash);
    await db.query(flag === '--verify' ? 'rollback' : 'commit');
    const mode = flag === '--apply' ? 'applied' : flag === '--verify' ? 'verified_rollback' : 'dry-run';
    console.log(JSON.stringify({ mode, file, date, hash: source.hash, ...plan }, null, 2));
  } catch (error) {
    await db.query('rollback');
    throw error;
  } finally {
    db.release();
    await pool.end();
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
