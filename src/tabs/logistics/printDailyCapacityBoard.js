import { escapeHtml, openSchedulePrint } from './printWeeklyDockSchedule';
import { supplierScheduleColor } from './supplierScheduleColor';
import { andonPartyKey, scheduledTimeLabel } from './andonSchedule';

const minutes = (value) => {
  const [hour, minute] = String(value).slice(0, 5).split(':').map(Number);
  return hour * 60 + minute;
};
const clock = (minute) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
const dayLength = 86400000;
const timelineStyles = `
  .axis, .dock-row { display: grid; grid-template-columns: 30mm minmax(0, 1fr); }
  .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 2mm; margin: 2mm 0 4mm; font-size: 8pt; }
  .legend span { padding: 1mm 2mm; border-radius: 2px; }
  .axis { margin-top: 4mm; color: #526277; font-size: 7pt; }
  .ticks { height: 6mm; position: relative; }
  .tick { position: absolute; transform: translateX(-50%); white-space: nowrap; }
  .tick.first { transform: none; }
  .tick.last { transform: translateX(-100%); }
  .dock-row { break-inside: avoid; border: 1px solid #c8d4e1; margin-top: -1px; }
  .dock-label { display: grid; align-content: center; background: #f1f5f9; padding: 2mm; font-size: 8pt; overflow-wrap: anywhere; }
  .dock-track { position: relative; min-height: 12mm; border-left: 1px solid #c8d4e1; }
  .grid-line, .break-zone { position: absolute; top: 0; bottom: 0; }
  .grid-line { border-left: 1px solid #e2e8f0; }
  .break-zone, .legend-break { background: #fff0c8; }
  .booking-bar { position: absolute; border-radius: 2px; border-left: 2px solid; padding: 1mm; height: 8mm; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: 7.5pt; }
  .dock-empty { position: relative; padding: 3.5mm 2mm; color: #64748b; font-size: 8pt; }
  .details-title { margin: 5mm 0 2mm; font-size: 10pt; break-after: avoid; }
`;

export function openDailyCapacityPrint({ docks, appointments, shift, date, weekdayLabel, isToday, statusLabels, operationalNote, scheduleColors }) {
  const start = minutes(shift.start_time);
  const rawEnd = minutes(shift.end_time);
  const end = rawEnd + (shift.crosses_midnight || rawEnd <= start ? 1440 : 0);
  const percent = (value) => ((value - start) * 100 / (end - start)).toFixed(3);
  const activeDocks = docks.filter((dock) => dock.active !== false);
  const colorFor = (row) => {
    const color = scheduleColors?.get(andonPartyKey(row));
    return color ? { background: color.card, accent: color.bar, text: '#020617' }
      : supplierScheduleColor(row.customer_id ? `customer:${row.customer_id}` : row.supplier_id, row.supplier_name);
  };
  const windows = appointments.flatMap((row) => {
    if (!row.planned_start_time || !row.planned_end_time || ['CANCELLED', 'REJECTED'].includes(row.status)) return [];
    const offset = (Date.parse(String(row.planned_date).slice(0, 10)) - Date.parse(date)) / dayLength * 1440;
    const from = minutes(row.planned_start_time);
    const to = minutes(row.planned_end_time);
    const left = Math.max(start, from + offset);
    const right = Math.min(end, to + offset + (row.ends_next_day || to <= from ? 1440 : 0));
    return Number.isFinite(left) && right > left ? [{ row, left, right }] : [];
  });
  const ticks = [start];
  for (let hour = (Math.floor(start / 60) + 1) * 60; hour < end; hour += 60) {
    if (hour - start >= 30 && end - hour >= 30) ticks.push(hour);
  }
  ticks.push(end);

  const toShiftMinute = (time) => {
    const value = minutes(time);
    return end > 1440 && value < start ? value + 1440 : value;
  };
  const periods = shift.effective_breaks || shift.breaks || [];
  const breakZones = periods.map((period) => {
    const left = Math.max(start, toShiftMinute(period.start_time));
    let right = toShiftMinute(period.end_time);
    if (right <= toShiftMinute(period.start_time)) right += 1440;
    right = Math.min(end, right);
    return right > left ? `<div class="break-zone" style="left:${percent(left)}%;right:${100 - Number(percent(right))}%"></div>` : '';
  }).join('');

  const details = [];
  const tracks = activeDocks.map((dock) => {
    const windowsForDock = windows.filter(({ row }) => String(row.dock_id) === String(dock.id)).sort((a, b) => a.left - b.left);
    const laneEnds = [];
    const bars = windowsForDock.map(({ row, left, right }) => {
      const freeLane = laneEnds.findIndex((laneEnd) => left >= laneEnd);
      const lane = freeLane === -1 ? laneEnds.length : freeLane;
      laneEnds[lane] = right;
      const number = details.push({ dock, row });
      const color = colorFor(row);
      return `<div class="booking-bar" style="left:${percent(left)}%;right:${100 - Number(percent(right))}%;top:${2 + lane * 9}mm;background:${color.background};color:${color.text};border-color:${color.accent}"><b>${number}</b> ${escapeHtml(row.customer_id || row.supplier_id || row.supplier_name || row.appointment_number)}</div>`;
    }).join('');
    return `<div class="dock-row"><div class="dock-label"><strong>Dock ${escapeHtml(dock.dock_number)}</strong>${escapeHtml(dock.name)}</div>
      <div class="dock-track" style="height:${Math.max(12, 4 + laneEnds.length * 9)}mm">
        ${ticks.slice(1, -1).map((tick) => `<div class="grid-line" style="left:${percent(tick)}%"></div>`).join('')}
        ${breakZones}${bars || '<div class="dock-empty">Belum ada kegiatan terjadwal</div>'}
      </div></div>`;
  }).join('');

  const suppliers = new Map(details.filter(({ row }) => row.supplier_name).map(({ row }) => [row.customer_id ? `customer:${row.customer_id}` : row.supplier_id || row.supplier_name, row]));
  const legend = [true, false].map((customer) => {
    const parties = [...suppliers.values()].filter((row) => Boolean(row.customer_id) === customer);
    if (!parties.length) return '';
    const labels = parties.map((row) => {
      const color = colorFor(row);
      return `<span style="background:${color.background};color:${color.text};border-left:2px solid ${color.accent}">${escapeHtml(row.customer_id || row.supplier_id || row.supplier_name)}</span>`;
    }).join('');
    return `<div class="legend"><strong>${customer ? 'Customer' : 'Supplier'}</strong>${labels}</div>`;
  }).join('');
  const chart = `${legend}<div class="legend"><span>↑ Loading</span><span>↓ Unloading</span><span class="legend-break">Istirahat</span></div>
    <div class="axis"><strong>Dock / WIB</strong><div class="ticks">${ticks.map((tick, index) => `<span class="tick ${index === 0 ? 'first' : index === ticks.length - 1 ? 'last' : ''}" style="left:${percent(tick)}%">${clock(tick)}</span>`).join('')}</div></div>
    ${tracks || '<p>Belum ada dock aktif.</p>'}`;
  const table = details.length ? `<h2 class="details-title">Rincian kegiatan</h2><table>
    <colgroup><col style="width:5%"><col style="width:9%"><col style="width:15%"><col style="width:28%"><col style="width:12%"><col style="width:6%"><col style="width:10%"><col style="width:15%"></colgroup>
    <thead><tr><th>No.</th><th>Dock</th><th>Jam WIB</th><th>Customer / Supplier</th><th>Aktivitas</th><th>Rit</th><th>Status</th><th>Appointment</th></tr></thead>
    <tbody>${details.map(({ dock, row }, index) => `<tr>
      <td>${index + 1}</td><td>${escapeHtml(dock.dock_number)}</td>
      <td>${escapeHtml(scheduledTimeLabel(row) || '-')}</td>
      <td>${escapeHtml([row.customer_id || row.supplier_id, row.supplier_name].filter(Boolean).join(' · ') || '-')}</td><td>${row.activity_type === 'loading' ? 'Loading' : 'Unloading'}</td>
      <td>${escapeHtml(row.rit || '-')}</td><td>${escapeHtml(statusLabels[row.status]?.[0] || row.status)}</td><td>${escapeHtml(row.appointment_number || '-')}</td></tr>`).join('')}</tbody>
  </table>` : '';

  return openSchedulePrint({
    title: 'Visual Capacity Board',
    filename: `Visual Capacity Board - ${weekdayLabel} - ${shift.name}`,
    metadata: [['Hari jadwal', isToday ? `${weekdayLabel} · Hari ini` : weekdayLabel], ['Shift · WIB', `${shift.name} (${clock(start)}-${clock(end)})`],
      ['Cakupan', `${activeDocks.length} dock aktif · ${details.length} kegiatan terjadwal`]],
    breaks: periods.map((period) => `<span>${escapeHtml(period.label)} ${clock(minutes(period.start_time))}-${clock(minutes(period.end_time))}</span>`).join(''),
    content: (operationalNote ? `<p>${escapeHtml(operationalNote)}</p>` : '') + chart + table,
    footer: 'Jadwal bongkar-muat · Waktu dalam WIB.',
    styles: timelineStyles,
  });
}
