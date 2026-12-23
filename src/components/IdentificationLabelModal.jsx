import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

const normalizeCategory = (value) => {
  const compact = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (compact === 'fg' || compact.includes('finishedgood') || compact.includes('barangjadi')) return 'fg';
  if (compact === 'rm' || compact.includes('rawmaterial') || compact.includes('bahanbaku')) return 'raw-material';
  if (compact.includes('indirect') || compact.includes('consumable') || compact === 'im') return 'indirect';
  return 'childpart';
};

const categoryLabel = (category) => ({
  fg: 'FG', childpart: 'CHILDPART', 'raw-material': 'RAW MATERIAL', indirect: 'INDIRECT',
}[category] || 'CHILDPART');

const textSizeClass = (value, compact = false) => {
  const length = String(value || '').length;
  if (length > (compact ? 22 : 42)) return 'identification-label-value--tiny';
  if (length > (compact ? 13 : 26)) return 'identification-label-value--small';
  return '';
};

const Field = ({ title, value, className = '', valueClassName = '', children }) => (
  <div className={`identification-label-field ${className}`}>
    <div className="identification-label-field-title">{title}:</div>
    {children || (
      <div className={`identification-label-field-value ${textSizeClass(value)} ${valueClassName}`}>
        {value || '-'}
      </div>
    )}
  </div>
);

export const IdentificationLabelSheet = ({ label, className = '' }) => {
  const category = normalizeCategory(label.category || label.labelType);
  const displayCategory = label.labelType || categoryLabel(category);
  return (
    <article className={`identification-label-sheet identification-label-category--${category} ${className}`}>
      <div className="identification-label-column identification-label-column--summary">
        <div className="identification-label-heading">
          <div>IDENTIFICATION</div><div>LABEL</div>
          <span className="identification-label-category-badge">{displayCategory}</span>
        </div>
        <Field title="CUSTOMER" value={label.customer} className="identification-label-customer" />
        <Field title="UNIQUE" value={label.code} className="identification-label-unique" valueClassName={textSizeClass(label.code, true)} />
        <Field title="LOCATION" value={label.location} className="identification-label-location" valueClassName={textSizeClass(label.location, true)} />
        <Field title="PCS/KBN" value={label.packQty} className="identification-label-pack" />
      </div>
      <div className="identification-label-column identification-label-column--item">
        <Field title="PART NO" value={label.partNo} className="identification-label-part-no" />
        <Field title="PART NAME" value={label.name} className="identification-label-part-name" />
        <Field title="SKETCH" className="identification-label-sketch">
          <div className="identification-label-sketch-content">
            {label.imageUrl ? <img src={label.imageUrl} alt={label.name || label.code} /> : <div className="identification-label-empty-image">GAMBAR BELUM TERSEDIA</div>}
          </div>
        </Field>
      </div>
      <div className="identification-label-column identification-label-column--stock">
        <div className="identification-label-qr"><QRCodeSVG value={label.qrValue || label.code} level="M" includeMargin={false} /></div>
        <Field title="MODEL" value={label.model} className="identification-label-model" valueClassName={textSizeClass(label.model, true)} />
        <Field title="MAX STOCK" value={label.maxStock} className="identification-label-max-stock" />
        <Field title="MIN STOCK" value={label.minStock} className="identification-label-min-stock" />
      </div>
    </article>
  );
};

const chunk = (items, size) => {
  const pages = [];
  for (let index = 0; index < items.length; index += size) pages.push(items.slice(index, index + size));
  return pages;
};

const PrintPages = ({ labels }) => chunk(labels, 8).map((page, pageIndex, pages) => (
  <div key={pageIndex} className={`identification-label-print-page ${pageIndex === pages.length - 1 ? 'is-last' : ''}`}>
    {page.map((entry, index) => <IdentificationLabelSheet key={`${pageIndex}-${entry.code}-${index}`} label={entry} />)}
  </div>
));

const FullPagePrint = ({ label }) => (
  <div className="identification-label-full-print-page">
    <IdentificationLabelSheet label={label} />
  </div>
);

const beginPrint = (mode = 'modal', layout = 'sheet') => {
  const printClass = mode === 'public' ? 'identification-label-public-printing' : 'identification-label-printing';
  const layoutClass = layout === 'full' ? 'identification-label-full-page-printing' : 'identification-label-sheet-printing';
  document.body.classList.add(printClass, layoutClass);
  const cleanup = () => {
    document.body.classList.remove(printClass, layoutClass);
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
};

export default function IdentificationLabelModal({ label, onClose }) {
  useEffect(() => {
    if (!label) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [label, onClose]);
  if (!label || typeof document === 'undefined') return null;
  const labels = Array.isArray(label.labels) ? label.labels.filter(Boolean) : [label];
  const printLabels = label.repeatSingle !== false && labels.length === 1 ? Array.from({ length: 8 }, () => labels[0]) : labels;
  return createPortal(
    <div className="identification-label-modal fixed inset-0 z-[100] overflow-y-auto bg-slate-900/80 p-4 print:static print:block print:bg-white print:p-0">
      <div className="mx-auto w-full max-w-6xl">
        <div className="sticky top-0 z-10 mb-3 flex items-center justify-between rounded-lg bg-white px-4 py-3 shadow print:hidden">
          <div><div className="text-sm font-bold text-slate-900">Preview Label Rak</div><div className="text-xs text-slate-500">{labels.length} UNIQ - {label.title || labels[0]?.location || labels[0]?.code}</div></div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => beginPrint('modal', 'sheet')} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white"><Printer size={14} /> A4 8 Label</button>
            <button type="button" onClick={() => beginPrint('modal', 'full')} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white"><Printer size={14} /> A4 Full 1 Label</button>
            <button type="button" onClick={onClose} className="rounded-lg border p-2 text-slate-500" aria-label="Tutup preview"><X size={16} /></button>
          </div>
        </div>
        <div className="identification-label-screen-grid print:hidden">
          {labels.map((entry, index) => <IdentificationLabelSheet key={`${entry.code}-${index}`} label={entry} />)}
        </div>
        <div className="identification-label-sheet-print-only hidden print:block"><PrintPages labels={printLabels} /></div>
        <div className="identification-label-full-print-only hidden print:block"><FullPagePrint label={labels[0]} /></div>
      </div>
    </div>, document.body,
  );
}

export function PublicIdentificationLabelPage({ code, apiFetch }) {
  const [state, setState] = useState({ loading: true, label: null, error: '' });
  const decodedCode = useMemo(() => { try { return decodeURIComponent(code || ''); } catch { return String(code || ''); } }, [code]);
  useEffect(() => {
    let active = true;
    apiFetch(`/api/public/identification-label/${encodeURIComponent(decodedCode)}`)
      .then((result) => { if (active) setState({ loading: false, label: result, error: '' }); })
      .catch((error) => { if (active) setState({ loading: false, label: null, error: error.message || 'Label tidak ditemukan.' }); });
    return () => { active = false; };
  }, [apiFetch, decodedCode]);
  if (state.loading) return <div className="identification-label-public-state">Memuat label...</div>;
  if (state.error) return <div className="identification-label-public-state identification-label-public-state--error">{state.error}</div>;
  return (
    <main className="identification-label-public-page">
      <div className="identification-label-public-toolbar print:hidden">
        <div><strong>Identification Label</strong><span>{state.label.code}</span></div>
        <div className="identification-label-public-actions">
          <button type="button" onClick={() => beginPrint('public', 'sheet')}><Printer size={16} /> A4 8 Label</button>
          <button type="button" onClick={() => beginPrint('public', 'full')}><Printer size={16} /> A4 Full 1 Label</button>
        </div>
      </div>
      <div className="identification-label-public-preview print:hidden"><IdentificationLabelSheet label={state.label} /></div>
      <div className="identification-label-sheet-print-only hidden print:block"><PrintPages labels={Array.from({ length: 8 }, () => state.label)} /></div>
      <div className="identification-label-full-print-only hidden print:block"><FullPagePrint label={state.label} /></div>
    </main>
  );
}
