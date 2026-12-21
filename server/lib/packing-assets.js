import { packingDispatchHistorySql } from './packing-dispatch.js';

export const packingAssetSchema = `
  create table if not exists packing_assets (
    id integer generated always as identity primary key,
    packing_code text not null references master_packings(code),
    location_id text not null references master_locations(id),
    source text not null check (source in ('opening', 'purchase')),
    batch_key uuid not null,
    batch_position integer not null,
    created_by integer references users(id) on delete set null,
    created_at timestamptz not null default now(),
    unique (batch_key, batch_position)
  );
  alter table packing_assets
    add column if not exists updated_at timestamptz,
    add column if not exists updated_by integer references users(id) on delete set null,
    add column if not exists archived_at timestamptz,
    add column if not exists archived_by integer references users(id) on delete set null,
    add column if not exists kanban_id text,
    add column if not exists item_code text,
    add column if not exists movement_version integer not null default 0,
    add column if not exists condition text not null default 'unchecked' check (condition in ('good', 'damaged', 'unchecked')),
    alter column location_id drop not null;
  create index if not exists packing_assets_active_type_idx
    on packing_assets (packing_code, id desc) where archived_at is null;
  create table if not exists packing_asset_movements (
    id integer generated always as identity primary key,
    asset_id integer not null references packing_assets(id),
    request_id uuid not null,
    action text not null check (action in ('fill', 'move', 'empty')),
    from_location text not null,
    to_location text not null,
    kanban_id text,
    item_code text,
    operator_id integer references users(id) on delete set null,
    created_at timestamptz not null default now(),
    unique (asset_id, request_id)
  );
  alter table packing_asset_movements
    alter column from_location drop not null,
    alter column to_location drop not null;
`;

const assetSelect = `
  select a.id, 'PKA-' || a.id as asset_code, a.packing_code, p.name as packing_name,
    a.location_id, a.source, a.created_at, ml.area_id, ma.name as area_name, ml.fifo_lane,
    a.kanban_id, a.item_code, a.movement_version, a.condition, a.dispatch_line_id
  from packing_assets a
  join master_packings p on p.code = a.packing_code
  left join master_locations ml on ml.id = a.location_id
  left join master_areas ma on ma.id = ml.area_id
`;

export async function listPackingAssetTypes(db) {
  const { rows } = await db.query(`
    select a.packing_code, p.name as packing_name, count(*)::int as quantity,
      count(distinct a.location_id)::int as location_count,
      count(*) filter (where a.kanban_id is not null)::int as filled_count,
      count(*) filter (where a.kanban_id is not null and a.dispatch_line_id is null)::int as filled_internal_count,
      count(*) filter (where a.location_id is null and a.dispatch_line_id is null)::int as unmapped_count,
      count(*) filter (where a.condition = 'good')::int as good_count,
      count(*) filter (where a.condition = 'good' and a.dispatch_line_id is not null)::int as good_outside_count,
      count(*) filter (where a.dispatch_line_id is not null)::int as outside_count,
      count(*) filter (where a.condition = 'damaged')::int as damaged_count,
      count(*) filter (where a.condition = 'unchecked')::int as unchecked_count,
      count(*) filter (where a.condition = 'good' and a.location_id is not null and a.kanban_id is null)::int as ready_count
    from packing_assets a
    join master_packings p on p.code = a.packing_code
    where a.archived_at is null
    group by a.packing_code, p.name
    order by p.name, a.packing_code
  `);
  return rows;
}

export async function listPackingAssets(db, { before, assetId, packingCode }) {
  const { rows } = await db.query(`
    ${assetSelect}
    where a.archived_at is null
      and ($1::int is null or a.id < $1) and ($2::int is null or a.id = $2)
      and ($3::text is null or a.packing_code = $3)
    order by a.id desc
    limit 51
  `, [before, assetId, packingCode]);
  const assets = rows.slice(0, 50);
  return { assets, nextBefore: rows.length > 50 ? assets.at(-1).id : null };
}

export async function updatePackingAsset(db, { id, packingCode, locationId, source, condition, userId }) {
  const { rowCount } = await db.query(`
    update packing_assets set packing_code = $2, location_id = $3, source = $4, condition = coalesce($6, condition),
      updated_at = now(), updated_by = $5, movement_version = movement_version + 1
    where id = $1 and archived_at is null and kanban_id is null and dispatch_line_id is null
  `, [id, packingCode, locationId, source, userId, condition]);
  return rowCount > 0;
}

export async function inspectPackingAssets(client, { assets, packingCode, condition, locationId, userId }) {
  const versions = new Map(assets.map(({ id, version }) => [id, version]));
  const reject = (statusCode, message) => { throw Object.assign(new Error(message), { statusCode }); };
  if (locationId) {
    const location = await client.query(
      "select id from master_locations where id = $1 and id not ilike 'LOC-XLSX-%' for key share", [locationId],
    );
    if (!location.rowCount) reject(400, 'Pilih lokasi dari Master Location standar.');
  }
  const { rows } = await client.query(`
    select id, condition, location_id, movement_version, kanban_id, dispatch_line_id
    from packing_assets
    where id = any($1::int[]) and archived_at is null and packing_code = $2
    order by id for update
  `, [[...versions.keys()], packingCode]);
  if (rows.length !== versions.size) reject(409, 'Ada aset yang sudah tidak aktif atau tipe packing berubah. Pilih ulang unit.');

  const changes = [];
  for (const asset of rows) {
    if (asset.dispatch_line_id) reject(409, `PKA-${asset.id} masih di luar. Catat pengembaliannya sebelum opname.`);
    const needsMapping = locationId && asset.location_id !== locationId;
    if (needsMapping && (asset.location_id || asset.kanban_id)) {
      reject(409, 'Lokasi opname hanya bisa diisi untuk wadah global yang belum terhubung ke Kanban.');
    }
    if (asset.condition === condition && !needsMapping) continue;
    if (asset.movement_version !== versions.get(asset.id)) reject(409, 'Ada aset yang baru diperbarui. Pilih ulang unit untuk membaca data terbaru.');
    changes.push(asset.id);
  }
  if (changes.length) {
    await client.query(`
      update packing_assets set condition = $2, location_id = coalesce($3, location_id),
        updated_by = $4, updated_at = now(), movement_version = movement_version + 1
      where id = any($1::int[])
    `, [changes, condition, locationId, userId]);
  }
  return { checkedCount: rows.length, updatedCount: changes.length };
}

export async function archivePackingAsset(db, { id, userId }) {
  const { rowCount } = await db.query(`
    update packing_assets set archived_at = now(), archived_by = $2
    where id = $1 and archived_at is null and kanban_id is null and dispatch_line_id is null
  `, [id, userId]);
  return rowCount > 0;
}

export async function registerPackingAssets(db, { packingCode, locationId, source, condition = 'unchecked', quantity, batchKey, userId }) {
  await db.query(`
    insert into packing_assets (packing_code, location_id, source, batch_key, batch_position, created_by, condition)
    select $1, $2, $3, $4::uuid, position, $6, $7
    from generate_series(1, $5::int) as units(position)
    where not exists (select 1 from packing_assets where batch_key = $4::uuid)
    on conflict (batch_key, batch_position) do nothing
  `, [packingCode, locationId, source, batchKey, quantity, userId, condition]);
  const { rows } = await db.query(`
    ${assetSelect}
    where a.batch_key = $1::uuid and a.created_by = $2
    order by a.batch_position
  `, [batchKey, userId]);
  if (rows.length !== quantity || rows.some((row) => (
    row.packing_code !== packingCode || row.location_id !== locationId || row.source !== source || row.condition !== condition
  ))) {
    throw Object.assign(new Error('Pendaftaran dengan referensi ini sudah tercatat dengan data berbeda.'), { statusCode: 409 });
  }
  return rows;
}

export async function getPackingAssetHistory(db, assetId) {
  const { rows } = await db.query(`
    select * from (
      select 'movement-' || m.id as id, m.action, m.from_location, m.to_location, m.kanban_id, m.item_code, m.created_at,
        u.username as operator_name, null::text as destination_type, null::text as destination,
        null::text as document_number, null::text as return_condition
      from packing_asset_movements m left join users u on u.id = m.operator_id
      where m.asset_id = $1
      union all
      ${packingDispatchHistorySql}
    ) history
    order by created_at desc, id desc limit 20
  `, [assetId]);
  return rows;
}

export function parsePackingKanbanItemCode(value, configuredFormat) {
  const defaultFormat = 'KB-{CATEGORY}-{UNIQ}-{TOTAL:02}-{SEQ:02}';
  const hasSequence = /\{(?:TOTAL|SEQ|COUNTER)(?::\d+)?\}/i;
  const escapeLiteral = (part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const tokenPatterns = {
    CATEGORY: '[a-z0-9_-]+?', SUPPLIER: '[a-z0-9_-]+?', MODEL: '[a-z0-9_-]+?',
    PART_NO: '[a-z0-9._-]+?', YEAR: '\\d{4}', YY: '\\d{2}', MONTH: '\\d{2}',
    ROMAN_MONTH: '[ivx]+', COUNTER: '\\d+', SEQ: '\\d+', TOTAL: '\\d+',
  };
  const format = configuredFormat || defaultFormat;
  for (const candidate of new Set([hasSequence.test(format) ? format : `${format}-{TOTAL:02}-{SEQ:02}`, defaultFormat])) {
    let captured = false;
    const pattern = candidate.split(/(\{[a-z_]+(?::\d+)?\})/i).map((part, index) => {
      if (index % 2 === 0) return escapeLiteral(part);
      const name = part.slice(1, -1).split(':')[0].toUpperCase();
      if (name !== 'UNIQ') return tokenPatterns[name] ?? escapeLiteral(part);
      if (captured) return '\\k<item>';
      captured = true;
      return '(?<item>[a-z0-9._-]+)';
    }).join('');
    const match = new RegExp(`^${pattern}$`, 'i').exec(value);
    if (match?.groups?.item) return match.groups.item;
  }
  return null;
}

export async function recordPackingMovement(client, { assetId, requestId, action, locationId, kanban, version, userId }) {
  const reject = (statusCode, message) => { throw Object.assign(new Error(message), { statusCode }); };
  const { rows: [asset] } = await client.query('select * from packing_assets where id = $1 for update', [assetId]);
  if (!asset || asset.archived_at) reject(404, 'Aset packing aktif tidak ditemukan.');
  const { rows: [previous] } = await client.query(
    'select * from packing_asset_movements where asset_id = $1 and request_id = $2', [assetId, requestId],
  );
  if (previous) {
    if (previous.action !== action || previous.operator_id !== userId
      || (action === 'move' && previous.to_location !== locationId)
      || (action === 'fill' && previous.kanban_id !== kanban?.id)) {
      reject(409, 'Referensi transaksi sudah dipakai untuk operasi packing lain.');
    }
    return;
  }
  if (asset.dispatch_line_id) reject(409, 'Wadah masih berada di customer atau subcon. Catat pengembaliannya terlebih dahulu.');
  if (asset.movement_version !== version) reject(409, 'Aset sudah diperbarui. Baca ulang kode aset sebelum melanjutkan.');
  if (action === 'fill' && asset.kanban_id) reject(409, 'Aset masih terisi. Kosongkan aset sebelum mengaitkan kartu lain.');
  if (action === 'empty' && !asset.kanban_id) reject(409, 'Aset sudah kosong.');
  if (action === 'move') {
    if (locationId === asset.location_id) reject(409, 'Aset sudah berada di lokasi tersebut.');
    const location = await client.query('select id from master_locations where id = $1 and id not ilike $2', [locationId, 'LOC-XLSX-%']);
    if (!location.rowCount) reject(400, 'Pilih lokasi tujuan dari Master Location standar.');
  }
  const destination = action === 'move' ? locationId : asset.location_id;
  const linkedKanban = action === 'fill' ? kanban.id : asset.kanban_id;
  const linkedItem = action === 'fill' ? kanban.itemCode : asset.item_code;
  await client.query(`
    insert into packing_asset_movements (asset_id, request_id, action, from_location, to_location, kanban_id, item_code, operator_id)
    values ($1,$2,$3,$4,$5,$6,$7,$8)
  `, [assetId, requestId, action, asset.location_id, destination, linkedKanban, linkedItem, userId]);
  await client.query(`
    update packing_assets set location_id = $2, kanban_id = $3, item_code = $4, updated_by = $5,
      updated_at = now(), movement_version = movement_version + 1 where id = $1
  `, [assetId, destination, action === 'empty' ? null : linkedKanban, action === 'empty' ? null : linkedItem, userId]);
}
