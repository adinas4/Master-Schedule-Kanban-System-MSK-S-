const axes = ['Length', 'Width', 'Height'];
const positive = (value) => Number.isFinite(Number(value)) && Number(value) > 0;
const product = (values) => values.reduce((total, value) => total * value, 1);
const floorFit = (value) => Math.floor(value + Number.EPSILON * value * 4);
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });

export function formatPackingSize(size) {
  return size.every(Boolean) ? `${size.map((value) => number.format(value)).join(' × ')} mm` : 'Belum lengkap';
}

export function packingDimensions(specifications, prefix) {
  return axes.map((axis) => {
    const value = specifications?.[`${prefix}${axis}Mm`];
    return positive(value) ? Number(value) : null;
  });
}

export function withMeasuredPacking(packings, kind, measured) {
  if (!measured) return packings;
  const master = packings.find((row) => row.code === measured.code);
  const spec = master?.specifications ?? {};
  if (!master || (spec.type && spec.type !== kind)) throw new Error('Jenis wadah hasil ukur tidak sesuai dengan Master Packing.');
  if (!Array.isArray(measured.size) || measured.size.length !== 3 || !measured.size.every(positive) || !positive(measured.maxLoad)) {
    throw new Error('Lengkapi ukuran dalam dan batas muatan wadah.');
  }
  const outer = packingDimensions(spec, 'outer');
  if (measured.size.some((value, index) => outer[index] && value > outer[index])) {
    throw new Error('Ukuran dalam hasil ukur melebihi ukuran luar di Master Packing.');
  }
  if (positive(spec.maxLoadKg) && measured.maxLoad > Number(spec.maxLoadKg)) {
    throw new Error('Batas muatan hasil ukur melebihi batas di Master Packing.');
  }
  return packings.map((row) => row.code === measured.code ? {
    ...row, specifications: {
      ...spec, type: kind, innerLengthMm: measured.size[0], innerWidthMm: measured.size[1], innerHeightMm: measured.size[2], maxLoadKg: measured.maxLoad,
    },
  } : row);
}

export function packingQuantityUnit(unit) {
  const value = String(unit ?? '').trim().toUpperCase();
  if (['KG', 'KGS', 'KGM', 'KILOGRAM'].includes(value)) return 'kg';
  if (['PC', 'PCS', 'PCE', 'PIECES', 'PIECE', 'EA', 'UNIT', 'SET', 'SETS'].includes(value)) return value === 'SET' || value === 'SETS' ? 'set' : 'pcs';
  return null;
}

function proposedGrid(dimensions, pieces, clearance, layers) {
  let best;
  for (let z = 1; z <= Math.min(pieces, layers); z += 1) {
    const perLayer = Math.ceil(pieces / z);
    for (let x = 1; x <= Math.ceil(Math.sqrt(perLayer)); x += 1) {
      const y = Math.ceil(perLayer / x);
      for (const [a, b] of [[x, y], [y, x]]) {
        const size = [a, b, z].map((count, axis) => Math.ceil(count * dimensions[axis] + 2 * clearance));
        const volume = product(size);
        if (!best || volume < best.volume || (volume === best.volume && Math.max(...size) < Math.max(...best.size))) {
          best = { volume, size, grid: [a, b, z] };
        }
      }
    }
  }
  return best;
}

export function calculatePackingFit(packings, { size, weight, clearance, layers, rotate, target, payload, kind, unit }) {
  if (!unit || size.length !== 3 || !size.every(positive) || !positive(weight) || !Number.isInteger(layers) || layers < 1 || layers > 100
    || !Number.isFinite(clearance) || clearance < 0) return [];
  const [l, w, h] = size;
  const orientations = [[l, w, h], [w, l, h]];
  if (rotate) orientations.push([l, h, w], [h, l, w], [w, h, l], [h, w, l]);
  const ratio = unit === 'kg' ? target / weight : target;
  const targetPieces = target > 0 ? Math.ceil(ratio - Number.EPSILON * ratio * 4) : 0;
  const withQty = (row, pieces) => ({
    ...row, pieces, qty: unit === 'kg' ? pieces * weight : pieces, kg: pieces * weight,
    meetsTarget: !(target > 0) || (unit === 'kg' ? pieces * weight >= target - 1e-9 : pieces >= target),
  });
  const matches = [];
  for (const packing of packings) {
    if (packing.specifications?.type !== kind) continue;
    const inner = packingDimensions(packing.specifications, 'inner');
    const maxLoad = Number(packing.specifications?.maxLoadKg);
    if (!inner.every(positive) || !positive(maxLoad)) continue;
    const usable = inner.map((value) => Math.max(0, value - 2 * clearance));
    let best;
    for (const orientation of orientations) {
      const grid = orientation.map((value, index) => floorFit(usable[index] / value));
      grid[2] = Math.min(grid[2], layers);
      const pieces = Math.min(product(grid), floorFit(maxLoad / weight));
      if (pieces > 0 && Number.isSafeInteger(pieces) && (!best || pieces > best.pieces)) {
        best = withQty({
          code: packing.code, name: packing.name, size: inner, grid, orientation, maxLoad, proposed: false,
        }, pieces);
      }
    }
    if (best) matches.push(best);
  }
  if (targetPieces > 0 && targetPieces <= 10000 && positive(payload) &&
    ['box', 'carton'].includes(kind) && !matches.some((row) => row.meetsTarget)) {
    const pieces = Math.min(targetPieces, floorFit(payload / weight));
    if (pieces > 0) {
      const grid = proposedGrid(size, pieces, clearance, layers);
      matches.push(withQty({
        code: null, name: 'Ukuran usulan', size: grid.size, grid: grid.grid, orientation: size, maxLoad: payload, proposed: true,
      }, pieces));
    }
  }
  return matches.sort((a, b) => Number(b.meetsTarget) - Number(a.meetsTarget)
    || (a.meetsTarget && target > 0 ? product(a.size) - product(b.size) : b.qty - a.qty)
    || Number(a.proposed) - Number(b.proposed));
}
