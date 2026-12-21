const roundUp = (value) => {
  const nearest = Math.round(value);
  return Math.abs(value - nearest) <= Number.EPSILON * Math.max(1, Math.abs(value)) * 4
    ? nearest
    : Math.ceil(value);
};

export function calculatePackingDemand(rows, reserve, available) {
  if (rows.length === 0 || reserve === '' || !Number.isSafeInteger(Number(reserve)) || Number(reserve) < 0) return null;
  let circulating = 0;
  for (const row of rows) {
    const daily = Number(row.daily);
    const capacity = Number(row.capacity);
    const days = Number(row.days);
    if (row.daily === '' || ![daily, capacity, days].every(Number.isFinite)
      || daily < 0 || capacity <= 0 || days <= 0) return null;
    circulating += roundUp(roundUp(daily / capacity) * days);
  }
  const required = circulating + Number(reserve);
  if (!Number.isSafeInteger(required)) return null;
  return { circulating, required, gap: Math.max(0, required - available) };
}
