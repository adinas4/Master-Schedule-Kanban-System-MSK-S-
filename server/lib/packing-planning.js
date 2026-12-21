import { packingCategory } from './packing-categories.js';

export const packingPlanningSchema = `
  create table if not exists packing_planning_cycles (
    packing_code text primary key references master_packings(code) on update cascade on delete cascade,
    cycle_days numeric not null check (cycle_days > 0 and cycle_days <= 365),
    updated_by integer references users(id) on delete set null,
    updated_at timestamptz not null default now()
  );
`;

export const planningPackingMatchSql = `
  select p.code, p.name,
    coalesce(nullif(p.specifications ->> 'type', ''), case when p.name ilike '%dolly%' then 'dolly' end) as kind,
    c.cycle_days, p.specifications
  from master_packings p
  left join packing_planning_cycles c on c.packing_code = p.code
  where lower(trim(i.type_pack)) in (lower(p.code), lower(p.name))
  order by (p.code = i.type_pack) desc, (lower(p.code) = lower(trim(i.type_pack))) desc, p.code
  limit 1
`;

export const packingPlanningItemsSql = `
  select i.code, i.name, i.unit, i.type, i.type_pack, i.pack_qty, i.model, ct.name as category_name,
    p.code as packing_code, p.name as packing_name, p.kind as packing_kind, p.cycle_days,
    pr.uom as prl_unit,
    case when pr.months ->> $2 ~ '^[0-9]+([.][0-9]+)?$' then (pr.months ->> $2)::numeric end as monthly_qty,
    ks.item_code is not null as kanban_active, ks.regular_kanban, ks.lot_qty,
    ks.work_hours, ks.cycle_x, ks.cycle_y, ks.safety_hours,
    case when ks.calculated_prl_year = $1 and ks.calculated_prl_month = $2 then ks.calculated_card_count end as saved_cards
  from items i
  left join master_categories ct on ct.code = i.type
  left join lateral (${planningPackingMatchSql}) p on true
  left join prl_records pr on pr.item_code = i.code and pr.year = $1 and pr.status ->> $2 in ('active', 'manual')
  left join kanban_settings ks on ks.item_code = i.code and ks.active
  where lower(coalesce(i.item_status, 'active')) = 'active' and i.code not ilike 'TEST-%'
  order by i.code
`;

const positive = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
};
const unitKey = (value) => {
  const unit = String(value ?? '').trim().toUpperCase();
  if (['KG', 'KGS', 'KILOGRAM'].includes(unit)) return 'KG';
  if (['PC', 'PCS', 'PCE', 'PIECE', 'PIECES'].includes(unit)) return 'PCS';
  return unit;
};
const ceil = (value) => Math.ceil(value - Number.EPSILON * Math.abs(value) * 4);

export const hasPackingUnitMismatch = (item) => Boolean(unitKey(item.unit) && unitKey(item.prl_unit)
  && unitKey(item.unit) !== unitKey(item.prl_unit));

function estimateKanbanCards(item, monthlyQty, workingDays) {
  if (!item.kanban_active) return 0;
  const configured = positive(item.regular_kanban);
  if (monthlyQty === null) return Math.max(configured, positive(item.saved_cards));
  const lot = positive(item.lot_qty);
  if (!lot || !workingDays) return configured;
  const cardsPerHour = monthlyQty / workingDays / (positive(item.work_hours) || 24) / lot;
  const regular = ceil(cardsPerHour * (positive(item.cycle_x) || 1) * (positive(item.cycle_y) || 4));
  const safety = ceil(cardsPerHour * (positive(item.safety_hours) || 48));
  return Math.max(configured, regular + safety);
}

export function calculatePackingPlan(items, bomDemand, inventory, workingDays) {
  const assetsByType = new Map(inventory.map((row) => [row.packing_code, row]));
  const groups = new Map();
  const details = [];
  for (const item of items) {
    const directQty = positive(item.monthly_qty) || null;
    const bomQty = positive(bomDemand.get(item.code));
    const monthlyQty = directQty ?? (bomQty || null);
    const cards = estimateKanbanCards(item, hasPackingUnitMismatch(item) && directQty !== null ? null : monthlyQty, workingDays);
    if (!(monthlyQty > 0) && !(cards > 0)) continue;

    const capacity = positive(item.pack_qty);
    const cycle = positive(item.cycle_days);
    const lotQty = positive(item.lot_qty);
    const issues = [];
    if (!item.packing_code) issues.push('Tipe packing belum cocok');
    if (!capacity) issues.push('Qty per wadah kosong');
    if (monthlyQty > 0 && !cycle) issues.push('Siklus kembali belum diisi');
    const mismatch = directQty !== null && hasPackingUnitMismatch(item);
    if (mismatch) issues.push('Satuan PRL berbeda dari Master Item');
    if (cards > 0 && !lotQty) issues.push('Lot Kanban kosong');
    const prl = item.packing_code && monthlyQty > 0 && !mismatch && capacity && cycle && workingDays
      ? ceil(monthlyQty / workingDays * cycle / capacity) : null;
    const kanban = item.packing_code && cards > 0 && capacity && lotQty ? cards * ceil(lotQty / capacity) : null;
    const required = prl == null && kanban == null ? null : Math.max(prl ?? 0, kanban ?? 0);
    const row = {
      code: item.code, name: item.name, category: packingCategory(item.type, item.category_name),
      categoryCode: item.type, model: String(item.model ?? '').trim(), unit: item.unit, typePack: item.type_pack,
      packingCode: item.packing_code, monthlyQty, source: directQty !== null ? 'PRL' : bomQty ? 'BOM' : null,
      capacity: capacity || null, cards, prl, kanban, required, issues,
    };
    details.push(row);
    if (!item.packing_code) continue;

    const group = groups.get(item.packing_code) ?? {
      code: item.packing_code, name: item.packing_name, kind: item.packing_kind, cycle: cycle || null,
      itemCount: 0, incomplete: 0, prl: 0, kanban: 0, required: 0, computed: 0, andon: 0,
    };
    group.itemCount += 1;
    group.incomplete += Number(issues.length > 0);
    group.prl += prl ?? 0;
    group.kanban += kanban ?? 0;
    group.required += required ?? 0;
    group.computed += Number(required !== null);
    group.andon += Number(prl !== null && kanban !== null && prl > kanban);
    groups.set(group.code, group);
  }

  const pools = [...groups.values()].map((group) => {
    const stock = assetsByType.get(group.code);
    const good = Math.max(0, (stock?.good_count ?? 0) - (stock?.good_outside_count ?? 0));
    const ready = stock?.ready_count ?? 0;
    const dedicated = ['dolly', 'transfer_dolly'].includes(group.kind) && group.itemCount > 1;
    return {
      ...group, good, ready, filled: stock?.filled_internal_count ?? 0, outside: stock?.outside_count ?? 0,
      unchecked: stock?.unchecked_count ?? 0, dedicated,
      gap: group.computed ? Math.max(0, group.required - good) : null,
      spare: group.computed && !group.incomplete && !dedicated ? Math.max(0, Math.min(ready, good - group.required)) : null,
    };
  }).sort((a, b) => b.required - a.required || a.code.localeCompare(b.code));
  return { pools, details };
}
