export function packingCategory(code, name) {
  const tokens = String(`${code ?? ''} ${name ?? ''}`).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (/\b(?:indirect|issp|consumables?)\b/.test(tokens)) return 'Indirect';
  if (/\b(?:rm|raw|bahan baku)\b/.test(tokens)) return 'Raw Material';
  if (/\b(?:fg|finish|finished|finishgood|finishedgoods|barang jadi)\b/.test(tokens)) return 'Finishgood';
  if (/\b(?:cp|child|childpart|childparts|component|komponen)\b/.test(tokens)) return 'Childpart';
  return 'Lainnya';
}
