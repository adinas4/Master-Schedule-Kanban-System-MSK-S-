export const standardLocationTypes = ['Production Line', 'Work Center', 'Warehouse'];

export function getStandardLocationType(value) {
  const raw = String(value || '').trim();
  if (/^production\s*line\b|^line$/i.test(raw)) return 'Production Line';
  if (/^work\s*center\b|^machine\b/i.test(raw)) return 'Work Center';
  if (/^warehouse$/i.test(raw)) return 'Warehouse';
  return '';
}

export const isLegacyLocation = (location) => /^LOC-XLSX-/i.test(String(location?.id || ''));

export function formatMasterLocationLabel(location) {
  if (!location) return '';
  const code = String(location.id || location.code || '').trim();
  const area = String(location.area_name || location.area_id || location.areaId || '').trim();
  const process = String(location.process_label || location.fifo_lane || location.fifoLane || '').trim();
  return [...new Set([code, area, process].filter(Boolean))].join(' · ');
}
