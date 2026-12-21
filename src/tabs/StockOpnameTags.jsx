import React, { useState } from 'react';

const TAGS_PER_PAGE = 4;
const PAGES_PER_BATCH = 100;

const formatWorkCenter = (row) => {
  const workCenter = String(row.lineProduction || '').trim();
  const plant = [row.plantId, row.plantName]
    .map((value) => String(value || '').trim())
    .filter((value, index, values) => value && values.indexOf(value) === index)
    .join(' - ');
  return [workCenter, plant].filter(Boolean).join(' / ');
};

const getCalendarPeriod = () => {
  const now = new Date();
  return {
    year: now.getFullYear(),
    month: now.toLocaleDateString('id-ID', { month: 'long' }),
  };
};

const Tag = ({ row, copy }) => {
  const calendarPeriod = getCalendarPeriod();
  const fields = [
    ['Work Center', formatWorkCenter(row)],
    ['Sebango', row.bomParentCodes || 'BOM belum setting'],
    ['Uniq No', row.itemCode],
    ['Part Name', row.itemName],
    ['Model', row.model],
    ['Supplier', row.supplierName],
    ['Satuan', row.unit],
    ['Status', String(row.itemStatus || '').toUpperCase()],
  ];
  return (
    <article className="h-[67mm] overflow-hidden border-b border-black px-2 py-1 text-[10px] leading-tight">
      <header className="mb-1 flex items-start justify-between gap-2">
        <h3 className="text-xs font-bold">ADDITIONAL MEMO TAG INVENTORY TAKING</h3>
        <div className="shrink-0">
          <div>Tahun {calendarPeriod.year}</div>
          <div>Bulan {calendarPeriod.month}</div>
        </div>
      </header>
      <div className="grid grid-cols-[1.25fr_1fr] gap-5">
        <div>
          <dl className="space-y-0.5">
            {fields.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[67px_1fr] gap-1">
                <dt>{label}</dt>
                <dd className="min-h-[12px] break-words border-b border-black">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-1 inline-grid grid-cols-2 border border-black text-center">
            <div className="border-r border-black"><div className="border-b border-black px-2 font-semibold">Inspector</div><div className="h-5" /></div>
            <div><div className="border-b border-black px-2 font-semibold">Prepared</div><div className="h-5" /></div>
          </div>
        </div>
        <div>
          <div className="grid grid-cols-[80px_1fr] gap-x-2 gap-y-1">
            <span>Store/Rack No</span><span className="break-words border-b border-black">{row.locationName || row.locationId}</span>
            <span>QTY / KBN</span><span className="border-b border-black">{row.tagPackQty || ''}</span>
          </div>
          <div className="mt-3 grid grid-cols-[1fr_auto] items-center gap-x-1 gap-y-2">
            <span className="font-semibold">QTY / KBN</span>
            <div className="flex items-center gap-1"><TagBox /> x <TagBox /> = <TagBox /></div>
            <span className="self-stretch border-b border-black font-semibold">REMAIN</span>
            <div className="flex items-center justify-end gap-1"><TagBox /> = <TagBox /></div>
            <span className="font-semibold">Grand Total</span>
            <div className="flex justify-end"><TagBox /></div>
          </div>
          <div className="mt-2 text-right">Packing {copy} / {row.tagCount}</div>
        </div>
      </div>
    </article>
  );
};

const TagBox = () => <span aria-hidden="true" className="inline-block h-6 w-9 border border-black" />;

export default function StockOpnameTags({ rows, totalTags, targetSelected }) {
  const [batch, setBatch] = useState(0);
  if (!targetSelected || !totalTags) {
    return <p className="text-sm text-slate-600">{targetSelected ? 'Tidak ada stok sistem positif untuk dicetak.' : 'Pilih target untuk melihat tag.'}</p>;
  }

  const batchSize = TAGS_PER_PAGE * PAGES_PER_BATCH;
  const start = batch * batchSize;
  const end = Math.min(start + batchSize, totalTags);
  const pages = [];
  let offset = 0;
  for (const row of rows) {
    const first = Math.max(start, offset);
    const last = Math.min(end, offset + row.tagCount);
    for (let index = first; index < last; index += 1) {
      const pageIndex = Math.floor((index - start) / TAGS_PER_PAGE);
      pages[pageIndex] ||= [];
      pages[pageIndex].push(<Tag key={index} row={row} copy={index - offset + 1} />);
    }
    offset += row.tagCount;
    if (offset >= end) break;
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3 text-sm print:hidden">
        <strong>{totalTags.toLocaleString('id-ID')} tag · {Math.ceil(totalTags / TAGS_PER_PAGE)} halaman A4</strong>
        {totalTags > batchSize && (
          <>
            <span>Rentang cetak {start + 1}–{end}</span>
            <button type="button" className="rounded border px-2 disabled:opacity-50" disabled={!batch} onClick={() => setBatch(batch - 1)}>Sebelumnya</button>
            <button type="button" className="rounded border px-2 disabled:opacity-50" disabled={end >= totalTags} onClick={() => setBatch(batch + 1)}>Berikutnya</button>
          </>
        )}
      </div>
      {pages.map((tags, index) => (
        <section key={index} className={index < pages.length - 1 ? 'print:break-after-page' : undefined}>
          {tags}
        </section>
      ))}
    </>
  );
}
