import { createHash, randomBytes } from 'node:crypto';

export const SUPPLIER_DOCUMENT_PREVIEW_ROUTE = '/api/public/supplier-document';
const MAX_PDF_SIZE = 20 * 1024 * 1024;
const LINK_VALIDITY_DAYS = 90;
const companyName = 'PT. Matra Roda Piranti';
const companyAddress = 'Jl. Flores I Blok C7 No. 2, Kawasan Industri MM2100, Bekasi, Jawa Barat 17530';
const companyContact = 'https://www.matrarodapiranti.com/contact';
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');
const cleanFilename = (value) => {
  const base = String(value || 'Dokumen-MRP').replace(/\.pdf$/i, '').replace(/[^a-zA-Z0-9_.-]+/g, '-').slice(0, 140);
  return `${base || 'Dokumen-MRP'}.pdf`;
};

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);

export const createSupplierPdfLink = async (db, { pdf, filename, publicBase }) => {
  let base;
  try {
    base = new URL(publicBase);
  } catch {
    base = null;
  }
  if (base?.protocol !== 'https:' || base.username || base.password) {
    throw Object.assign(new Error('Atur PUBLIC_SUPPLIER_DOCUMENT_URL atau PUBLIC_APP_URL ke alamat HTTPS aplikasi yang dapat dibuka supplier.'), { statusCode: 409 });
  }
  if (!Buffer.isBuffer(pdf) || pdf.length > MAX_PDF_SIZE || pdf.subarray(0, 5).toString() !== '%PDF-') {
    throw Object.assign(new Error('Dokumen harus berupa PDF yang valid dan maksimal 20 MB.'), { statusCode: 400 });
  }
  const contentHash = createHash('sha256').update(pdf).digest('hex');
  const token = randomBytes(32).toString('base64url');
  await db.query(
    'insert into supplier_email_pdfs (content_hash, pdf) values ($1, $2) on conflict (content_hash) do nothing',
    [contentHash, pdf],
  );
  await db.query(
    `insert into supplier_email_pdf_links (token_hash, content_hash, filename, expires_at)
     values ($1, $2, $3, now() + $4 * interval '1 day')`,
    [tokenHash(token), contentHash, cleanFilename(filename), LINK_VALIDITY_DAYS],
  );
  const url = new URL(SUPPLIER_DOCUMENT_PREVIEW_ROUTE, base);
  url.searchParams.set('key', token);
  return url.toString();
};

export const createSupplierPdfPreviewHandler = (db) => async (req, res) => {
  res.set({
    'Cache-Control': 'private, no-store',
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  const token = typeof req.query.key === 'string' ? req.query.key : '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(404).type('text').send('Tautan PDF tidak valid atau sudah kedaluwarsa. Hubungi tim MRP.');
  }
  try {
    const result = await db.query(
      `select l.filename, d.pdf
       from supplier_email_pdf_links l
       join supplier_email_pdfs d using (content_hash)
       where l.token_hash = $1 and l.expires_at > now()`,
      [tokenHash(token)],
    );
    const document = result.rows[0];
    if (!document) return res.status(404).type('text').send('Tautan PDF tidak valid atau sudah kedaluwarsa. Hubungi tim MRP.');
    return res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${cleanFilename(document.filename)}"`,
    }).send(document.pdf);
  } catch (error) {
    console.error('Preview PDF supplier gagal:', error.code || error.name);
    return res.status(500).type('text').send('PDF belum dapat dibuka. Silakan coba lagi.');
  }
};

export const buildSupplierDocumentEmail = ({
  supplier, title, details = [], previewUrl, sender, instruction, secondaryLink,
}) => {
  const metadata = details.map(([label, value]) => `<tr>
    <th align="left" scope="row" style="padding:6px 14px 6px 0;color:#475569;font-weight:normal;vertical-align:top;">${escapeHtml(label)}</th>
    <td style="padding:6px 0;color:#0f172a;">${escapeHtml(value)}</td></tr>`).join('');
  const html = `<!doctype html>
<html lang="id"><body style="margin:0;background:#f1f5f9;color:#1e293b;font-family:Arial,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f1f5f9;"><tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border:1px solid #dbe4ef;">
<tr><td style="padding:19px 26px;background:#102640;color:#fff;font-size:16px;font-weight:bold;">${companyName}</td></tr>
<tr><td style="padding:24px 26px;font-size:14px;line-height:1.5;">
  <h1 style="margin:0 0 18px;font-size:21px;line-height:1.2;color:#102640;">${escapeHtml(title)}</h1>
  <p style="margin:0 0 12px;">Yth. <strong>${escapeHtml(supplier)}</strong>,</p>
  <p style="margin:0 0 12px;">${escapeHtml(instruction || 'Silakan buka dokumen berikut sebagai referensi.')}</p>
  <table cellspacing="0" cellpadding="0" style="font-size:13px;">${metadata}</table>
  ${previewUrl ? `<p style="margin:20px 0 10px;"><a href="${escapeHtml(previewUrl)}" style="display:inline-block;padding:11px 17px;border-radius:5px;background:#0369a1;color:#fff;font-weight:bold;text-decoration:none;">Buka PDF</a></p>
  <p style="margin:0 0 10px;font-size:12px;color:#475569;">Tautan berlaku ${LINK_VALIDITY_DAYS} hari. Simpan dokumen jika diperlukan untuk arsip.</p>` : '<p>Pratinjau tautan tersedia saat dokumen dikirim.</p>'}
  ${secondaryLink?.url ? `<p style="margin:10px 0;"><a href="${escapeHtml(secondaryLink.url)}" style="color:#0369a1;">${escapeHtml(secondaryLink.label)}</a></p>` : ''}
  <p style="margin:22px 0 0;">Hormat kami,<br><strong>${escapeHtml(sender)}</strong></p>
</td></tr>
<tr><td style="padding:15px 26px;border-top:1px solid #dbe4ef;background:#f8fafc;font-size:12px;line-height:1.6;color:#475569;">
  Email ini diterbitkan oleh sistem ${companyName}.<br>${companyAddress}<br>
  <a href="${companyContact}" style="color:#0369a1;">Kontak resmi MRP</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = [
    companyName, title, '', `Yth. ${supplier},`, instruction || 'Silakan buka dokumen berikut sebagai referensi.',
    ...details.map(([label, value]) => `${label}: ${value}`),
    ...(previewUrl ? ['', `Buka PDF: ${previewUrl}`, `Tautan berlaku ${LINK_VALIDITY_DAYS} hari.`] : []),
    ...(secondaryLink?.url ? [`${secondaryLink.label}: ${secondaryLink.url}`] : []),
    '', 'Hormat kami,', sender, '', companyAddress, companyContact,
  ].join('\n');
  return { html, text };
};

export const buildSupplierSummaryPdf = async ({ title, supplier, details, headers, rows }) => {
  const [{ jsPDF }, tableModule] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const autoTable = tableModule.autoTable || (typeof tableModule.default === 'function' ? tableModule.default : tableModule.default?.default);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const margin = 30;
  const top = 94 + details.length * 13;
  autoTable(doc, {
    head: [headers],
    body: rows,
    margin: { top, left: margin, right: margin, bottom: 32 },
    startY: top,
    rowPageBreak: 'avoid',
    theme: 'grid',
    styles: { fontSize: 8, cellPadding: 4, overflow: 'linebreak' },
    headStyles: { fillColor: [16, 38, 64] },
    willDrawPage: () => {
      doc.setTextColor(16, 38, 64);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text(companyName, margin, 34);
      doc.setFontSize(16);
      doc.text(title, margin, 57);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(`Supplier: ${supplier}`, margin, 76, { maxWidth: 765 });
      details.forEach(([label, value], index) => doc.text(`${label}: ${value}`, margin, 90 + index * 13, { maxWidth: 765 }));
    },
    didDrawPage: () => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(`Halaman ${doc.getCurrentPageInfo().pageNumber}`, 812, 575, { align: 'right' });
    },
  });
  return Buffer.from(doc.output('arraybuffer'));
};
