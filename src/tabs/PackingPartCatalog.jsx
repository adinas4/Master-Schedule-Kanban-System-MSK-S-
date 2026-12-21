import { Fragment, useEffect, useRef, useState } from 'react';
import { Package, X } from 'lucide-react';
import { formatPackingSize, packingDimensions } from '../../server/lib/packing-fit';
import PartPackingFit from './PartPackingFit';

const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm';
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const categories = ['Finishgood', 'Childpart', 'Indirect', 'Raw Material', 'Lainnya'];
const modelOf = (item) => item.model || 'Model belum diisi';
const modelLabel = (item) => item.model_name && item.model_name !== item.model ? `${item.model} · ${item.model_name}` : modelOf(item);
const qty = (item) => Number(item.pack_qty) > 0 ? `${number.format(item.pack_qty)} ${item.unit ?? ''}`.trim() : 'Belum diisi';
const measured = (value, unit) => Number(value) > 0 ? `${number.format(value)} ${unit}` : 'Belum diisi';

export default function PackingPartCatalog({ apiFetch, canUseAI, canSubmitProposal, onOpenProposals }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [model, setModel] = useState('');
  const [category, setCategory] = useState('');
  const [groupBy, setGroupBy] = useState('category');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const dialog = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/packing-assets/part-catalog', { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message || 'Katalog packing gagal dimuat.'); });
    return () => controller.abort();
  }, [apiFetch, revision]);
  useEffect(() => {
    if (selected && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [selected]);

  if (error) return <div className="space-y-2 p-5 text-sm">
    <p role="alert" className="text-rose-700">{error}</p>
    <button type="button" className={field} onClick={() => { setError(''); setRevision((value) => value + 1); }}>Coba lagi</button>
  </div>;
  if (!data) return <p className="p-5 text-sm text-slate-600" role="status">Memuat katalog packing…</p>;

  const models = [...new Map(data.parts.map((row) => [modelOf(row), modelLabel(row)])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'id'));
  const term = query.trim().toLowerCase();
  const rows = data.parts.filter((row) => (!model || modelOf(row) === model) && (!category || row.category === category)
    && (!term || [row.code, row.part_no, row.name, row.type_pack, row.packing_name].some((value) => String(value ?? '').toLowerCase().includes(term))));
  const groupKey = (row) => groupBy === 'model' ? modelLabel(row) : row.category;
  rows.sort((a, b) => (groupBy === 'category'
    ? categories.indexOf(a.category) - categories.indexOf(b.category)
    : groupKey(a).localeCompare(groupKey(b), 'id')) || a.code.localeCompare(b.code, 'id'));
  const pageLength = 25;
  const pageCount = Math.max(1, Math.ceil(rows.length / pageLength));
  const visible = rows.slice((page - 1) * pageLength, page * pageLength);
  const filteredBy = (setter) => (event) => { setter(event.target.value); setPage(1); };
  const spec = selected?.specifications;

  return <section className="space-y-4 p-4 sm:p-6">
    <div>
      <h3 className="font-semibold">Packing per Part</h3>
      <p className="mt-1 text-xs text-slate-600">Standar Packing mengacu pada Qty per Pack di Master Item dan ukuran di Master Packing.</p>
    </div>
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid gap-1 text-xs font-medium">Cari part
        <input className={field} value={query} onChange={filteredBy(setQuery)} placeholder="Kode, part no., nama, atau packing" />
      </label>
      <label className="grid gap-1 text-xs font-medium">Model
        <select className={field} value={model} onChange={filteredBy(setModel)}>
          <option value="">Semua model</option>{models.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium">Kategori
        <select className={field} value={category} onChange={filteredBy(setCategory)}>
          <option value="">Semua kategori</option>{categories.map((label) => <option key={label}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium">Kelompokkan berdasarkan
        <select className={field} value={groupBy} onChange={filteredBy(setGroupBy)}>
          <option value="category">Kategori</option><option value="model">Model</option>
        </select>
      </label>
    </div>
    <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full whitespace-nowrap text-left text-xs">
        <thead className="bg-slate-50 text-slate-700"><tr>
          {['Kode', 'Part No. / Nama', 'Model', 'Kategori', 'Standar Packing', 'Qty per Pack', 'Ukuran dalam', ''].map((label, index) =>
            <th key={index} scope="col" className="px-3 py-2">{label || <span className="sr-only">Aksi</span>}</th>)}
        </tr></thead>
        <tbody>{visible.map((row, index) => <Fragment key={row.code}>
          {(index === 0 || groupKey(row) !== groupKey(visible[index - 1])) && <tr><th colSpan="8" className="border-t border-indigo-100 bg-indigo-50 px-3 py-2 font-semibold text-indigo-900">{groupKey(row)}</th></tr>}
          <tr className={`border-t border-slate-100 ${selected?.code === row.code ? 'bg-slate-50' : ''}`}>
            <th scope="row" className="px-3 py-2 font-semibold">{row.code}</th>
            <td className="px-3 py-2">{row.part_no && `${row.part_no} · `}{row.name}</td>
            <td className="px-3 py-2">{modelLabel(row)}</td>
            <td className="px-3 py-2">{row.category}</td>
            <td className="px-3 py-2">{row.packing_name || row.type_pack || 'Belum diisi'}</td>
            <td className="px-3 py-2 tabular-nums">{qty(row)}</td>
            <td className="px-3 py-2 tabular-nums">{formatPackingSize(packingDimensions(row.specifications, 'inner'))}</td>
            <td className="px-3 py-2 text-right"><button type="button" aria-label={`Detail packing ${row.code}`} className="font-medium text-indigo-700 hover:underline"
              onClick={() => setSelected(row)}>Detail</button></td>
          </tr>
        </Fragment>)}</tbody>
      </table>
      {!visible.length && <p className="p-4 text-sm text-slate-600">Tidak ada part sesuai pilihan.</p>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
      <span>{number.format(rows.length)} part · Halaman {page} dari {pageCount}</span>
      <div className="flex gap-2">
        <button type="button" className={`${field} disabled:opacity-50`} disabled={page === 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
        <button type="button" className={`${field} disabled:opacity-50`} disabled={page >= pageCount} onClick={() => setPage(page + 1)}>Berikutnya</button>
      </div>
    </div>
    {selected && <dialog ref={dialog} onClose={() => setSelected(null)} className="m-auto max-h-[90dvh] w-[calc(100%_-_1rem)] max-w-5xl overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50 p-0 text-slate-950 shadow-2xl backdrop:bg-slate-950/50 sm:w-[calc(100%_-_2rem)]" aria-labelledby="packing-part-heading">
      <header className="sticky top-0 z-10 flex items-start justify-between gap-2 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div>
          <h4 id="packing-part-heading" className="flex items-center gap-2 font-semibold"><Package size={17} className="shrink-0 text-indigo-700" aria-hidden="true" />{selected.code} · {selected.name}</h4>
          <p className="text-xs text-slate-600">{[selected.part_no, modelLabel(selected), selected.category, selected.category_code].filter(Boolean).join(' · ')}</p>
        </div>
        <button type="button" aria-label="Tutup detail packing" className="rounded p-1 text-slate-600 hover:bg-slate-200" onClick={() => dialog.current.close()}><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="space-y-3 p-4 sm:px-6">
      <dl className="grid gap-2 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Tipe packing', selected.packing_name || selected.type_pack || 'Belum diisi'],
          ['Qty per Pack', qty(selected)],
          ['Ukuran dalam', formatPackingSize(packingDimensions(spec, 'inner'))],
          ['Ukuran luar', formatPackingSize(packingDimensions(spec, 'outer'))],
          ['Berat kosong', measured(spec?.tareKg, 'kg')],
          ['Muatan maksimum', measured(spec?.maxLoadKg, 'kg')],
          ...(spec?.boxesPerDolly ? [['Kapasitas dolly', `${number.format(spec.boxesPerDolly)} box/dus`]] : []),
        ].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-600">{label}</dt><dd className="text-sm font-medium">{value}</dd></div>)}
      </dl>
      {Boolean(selected.material_form || selected.length_mm || selected.width_mm || selected.thickness_mm || selected.diameter_mm) && <p className="text-xs text-slate-600">
        {['Data material', selected.material_form, selected.length_mm && `P ${selected.length_mm} mm`, selected.width_mm && `L ${selected.width_mm} mm`,
          selected.thickness_mm && `Tebal ${selected.thickness_mm} mm`, selected.diameter_mm && `Ø ${selected.diameter_mm} mm`].filter(Boolean).join(' · ')}
      </p>}
      <PartPackingFit key={selected.code} item={selected} packings={data.packings} apiFetch={apiFetch}
        canUseAI={canUseAI} canSubmitProposal={canSubmitProposal} onOpenProposals={onOpenProposals} />
      </div>
    </dialog>}
  </section>;
}
