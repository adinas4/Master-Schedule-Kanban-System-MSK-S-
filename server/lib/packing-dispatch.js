export const packingDispatchSchema = `
  create table if not exists packing_dispatch_lines (
    id integer generated always as identity primary key,
    shipment_id integer references customer_delivery_shipments(id),
    subcon_delivery_id integer references subcon_deliveries(id),
    asset_id integer references packing_assets(id),
    packing_code text not null references master_packings(code),
    packing_name text not null,
    quantity integer not null check (quantity > 0),
    from_location text references master_locations(id),
    dispatched_at timestamptz not null default now(),
    dispatched_by integer references users(id) on delete set null,
    returned_at timestamptz,
    returned_by integer references users(id) on delete set null,
    return_location text references master_locations(id),
    return_condition text check (return_condition in ('good','damaged','unchecked')),
    check (num_nonnulls(shipment_id, subcon_delivery_id) = 1),
    check (asset_id is null or quantity = 1)
  );
  alter table packing_assets add column if not exists dispatch_line_id integer references packing_dispatch_lines(id);
  create unique index if not exists packing_dispatch_open_asset_idx
    on packing_dispatch_lines (asset_id) where asset_id is not null and returned_at is null;
  create index if not exists packing_dispatch_shipment_idx on packing_dispatch_lines (shipment_id);
  create index if not exists packing_dispatch_subcon_idx on packing_dispatch_lines (subcon_delivery_id);
  create index if not exists packing_dispatch_asset_idx on packing_dispatch_lines (asset_id);
`;

const reject = (statusCode, message) => { throw Object.assign(new Error(message), { statusCode }); };

export function parsePackingLoad(input) {
  if (input == null) return { assetIds: [], partner: [] };
  const { assetIds, partner = input.customer } = input;
  if (!Array.isArray(assetIds) || !Array.isArray(partner) || assetIds.length > 1000 || partner.length > 100
    || assetIds.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647)
    || new Set(assetIds).size !== assetIds.length
    || partner.some((line) => typeof line?.packingCode !== 'string' || !line.packingCode.trim()
      || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 100000)
    || new Set(partner.map((line) => line.packingCode.trim())).size !== partner.length) {
    reject(400, 'Rincian packing tidak valid. Periksa kode aset, tipe, dan jumlah unit packing.');
  }
  return { assetIds, partner: partner.map(({ packingCode, quantity }) => ({ packingCode: packingCode.trim(), quantity })) };
}

export async function dispatchPacking(client, { shipmentId = null, subconDeliveryId = null, assetIds, partner, userId }) {
  if (partner.length) {
    const { rowCount } = await client.query(`
      insert into packing_dispatch_lines (shipment_id, subcon_delivery_id, packing_code, packing_name, quantity, dispatched_by)
      select $1, $2, p.code, p.name, x.quantity, $4
      from jsonb_to_recordset($3::jsonb) as x("packingCode" text, quantity int)
      join master_packings p on p.code = x."packingCode"
    `, [shipmentId, subconDeliveryId, JSON.stringify(partner), userId]);
    if (rowCount !== partner.length) reject(400, 'Ada tipe packing mitra yang tidak ditemukan di Master Packing.');
  }
  if (!assetIds.length) return;
  const { rows } = await client.query(`
    select a.id, a.dispatch_line_id from packing_assets a
    where a.id = any($1::int[]) and a.archived_at is null
    order by a.id for update
  `, [assetIds]);
  if (rows.length !== assetIds.length) reject(409, 'Ada aset packing yang sudah tidak aktif.');
  const outside = rows.find((row) => row.dispatch_line_id);
  if (outside) reject(409, `PKA-${outside.id} masih di luar. Catat pengembaliannya terlebih dahulu.`);
  await client.query(`
    with dispatched as (
      insert into packing_dispatch_lines
        (shipment_id, subcon_delivery_id, asset_id, packing_code, packing_name, quantity, from_location, dispatched_by)
      select $1, $2, a.id, p.code, p.name, 1, a.location_id, $4
      from packing_assets a join master_packings p on p.code = a.packing_code
      where a.id = any($3::int[])
      returning id, asset_id
    )
    update packing_assets a set dispatch_line_id = d.id, location_id = null, updated_by = $4,
      updated_at = now(), movement_version = movement_version + 1
    from dispatched d where a.id = d.asset_id
  `, [shipmentId, subconDeliveryId, assetIds, userId]);
}

export const packingDocumentSql = (documentField, documentId) => `
  coalesce((select json_agg(p order by p.owner, p.packing_code) from (
    select d.packing_code, d.packing_name,
      case when d.asset_id is not null then 'mrp' when d.shipment_id is not null then 'customer' else 'subcon' end as owner,
      sum(d.quantity)::int as quantity
    from packing_dispatch_lines d
    where d.${documentField} = ${documentId}
    group by d.packing_code, d.packing_name, case when d.asset_id is not null then 'mrp' when d.shipment_id is not null then 'customer' else 'subcon' end
  ) p), '[]'::json)
`;

const outsideDestinationSql = `
  case when d.shipment_id is not null then 'Customer' else 'Subcon' end as destination_type,
  coalesce(s.customer_name, v.name, sub.vendor_id, 'Customer') as destination,
  coalesce(s.customer_sj_number, s.sj_number, sub.sj_number) as document_number
`;
const outsideDestinationJoins = `
  left join customer_delivery_shipments s on s.id = d.shipment_id
  left join subcon_deliveries sub on sub.id = d.subcon_delivery_id
  left join master_vendors v on v.id = sub.vendor_id
`;

export const packingDispatchHistorySql = `
  select 'dispatch-' || d.id as id, 'dispatch' as action, d.from_location, null::text as to_location,
    null::text as kanban_id, null::text as item_code, d.dispatched_at as created_at, sender.username as operator_name,
    ${outsideDestinationSql}, null::text as return_condition
  from packing_dispatch_lines d left join users sender on sender.id = d.dispatched_by
  ${outsideDestinationJoins}
  where d.asset_id = $1
  union all
  select 'return-' || d.id, 'return', null, d.return_location, null, null, d.returned_at, receiver.username,
    ${outsideDestinationSql}, d.return_condition
  from packing_dispatch_lines d left join users receiver on receiver.id = d.returned_by
  ${outsideDestinationJoins}
  where d.asset_id = $1 and d.returned_at is not null
`;

export async function listPackingOutside(db, assetId = null) {
  const { rows } = await db.query(`
    select a.id, 'PKA-' || a.id as asset_code, d.id as dispatch_line_id, d.packing_name,
      ${outsideDestinationSql}, d.dispatched_at
    from packing_assets a join packing_dispatch_lines d on d.id = a.dispatch_line_id
    ${outsideDestinationJoins}
    where ($1::int is null or a.id = $1)
    order by d.dispatched_at desc, a.id desc
  `, [assetId]);
  return rows;
}

export async function summarizePackingOutside(db) {
  const { rows } = await db.query(`
    select destination_type, destination, count(*)::int as quantity,
      floor(extract(epoch from now() - min(dispatched_at)) / 86400)::int as oldest_days
    from (
      select ${outsideDestinationSql}, d.dispatched_at
      from packing_assets a join packing_dispatch_lines d on d.id = a.dispatch_line_id
      ${outsideDestinationJoins}
    ) outside
    group by destination_type, destination
    order by oldest_days desc, quantity desc, destination
  `);
  return rows;
}

export async function returnPackingAsset(client, { assetId, dispatchLineId, locationId, condition, userId }) {
  const { rows: [asset] } = await client.query(
    'select dispatch_line_id from packing_assets where id = $1 and archived_at is null for update', [assetId],
  );
  const { rows: [dispatch] } = await client.query(
    'select returned_at, return_location, return_condition from packing_dispatch_lines where id = $1 and asset_id = $2',
    [dispatchLineId, assetId],
  );
  if (!asset || !dispatch) reject(404, 'Pengiriman aset packing tidak ditemukan.');
  if (dispatch.returned_at && dispatch.return_location === locationId && dispatch.return_condition === condition) return;
  if (asset.dispatch_line_id !== dispatchLineId || dispatch.returned_at) reject(409, 'Status pengiriman sudah berubah. Pindai ulang kode aset.');
  const location = await client.query(
    "select id from master_locations where id = $1 and id not ilike 'LOC-XLSX-%' for key share", [locationId],
  );
  if (!location.rowCount) reject(400, 'Pilih lokasi penerimaan dari Master Location standar.');
  await client.query(`
    update packing_dispatch_lines set returned_at = now(), returned_by = $2, return_location = $3, return_condition = $4
    where id = $1
  `, [dispatchLineId, userId, locationId, condition]);
  await client.query(`
    update packing_assets set dispatch_line_id = null, location_id = $2, condition = $3, kanban_id = null, item_code = null,
      updated_by = $4, updated_at = now(), movement_version = movement_version + 1 where id = $1
  `, [assetId, locationId, condition, userId]);
}
