const packingTypes = new Set(['box', 'carton', 'bundle', 'dolly', 'transfer_dolly', 'pallet', 'rack', 'other']);
const dollyTypes = new Set(['dolly', 'transfer_dolly']);
const numericFields = [
  'outerLengthMm', 'outerWidthMm', 'outerHeightMm',
  'innerLengthMm', 'innerWidthMm', 'innerHeightMm',
  'tareKg', 'maxLoadKg', 'boxesPerDolly',
];

export function normalizePackingSpecifications(value) {
  const invalid = (message) => {
    throw Object.assign(new Error(message), { statusCode: 400 });
  };
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    invalid('Spesifikasi packing tidak valid.');
  }

  const specification = {};
  if (value.type != null && value.type !== '') {
    if (!packingTypes.has(value.type)) invalid('Jenis wadah tidak valid.');
    specification.type = value.type;
  }
  for (const field of numericFields) {
    const raw = value[field];
    if (raw == null || (typeof raw === 'string' && raw.trim() === '')) continue;
    if (typeof raw !== 'number' && typeof raw !== 'string') invalid('Nilai spesifikasi harus berupa angka.');
    const number = Number(raw);
    if (!Number.isFinite(number) || number < 0 || (number === 0 && field !== 'tareKg')) {
      invalid('Ukuran, batas muatan, dan kapasitas harus lebih dari nol. Berat kosong boleh nol.');
    }
    if (field === 'boxesPerDolly' && (!Number.isSafeInteger(number) || !dollyTypes.has(specification.type))) {
      invalid('Kapasitas box atau dus harus berupa bilangan bulat dan hanya berlaku untuk Dolly atau Dolly Transfer.');
    }
    specification[field] = number;
  }

  for (const axis of ['Length', 'Width', 'Height']) {
    if (specification[`inner${axis}Mm`] > specification[`outer${axis}Mm`]) {
      invalid('Ukuran dalam tidak boleh lebih besar dari ukuran luar.');
    }
  }
  return specification;
}
