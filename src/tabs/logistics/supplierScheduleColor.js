const customerPalette = [5, 167, 310, 52, 29, 127, 218, 272, 355, 192, 250, 95];
const customerHues = { "CUSTOMER:BTP": 25, "CUSTOMER:CII": 217 };
const supplierHues = { ADIKU: 2, ISTW: 266, TTI: 47 };

export function supplierScheduleColor(supplierId, supplierName) {
  const key = String(supplierId || supplierName || '').trim().toUpperCase();
  if (!key) return { accent: '#64748b', background: '#f1f5f9', text: '#334155' };
  let hash = 2166136261;
  for (const character of key) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x45d9f3b) >>> 0;
  const variation = (hash >>> 9) % 4;
  if (!key.startsWith('CUSTOMER:')) {
    const hue = supplierHues[key] ?? (hash % 3600) / 10;
    return {
      accent: `hsl(${hue}, 64%, ${35 + variation * 3}%)`,
      background: `hsl(${hue}, 65%, ${87 + variation}%)`,
      text: `hsl(${hue}, 50%, 15%)`,
    };
  }
  const hue = customerHues[key] ?? customerPalette[hash % customerPalette.length];
  return {
    accent: `hsl(${hue}, 84%, ${35 + variation * 3}%)`,
    background: `hsl(${hue}, 84%, ${78 + variation * 3}%)`,
    text: `hsl(${hue}, 85%, 13%)`,
  };
}
