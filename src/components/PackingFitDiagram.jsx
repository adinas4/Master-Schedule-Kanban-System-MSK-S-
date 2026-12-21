import { formatPackingSize } from '../../server/lib/packing-fit.js';

const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });

function Gauge({ label, value, reference, unit, color }) {
  const share = reference > 0 ? Math.min(100, value / reference * 100) : 0;
  return <div>
    <div className="mb-1 flex flex-wrap justify-between gap-x-2 text-xs">
      <span className="font-medium text-slate-700">{label}</span>
      <span className="tabular-nums text-slate-700">{number.format(value)} / {number.format(reference)} {unit}</span>
    </div>
    <div className="h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden="true">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${share}%` }} />
    </div>
  </div>;
}

export default function PackingFitDiagram({ option, target, unit, standard }) {
  const [columns, rows, layers] = option.grid;
  const perLayer = columns * rows;
  const usedLayers = Math.ceil(option.pieces / perLayer);
  const visibleColumns = Math.min(columns, 12);
  const visibleRows = Math.min(rows, 8);
  const firstLayer = Math.min(option.pieces, perLayer);
  const ratio = Math.max(0.7, Math.min(3, option.size[0] / option.size[1]));
  return <div className="grid gap-4 rounded-xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-4 md:grid-cols-[minmax(0,0.95fr)_minmax(0,1fr)]">
    <figure className="min-w-0">
      <figcaption className="mb-2 text-xs font-semibold text-indigo-950">Susunan · tampak atas lapis pertama</figcaption>
      <div className="grid max-h-36 max-w-xs gap-1 rounded-lg border border-indigo-300 bg-white p-2" aria-hidden="true"
        style={{ gridTemplateColumns: `repeat(${visibleColumns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${visibleRows}, minmax(0, 1fr))`, aspectRatio: ratio }}>
        {Array.from({ length: visibleColumns * visibleRows }, (_, index) => {
          const position = Math.floor(index / visibleColumns) * columns + index % visibleColumns;
          return <span key={index} className={`min-h-0 rounded-sm border ${position < firstLayer ? 'border-indigo-300 bg-indigo-400' : 'border-dashed border-slate-300 bg-slate-50'}`} />;
        })}
      </div>
      <p className="mt-2 text-xs tabular-nums text-slate-700">{number.format(columns)} kolom × {number.format(rows)} baris · {number.format(usedLayers)} dari {number.format(layers)} lapis terpakai</p>
      {(visibleColumns !== columns || visibleRows !== rows) && <p className="text-[11px] text-slate-500">Diagram menampilkan sebagian slot.</p>}
    </figure>
    <div className="min-w-0 space-y-3">
      <div>
        <p className="text-xs text-slate-600">{option.name} · {formatPackingSize(option.size)}</p>
        <p className="text-2xl font-semibold tabular-nums text-indigo-950">{number.format(option.qty)} {unit}<span className="ml-1 text-xs font-normal text-slate-600">per pack</span></p>
        {Number(standard) > 0 && <p className="text-xs text-slate-600">Standar saat ini {number.format(standard)} {unit}</p>}
      </div>
      <Gauge label="Muatan" value={option.kg} reference={option.maxLoad} unit="kg" color="bg-emerald-500" />
      {target > 0 && <Gauge label="Pencapaian target isi" value={option.qty} reference={target} unit={unit}
        color={option.meetsTarget ? 'bg-indigo-500' : 'bg-amber-500'} />}
    </div>
  </div>;
}
