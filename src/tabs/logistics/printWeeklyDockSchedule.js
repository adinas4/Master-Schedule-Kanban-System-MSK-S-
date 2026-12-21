import letterheadLogo from '../../assets/kop-mrp.png?inline';
import { supplierScheduleColor } from './supplierScheduleColor';

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
export const dateLabel = (value, weekday = false) => new Intl.DateTimeFormat('id-ID', {
  timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', ...(weekday ? { weekday: 'long' } : {}),
}).format(new Date(`${value}T00:00:00Z`));
const time = (value) => String(value || '').slice(0, 5);

export function openWeeklyDockPrint({ data, dock, shift, statusLabels }) {
  const firstDay = data.days[0].date;
  const lastDay = data.days.at(-1).date;
  const period = `${dateLabel(firstDay)} - ${dateLabel(lastDay)}`;
  const breaks = data.breaks.map((item) => `<span>${escapeHtml(item.label)} ${escapeHtml(time(item.start_time))}-${escapeHtml(time(item.end_time))}</span>`).join('');
  const rows = data.days.map((day) => {
    const reservations = data.reservations.filter((row) => (row.shiftDate || row.date) === day.date);
    const dayName = escapeHtml(dateLabel(day.date, true));
    if (!reservations.length) {
      return `<tr><th scope="row">${dayName}</th><td colspan="6" class="empty">${day.workingDay ? 'Belum ada kegiatan terjadwal' : 'Jadwal khusus'}</td></tr>`;
    }
    return reservations.map((row, index) => {
      const datesDiffer = row.date !== day.date;
      const hours = `${time(row.startTime)}-${time(row.endTime)}${row.endsNextDay ? ' (+1 hari)' : ''}`;
      const color = supplierScheduleColor(row.customerId ? `customer:${row.customerId}` : row.supplierId, row.supplierName);
      return `<tr${index === 0 ? ' class="day-start"' : ''}>
        <th scope="row">${dayName}</th>
        <td>${escapeHtml(hours)}${datesDiffer ? `<small>Mulai ${escapeHtml(dateLabel(row.date))}</small>` : ''}</td>
        <td style="border-left:2px solid ${color.accent};background:${color.background};color:${color.text}">${escapeHtml(row.supplierName || 'Slot terisi')}</td>
        <td>${row.activityType === 'loading' ? 'Loading' : row.activityType === 'unloading' ? 'Unloading' : '-'}</td>
        <td>${escapeHtml(row.rit || '-')}</td>
        <td>${escapeHtml(statusLabels[row.status] || (row.recurring ? 'Jadwal rutin' : '-'))}</td>
        <td>${escapeHtml(row.appointmentNumber || '-')}</td>
      </tr>`;
    }).join('');
  }).join('');

  return openSchedulePrint({
    title: 'Jadwal Dock Mingguan',
    filename: `Jadwal Dock Mingguan - ${dock.name} - ${firstDay}`,
    metadata: [['Periode', period], ['Dock', dock.name], ['Shift · WIB', `${shift.name} (${time(shift.start_time)}-${time(shift.end_time)})`]],
    breaks,
    content: `<table>
      <colgroup><col style="width:19%"><col style="width:13%"><col style="width:26%"><col style="width:11%"><col style="width:5%"><col style="width:12%"><col style="width:14%"></colgroup>
      <thead><tr><th>Hari / Tanggal</th><th>Jam WIB</th><th>Customer / Supplier</th><th>Aktivitas</th><th>Rit</th><th>Status</th><th>Appointment</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`,
    footer: `Waktu menggunakan WIB · Buffer antarkendaraan ${data.bufferMinutes} menit.`,
  });
}

export function openSchedulePrint({ title, filename, metadata, breaks, content, styles = '', footer }) {
  const preview = window.open('', '_blank', 'popup,width=1120,height=780');
  if (!preview) return false;
  preview.opener = null;
  preview.document.open();
  preview.document.write(`<!doctype html>
<html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(filename)}</title>
<style>
  @page { size: A4 landscape; margin: 11mm; }
  * { box-sizing: border-box; }
  body { margin: 0; color: #14243a; background: #edf1f6; font: 10pt Arial, sans-serif; }
  .toolbar { display: flex; gap: 8px; padding: 12px; justify-content: center; align-items: center; }
  button { border: 1px solid #465a74; border-radius: 5px; padding: 8px 12px; background: white; color: #14243a; cursor: pointer; }
  button.primary { background: #163351; color: white; }
  main { background: white; max-width: 275mm; margin: 0 auto 16px; padding: 11mm; }
  header { display: flex; gap: 5mm; align-items: center; padding: 0 0 4mm; border-bottom: 2px solid #163351; break-inside: avoid; }
  header img { width: 23mm; height: 16mm; object-fit: contain; flex: none; }
  .company { font-size: 15pt; font-weight: 800; letter-spacing: .3pt; margin-bottom: 1mm; }
  .department { font-size: 8pt; font-weight: bold; line-height: 1.4; }
  h1 { margin: 4mm 0 2mm; font-size: 17pt; }
  .metadata { margin: 0 0 3mm; display: grid; grid-template-columns: 1.45fr 1fr 1fr; gap: 2mm 4mm; break-inside: avoid; }
  .metadata > div { background: #f1f5f9; padding: 2mm 3mm; overflow-wrap: anywhere; }
  .metadata dt { font-size: 8pt; margin-bottom: 1mm; }
  .metadata dd { margin: 0; font-weight: bold; }
  .breaks { display: flex; gap: 2mm; align-items: baseline; flex-wrap: wrap; margin: 0 0 3mm; font-size: 8pt; }
  .breaks span { padding: 1mm 2mm; background: #fff2cf; border: 1px solid #f1dc9e; border-radius: 2px; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.5pt; }
  thead { display: table-header-group; }
  th, td { border: 1px solid #bbc9d9; text-align: left; padding: 1.8mm 2mm; vertical-align: top; overflow-wrap: anywhere; }
  thead th { background: #163351; color: white; }
  tbody th { font-weight: 600; background: #f4f7fa; }
  tr { break-inside: avoid; }
  .day-start th, .day-start td { border-top-color: #748ba6; }
  small { display: block; margin-top: 1mm; }
  .empty { color: #526277; }
  footer { margin-top: 3mm; color: #526277; font-size: 8pt; }
  @media print {
    body { background: white; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    main { max-width: none; margin: 0; padding: 0; }
    .toolbar { display: none; }
  }
  ${styles}
</style></head><body>
<div class="toolbar"><button class="primary" id="print-schedule" type="button">Cetak / Simpan PDF</button><button id="close-preview" type="button">Tutup</button></div>
<main>
  <header>
    <img id="letterhead-logo" src="${escapeHtml(letterheadLogo)}" alt="Logo PT Matra Roda Piranti">
    <div><div class="company">PT. MATRA RODA PIRANTI</div>
    <div class="department">PRODUCTION CONTROL DEPARTMENT<br>PART PROCUREMENT &amp; LOGISTIC DEPARTMENT</div></div>
  </header>
  <h1>${escapeHtml(title)}</h1>
  <dl class="metadata">
    ${metadata.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('')}
  </dl>
  <div class="breaks"><strong>Jam istirahat</strong>${breaks || '<span>Tanpa break</span>'}</div>
  ${content}
  <footer>${escapeHtml(footer)}</footer>
</main></body></html>`);
  preview.document.close();
  preview.document.getElementById('print-schedule').addEventListener('click', async () => {
    await preview.document.getElementById('letterhead-logo')?.decode().catch(() => {});
    preview.print();
  });
  preview.document.getElementById('close-preview').addEventListener('click', () => preview.close());
  return true;
}
