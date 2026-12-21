import { calculatePackingFit, packingDimensions, packingQuantityUnit, withMeasuredPacking } from './packing-fit.js';
import { packingCategory } from './packing-categories.js';

export const packingProposalSchema = `
  create table if not exists packing_standard_proposals (
    id integer generated always as identity primary key,
    item_code text not null,
    item_name text not null,
    model text,
    category text not null,
    previous_packing text,
    previous_qty numeric,
    proposed_packing text,
    proposed_name text not null,
    proposed_qty numeric not null check (proposed_qty > 0),
    unit text not null,
    fit jsonb not null,
    reason text,
    status text not null default 'pending' check (status in ('pending','verified','rejected')),
    created_by integer references users(id) on delete set null,
    created_at timestamptz not null default now(),
    reviewed_by integer references users(id) on delete set null,
    reviewed_at timestamptz,
    review_note text
  );
  create unique index if not exists packing_standard_proposals_pending_item
    on packing_standard_proposals (item_code) where status = 'pending';
  create table if not exists packing_standard_trials (
    id integer generated always as identity primary key,
    proposal_id integer not null references packing_standard_proposals(id),
    packing_code text not null,
    size_mm jsonb not null,
    actual_qty numeric not null check (actual_qty > 0),
    loaded_kg numeric not null check (loaded_kg > 0),
    result text not null check (result in ('pass','fail')),
    note text,
    photo bytea,
    created_by integer references users(id) on delete set null,
    created_at timestamptz not null default now()
  );
  create index if not exists packing_standard_trials_proposal_idx on packing_standard_trials (proposal_id, id desc);
  alter table packing_standard_proposals
    add column if not exists reviewed_trial_id integer references packing_standard_trials(id),
    add column if not exists applied_trial_id integer references packing_standard_trials(id),
    add column if not exists applied_by integer references users(id) on delete set null,
    add column if not exists applied_at timestamptz,
    add column if not exists effective_date date;
`;

const reject = (statusCode, message) => { throw Object.assign(new Error(message), { statusCode }); };
const dimensionsValid = (size) => Array.isArray(size) && size.length === 3 && size.every((value) => bounded(value, 0.001, 100000));
const bounded = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const kinds = new Set(['box', 'carton', 'pallet', 'rack', 'dolly', 'transfer_dolly', 'bundle']);

export function validateProposalInput(body) {
  const { itemCode, inputs, measured, choice, reason } = body ?? {};
  if (typeof itemCode !== 'string' || !itemCode.trim() || itemCode.length > 200 ||
    !inputs || !dimensionsValid(inputs.size) || !bounded(inputs.weight, 0.001, 100000) ||
    !bounded(inputs.target, 0, 100000) || !bounded(inputs.payload, 0, 100000) ||
    !bounded(inputs.clearance, 0, 1000) || !Number.isInteger(inputs.layers) || inputs.layers < 1 || inputs.layers > 100 ||
    typeof inputs.rotate !== 'boolean' || !kinds.has(inputs.kind) || !['kg', 'pcs', 'set'].includes(inputs.unit) ||
    !choice || (choice.code !== null && (typeof choice.code !== 'string' || !choice.code.trim())) ||
    !dimensionsValid(choice.size) || !Number.isFinite(choice.qty) || choice.qty <= 0 ||
    (measured != null && (typeof measured.code !== 'string' || !measured.code.trim() ||
      !dimensionsValid(measured.size) || !bounded(measured.maxLoad, 0.001, 100000))) ||
    (reason != null && (typeof reason !== 'string' || reason.length > 800))) {
    reject(400, 'Ukuran, isi, atau alasan pengajuan tidak valid.');
  }
  return { itemCode: itemCode.trim(), inputs, measured, choice, reason: reason?.trim() || null };
}

export async function submitPackingProposal(client, body, userId) {
  const { itemCode, inputs, measured, choice, reason } = validateProposalInput(body);
  const { rows: [item] } = await client.query(`
    select i.code, i.name, i.model, i.type, i.unit, i.type_pack, i.pack_qty, c.name as category_name
    from items i left join master_categories c on c.code = i.type
    where i.code = $1 and lower(coalesce(i.item_status, 'active')) = 'active' and i.code not ilike 'TEST-%'
    for share of i
  `, [itemCode]);
  if (!item) reject(404, 'Part aktif tidak ditemukan.');
  const category = packingCategory(item.type, item.category_name);
  if (category === 'Finishgood') reject(403, 'Pengajuan ini tersedia untuk part selain Finishgood.');
  if (packingQuantityUnit(item.unit) !== inputs.unit) reject(400, 'Satuan usulan harus sesuai dengan Master Item.');
  const { rows: packings } = await client.query('select code, name, specifications from master_packings order by name, code');
  let available;
  try {
    available = withMeasuredPacking(packings, inputs.kind, measured);
  } catch (error) {
    reject(400, error.message);
  }
  const fit = calculatePackingFit(available, inputs).find((row) => row.code === choice.code);
  if (!fit || fit.qty !== choice.qty || fit.size.some((value, index) => value !== choice.size[index])) {
    reject(409, 'Opsi packing berubah. Hitung ulang sebelum mengajukan.');
  }
  const snapshot = {
    measurements: { size: inputs.size, weight: inputs.weight, clearance: inputs.clearance, layers: inputs.layers, rotate: inputs.rotate },
    packing: { kind: inputs.kind, size: fit.size, grid: fit.grid, orientation: fit.orientation, pieces: fit.pieces, load: fit.kg, limit: fit.maxLoad },
  };
  const { rows: [proposal] } = await client.query(`
    insert into packing_standard_proposals
      (item_code, item_name, model, category, previous_packing, previous_qty, proposed_packing,
       proposed_name, proposed_qty, unit, fit, reason, created_by)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13)
    returning id, status
  `, [item.code, item.name, item.model, category, item.type_pack, item.pack_qty, fit.code, fit.name,
    fit.qty, inputs.unit, JSON.stringify(snapshot), reason, userId]);
  return proposal;
}

const lockProposal = async (client, id) => {
  const { rows: [proposal] } = await client.query('select * from packing_standard_proposals where id=$1 for update', [id]);
  if (!proposal) reject(404, 'Pengajuan tidak ditemukan.');
  return proposal;
};

const latestTrial = async (client, id) => {
  const { rows: [trial] } = await client.query(`
    select id, packing_code, size_mm, actual_qty, loaded_kg, result
    from packing_standard_trials where proposal_id=$1 order by id desc limit 1
  `, [id]);
  return trial;
};

async function checkTrialPacking(client, proposal, { packingCode, size, loadedKg }, requireComplete = false) {
  const { rows: [packing] } = await client.query(
    'select code, specifications from master_packings where code=$1 for share', [packingCode],
  );
  if (!packing) reject(400, 'Pilih wadah terdaftar di Master Packing.');
  if (proposal.proposed_packing && proposal.proposed_packing !== packingCode) reject(400, 'Wadah uji harus sesuai tipe yang diajukan.');
  const spec = packing.specifications ?? {};
  if (spec.type && spec.type !== proposal.fit.packing.kind) reject(400, 'Jenis wadah berbeda dari usulan.');
  const inner = packingDimensions(spec, 'inner');
  const outer = packingDimensions(spec, 'outer');
  if (requireComplete && (!spec.type || !inner.every(Boolean) || !(Number(spec.maxLoadKg) > 0))) {
    reject(409, 'Lengkapi jenis, ukuran dalam, dan batas muatan wadah di Master Packing sebelum mengaktifkan standar.');
  }
  if (size.some((value, index) => (inner[index] ?? outer[index]) > 0 && value > (inner[index] ?? outer[index]))) {
    reject(409, 'Ukuran dalam hasil uji melebihi spesifikasi wadah di Master Packing.');
  }
  if (loadedKg > proposal.fit.packing.limit + 1e-9 || (Number(spec.maxLoadKg) > 0 && loadedKg > Number(spec.maxLoadKg) + 1e-9)) {
    reject(409, 'Berat isi melebihi batas muatan usulan atau Master Packing.');
  }
}

export async function savePackingTrial(client, id, body, photo, userId) {
  const { packingCode, size, actualQty, loadedKg, result, note } = body ?? {};
  if (typeof packingCode !== 'string' || !packingCode.trim() || !dimensionsValid(size) || !bounded(actualQty, 0.001, 100000)
    || !bounded(loadedKg, 0.001, 100000) || !['pass', 'fail'].includes(result)
    || (note != null && (typeof note !== 'string' || note.length > 800))) reject(400, 'Isi data hasil uji muat dengan lengkap.');
  if (result === 'pass' && !photo) reject(400, 'Unggah foto susunan untuk hasil uji lulus.');
  const proposal = await lockProposal(client, id);
  if (proposal.applied_at || proposal.status === 'rejected') reject(409, 'Pengajuan ini sudah ditutup.');
  if ((proposal.unit !== 'kg' && !Number.isInteger(actualQty)) || Number(actualQty.toFixed(3)) !== actualQty) {
    reject(400, 'Isi aktual harus dalam unit utuh, atau maksimal 3 desimal untuk kg.');
  }
  if (result === 'pass') {
    if (actualQty > Number(proposal.proposed_qty) + 1e-9) reject(409, 'Isi aktual melebihi isi usulan. Buat usulan baru untuk kapasitas yang lebih tinggi.');
    if (proposal.unit === 'kg' && Math.abs(actualQty - loadedKg) > 0.0005) {
      reject(400, 'Untuk satuan kg, isi aktual harus sama dengan berat isi bersih.');
    }
    await checkTrialPacking(client, proposal, { packingCode: packingCode.trim(), size, loadedKg });
  } else {
    const { rowCount } = await client.query('select code from master_packings where code=$1', [packingCode.trim()]);
    if (!rowCount) reject(400, 'Pilih wadah terdaftar di Master Packing.');
  }
  const { rows: [trial] } = await client.query(`
    insert into packing_standard_trials (proposal_id, packing_code, size_mm, actual_qty, loaded_kg, result, note, photo, created_by)
    values ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,$9) returning id
  `, [id, packingCode.trim(), JSON.stringify(size), actualQty, loadedKg, result, note?.trim() || null, photo, userId]);
  return trial;
}

export async function reviewPackingStandard(client, { id, status, note, trialId, userId }) {
  const proposal = await lockProposal(client, id);
  if (proposal.applied_at || proposal.status === 'rejected') reject(409, 'Pengajuan ini sudah ditutup.');
  const trial = await latestTrial(client, id);
  if (status === 'verified' && (!trial || trial.result !== 'pass' || trial.id !== trialId)) {
    reject(409, 'Buka hasil uji terbaru yang berstatus lulus sebelum menyetujui.');
  }
  await client.query(`
    update packing_standard_proposals set status=$2, review_note=$3, reviewed_by=$4, reviewed_trial_id=$5, reviewed_at=now() where id=$1
  `, [id, status, note, userId, status === 'verified' ? trial.id : null]);
}

export async function applyPackingStandard(client, { id, trialId, userId }) {
  const proposal = await lockProposal(client, id);
  if (proposal.applied_at && proposal.applied_trial_id === trialId) return { effective_date: proposal.effective_date };
  const trial = await latestTrial(client, id);
  if (proposal.status !== 'verified' || !trial || trial.result !== 'pass' || trial.id !== trialId || trial.id !== proposal.reviewed_trial_id) {
    reject(409, 'Setujui hasil uji terbaru sebelum mengaktifkan standar.');
  }
  const { rows: [item] } = await client.query(`
    select i.type, i.unit, i.type_pack, i.pack_qty, c.name as category_name
    from items i left join master_categories c on c.code=i.type
    where i.code=$1 and lower(coalesce(i.item_status,'active'))='active' for update of i
  `, [proposal.item_code]);
  if (!item || packingCategory(item.type, item.category_name) === 'Finishgood' || packingQuantityUnit(item.unit) !== proposal.unit) {
    reject(409, 'Kategori atau satuan Master Item berubah. Periksa kembali standar part.');
  }
  if ((item.type_pack || '') !== (proposal.previous_packing || '') || Number(item.pack_qty) !== Number(proposal.previous_qty)) {
    reject(409, 'Standar Master Item sudah berubah sejak diajukan. Buat pengajuan berdasarkan standar terbaru.');
  }
  await checkTrialPacking(client, proposal, { packingCode: trial.packing_code, size: trial.size_mm, loadedKg: Number(trial.loaded_kg) }, true);
  await client.query('update items set type_pack=$2, pack_qty=$3 where code=$1', [proposal.item_code, trial.packing_code, trial.actual_qty]);
  const { rows: [result] } = await client.query(`
    update packing_standard_proposals set applied_by=$2, applied_trial_id=$3, applied_at=now(),
      effective_date=(now() at time zone 'Asia/Jakarta')::date where id=$1 returning effective_date
  `, [id, userId, trial.id]);
  return result;
}
