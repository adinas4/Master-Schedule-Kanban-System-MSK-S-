import { getPrlFluctuation } from './prlFluctuation.js';

const numberFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const red = [185, 28, 28];
const ink = [15, 23, 42];
const slate = [71, 85, 105];
const monthOffsets = ['N-1', 'N', 'N+1', 'N+2', 'N+3'];
const numericColumns = new Set([3, 4, 5, 8, 9, 10, 11, 12, 13, 14, 15, 16]);

export const formatPrlAmount = (value) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return '–';
  const magnitude = numberFormat.format(Math.abs(number));
  if (magnitude === '0') return '–';
  return number < 0 ? `(${magnitude})` : magnitude;
};

const loadLogo = (url) => {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = url;
  });
};

const dateLabel = (value) => {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' }).format(date)
    : '–';
};

const drawHeader = (pdf, report, logo, margin, width) => {
  if (logo) {
    const scale = Math.min(52 / logo.naturalWidth, 32 / logo.naturalHeight);
    pdf.addImage(logo, 'PNG', margin, 21, logo.naturalWidth * scale, logo.naturalHeight * scale);
  }
  const left = margin + (logo ? 60 : 0);
  const right = width - margin;
  pdf.setTextColor(...ink);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text('PT. MATRA RODA PIRANTI', left, 29);
  pdf.text('PART REQUIREMENT LIST', right, 29, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.6);
  pdf.setTextColor(...slate);
  pdf.text('Production Control Department', left, 42);
  pdf.text('Part Procurement & Logistic Department', left, 53);
  pdf.text('Forecast Order', right, 42, { align: 'right' });
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...ink);
  pdf.text(report.documentNumber, right, 53, { align: 'right', maxWidth: 330 });
  pdf.setDrawColor(203, 213, 225);
  pdf.line(margin, 62, right, 62);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  const supplier = [report.supplier?.code, report.supplier?.name].filter(Boolean).join(' - ');
  const supplierText = pdf.splitTextToSize(`Supplier: ${supplier}`, 465).slice(0, 2);
  pdf.text(supplierText, margin, 75);
  pdf.text(`Periode: ${report.monthLabel}  |  Hari kerja: ${report.workingDays || '–'}  |  Total item: ${report.rows.length}`, right, 75, { align: 'right' });
};

const drawIssuance = (pdf, report, margin, width, y) => {
  const account = String(report.issuedBy || '').trim();
  const x = width - margin - 300;
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(x, y, 300, 49, 4, 4, 'F');
  const textX = x + (account ? 29 : 10);
  if (account) {
    pdf.setFillColor(219, 241, 232);
    pdf.circle(x + 14, y + 15, 6, 'F');
    pdf.setDrawColor(15, 118, 94);
    pdf.setLineWidth(0.8);
    pdf.line(x + 11, y + 15, x + 13, y + 17);
    pdf.line(x + 13, y + 17, x + 17, y + 13);
  }
  pdf.setTextColor(...ink);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text('Forecast ini diterbitkan oleh sistem.', textX, y + 17);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(...slate);
  if (account) {
    const accountLabel = `Diverifikasi melalui akun: ${account}`;
    const textWidth = pdf.getStringUnitWidth(accountLabel) * 8;
    pdf.setFontSize(Math.min(8, (260 / textWidth) * 8));
    pdf.text(accountLabel, textX, y + 30);
  }
  pdf.setFontSize(7);
  pdf.text(dateLabel(report.issuedAt || report.printDate), textX, account ? y + 41 : y + 32);
};

export const buildPrlPdf = async (reports, { logoUrl } = {}) => {
  const [{ jsPDF }, tableModule, logo] = await Promise.all([import('jspdf'), import('jspdf-autotable'), loadLogo(logoUrl)]);
  const autoTable = typeof tableModule.default === 'function' ? tableModule.default : tableModule.default?.default || tableModule.autoTable;
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const { pageSize } = pdf.internal;
  const width = pageSize.getWidth();
  const height = pageSize.getHeight();
  const margin = 24;
  const top = 95;
  const widths = [20, 148, 47, 34, 36, 36, 28, 41, 32, 32, 32, 32, 42, 42, 42, 42, 42, 48];
  const widthScale = (width - 2 * margin) / widths.reduce((sum, value) => sum + value, 0);
  const columnStyles = Object.fromEntries(widths.map((value, index) => [index, {
    cellWidth: value * widthScale,
    halign: index === 1 ? 'left' : numericColumns.has(index) ? 'right' : 'center',
  }]));

  for (const [reportIndex, report] of reports.entries()) {
    if (reportIndex > 0) pdf.addPage();
    const head = [[
      { content: 'No', rowSpan: 2 }, { content: 'Part No / Deskripsi', rowSpan: 2 },
      { content: 'Model', rowSpan: 2 }, { content: 'SNP', rowSpan: 2 },
      { content: 'QTY/DAY', colSpan: 2 },
      { content: 'UOM', rowSpan: 2 }, { content: 'Type Pack', rowSpan: 2 },
      { content: 'QTY/WEEK', colSpan: 4 },
      ...monthOffsets.map((offset, index) => {
        const slot = report.monthSlots[index];
        return { content: `${offset}\n${slot?.monthLabel || '–'}\n(${slot?.workingDays || '–'} HK)`, rowSpan: 2 };
      }),
      { content: 'Fluctuation\n(N-1 => N)', rowSpan: 2 },
    ], ['N-1', 'N', 'I', 'II', 'III', 'IV']];
    const body = report.rows.map((row, index) => {
      const { months = {} } = row;
      const partLabel = [row.partNo || row.itemCode, row.itemCode && row.itemCode !== row.partNo && row.partNo ? `Uniq: ${row.itemCode}` : '', row.description].filter(Boolean).join('\n');
      const trend = getPrlFluctuation(months.nMinus1, months.n);
      const amount = (value) => ({
        content: formatPrlAmount(value),
        styles: { textColor: Number(value) < 0 && formatPrlAmount(value) !== '–' ? red : ink },
      });
      return [
        index + 1, partLabel, row.model || '–', amount(row.snp), amount(row.qtyDayMinusOne), amount(row.qtyDayCurrent),
        row.uom || '–', row.typePack || '–', ...[row.weekI, row.weekII, row.weekIII, row.weekIV].map(amount),
        ...[months.nMinus1, months.n, months.nPlus1, months.nPlus2, months.nPlus3].map(amount),
        { content: trend.label.replace(' ', '\n'), styles: { fontStyle: 'bold', textColor: trend.color } },
      ];
    });
    autoTable(pdf, {
      head, body, columnStyles, theme: 'grid', startY: top,
      margin: { top, left: margin, right: margin, bottom: 32 },
      rowPageBreak: 'avoid',
      styles: { fontSize: 7, cellPadding: 2.5, lineWidth: 0.35, lineColor: [203, 213, 225], textColor: ink, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: [235, 241, 247], textColor: ink, halign: 'center', fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell: ({ section, column, cell }) => {
        if (section !== 'body' || !numericColumns.has(column.index)) return;
        const availableWidth = columnStyles[column.index].cellWidth - 6;
        const textWidth = pdf.getStringUnitWidth(cell.text.join('')) * cell.styles.fontSize;
        if (textWidth > availableWidth) cell.styles.fontSize *= availableWidth / textWidth;
        cell.styles.overflow = 'visible';
      },
      willDrawPage: () => drawHeader(pdf, report, logo, margin, width),
    });
    let signatureY = pdf.lastAutoTable.finalY + 13;
    if (signatureY + 49 > height - 26) {
      pdf.addPage();
      drawHeader(pdf, report, logo, margin, width);
      signatureY = top;
    }
    drawIssuance(pdf, report, margin, width, signatureY);
  }
  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(...slate);
    pdf.text(`Halaman ${page} / ${pageCount}`, width - margin, height - 16, { align: 'right' });
  }
  return pdf;
};
