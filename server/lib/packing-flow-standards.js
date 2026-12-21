import { packingCategory } from './packing-categories.js';

export const packingFlowSchema = `
  create table if not exists packing_flow_standards (
    flow text not null check (flow in ('internal','customer','subcon')),
    partner_id text not null default '',
    item_code text not null references items(code) on delete cascade,
    packing_code text not null references master_packings(code),
    qty_per_pack numeric not null check (qty_per_pack > 0),
    cycle_days numeric not null check (cycle_days > 0 and cycle_days <= 365),
    owner text not null,
    provided_by text not null,
    active boolean not null default true,
    updated_by integer references users(id) on delete set null,
    updated_at timestamptz not null default now(),
    primary key (flow, partner_id, item_code),
    check ((flow='internal' and partner_id='') or (flow<>'internal' and partner_id<>'')),
    check (owner='mrp' or (flow<>'internal' and owner=flow)),
    check (provided_by='mrp' or (flow<>'internal' and provided_by=flow))
  );
`;

export const packingFlows = ['internal', 'customer', 'subcon'];
const reject = (statusCode, message) => { throw Object.assign(new Error(message), { statusCode }); };

const standardSelect = `
  select s.*, p.name as packing_name, i.name as item_name, i.unit,
    coalesce(mc.name, v.name, s.partner_id) as partner_name
  from packing_flow_standards s
  join items i on i.code=s.item_code
  join master_packings p on p.code=s.packing_code
  left join master_customers mc on s.flow='customer' and mc.id=s.partner_id
  left join master_vendors v on s.flow='subcon' and v.id=s.partner_id
`;

export async function listPackingFlowStandards(db, flow, partner, itemCode = null) {
  if (!flow) return (await db.query(`${standardSelect} order by s.flow, s.partner_id, s.item_code`)).rows;
  if (!packingFlows.includes(flow)) reject(400, 'Alur packing tidak valid.');
  if (flow !== 'internal' && !partner) return [];
  const { rows } = await db.query(`${standardSelect}
    where s.active and s.flow=$1 and lower(coalesce(i.item_status,'active'))='active'
      and ($3::text is null or s.item_code=$3)
      and (s.flow='internal' or s.partner_id=coalesce(
        (select id from master_customers where s.flow='customer' and lower(id)=lower($2) union all
         select id from master_vendors where s.flow='subcon' and lower(id)=lower($2) limit 1),
        (select min(id) from master_customers where s.flow='customer' and lower(trim(name))=lower($2) having count(*)=1),
        (select min(id) from master_vendors where s.flow='subcon' and lower(trim(name))=lower($2) and lower(type) like '%subcon%' having count(*)=1)
      ))
    order by s.item_code`, [flow, partner, itemCode]);
  return rows;
}

export async function savePackingFlowStandard(db, body, userId) {
  const { flow, qtyPerPack, cycleDays, owner, providedBy, active } = body ?? {};
  const itemCode = String(body?.itemCode ?? '').trim();
  const partnerId = String(body?.partnerId ?? '').trim();
  const packingCode = String(body?.packingCode ?? '').trim();
  if (!packingFlows.includes(flow) || !itemCode || !packingCode ||
    (flow === 'internal' ? partnerId !== '' : !partnerId) ||
    !Number.isFinite(qtyPerPack) || qtyPerPack <= 0 || qtyPerPack > 100000 ||
    !Number.isFinite(cycleDays) || cycleDays <= 0 || cycleDays > 365 || typeof active !== 'boolean' ||
    !['mrp', ...(flow === 'internal' ? [] : [flow])].includes(owner) ||
    !['mrp', ...(flow === 'internal' ? [] : [flow])].includes(providedBy)) {
    reject(400, 'Lengkapi alur, part, tipe, Qty per Pack, siklus, pemilik, dan penyedia.');
  }
  const { rows: [item] } = await db.query(`
    select i.type, c.name from items i left join master_categories c on c.code=i.type
    where i.code=$1 and lower(coalesce(i.item_status,'active'))='active' and i.code not ilike 'TEST-%'
  `, [itemCode]);
  if (!item || (flow === 'internal' && packingCategory(item.type, item.name) !== 'Childpart')) {
    reject(400, 'Pilih part aktif. Alur internal ini khusus Childpart.');
  }
  if (flow !== 'internal') {
    const partnerSql = flow === 'customer' ? 'select id from master_customers where id=$1'
      : "select id from master_vendors where id=$1 and lower(type) like '%subcon%'";
    if (!(await db.query(partnerSql, [partnerId])).rowCount) reject(400, 'Tujuan belum terdaftar di master.');
  }
  await db.query(`
    insert into packing_flow_standards (flow,partner_id,item_code,packing_code,qty_per_pack,cycle_days,owner,provided_by,active,updated_by)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
    on conflict (flow,partner_id,item_code) do update set packing_code=excluded.packing_code, qty_per_pack=excluded.qty_per_pack,
      cycle_days=excluded.cycle_days, owner=excluded.owner, provided_by=excluded.provided_by, active=excluded.active,
      updated_by=excluded.updated_by, updated_at=now()
  `, [flow, partnerId, itemCode, packingCode, qtyPerPack, cycleDays, owner, providedBy, active, userId]);
}
