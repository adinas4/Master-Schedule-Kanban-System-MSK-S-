import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';

const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm disabled:opacity-50';
const action = `${field} font-medium text-indigo-700 hover:bg-indigo-50`;
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const fmt = (value) => value == null ? '—' : number.format(value);
const initialPeriod = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).format(new Date());

export default function PackingRequirements({ apiFetch, onPlan, canEditCycles }) {
  const [period, setPeriod] = useState(initialPeriod);
  const [result, setResult] = useState(null);
  const [failure, setFailure] = useState(null);
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState('');
  const [editing, setEditing] = useState(null);
  const [days, setDays] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [model, setModel] = useState('');
  const [limit, setLimit] = useState(25);

  useEffect(() => {
    if (!period) return undefined;
    const controller = new AbortController();
    apiFetch(`/api/packing-assets/requirements?period=${encodeURIComponent(period)}`, { signal: controller.signal })
      .then((plan) => {
        if (controller.signal.aborted) return;
        setResult(plan);
        onPlan(plan);
      })
      .catch((error) => {
        if (!controller.signal.aborted) setFailure(error.status === 403
          ? 'Izin Lihat PRL diperlukan untuk membuka perencanaan packing.'
          : error.message || 'Kebutuhan packing gagal dimuat.');
      });
    return () => controller.abort();
  }, [apiFetch, onPlan, period, revision]);

  const refresh = () => {
    setResult(null);
    setFailure(null);
    onPlan(null);
    setRevision((value) => value + 1);
  };
  const selectPool = (key) => {
    setSelected(key);
    setLimit(25);
  };
  const saveCycle = async (event) => {
    event.preventDefault();
    if (saving || !editing) return;
    setSaving(true);
    setNotice(null);
    try {
      await apiFetch('/api/packing-assets/requirements/cycle', {
        method: 'PUT',
        body: JSON.stringify({ packingCode: editing.code, days: days === '' ? null : Number(days) }),
      });
      setNotice({ text: `Siklus ${editing.name} disimpan.` });
      setEditing(null);
      refresh();
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setSaving(false);
    }
  };

  const plan = result?.period === period ? result : null;
  const missing = plan?.details.filter((row) => row.issues.length).length ?? 0;
  const term = query.trim().toLowerCase();
  const categories = [...new Set((plan?.details ?? []).map((row) => row.category).filter(Boolean))].sort();
  const models = [...new Set((plan?.details ?? []).map((row) => row.model).filter(Boolean))].sort();
  const details = (plan?.details ?? []).filter((row) => (!selected || (selected === 'unmapped' ? !row.packingCode : row.packingCode === selected))
    && (!category || row.category === category) && (!model || row.model === model)
    && (!term || [row.code, row.name, row.category, row.model].some((text) => text?.toLowerCase().includes(term))));

  return <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-base font-semibold"><BarChart3 size={17} className="text-indigo-700" aria-hidden="true" />Kebutuhan Packing dari PRL &amp; Kanban</h3>
        <p className="mt-1 text-xs text-slate-600">Estimasi PRL memakai rata-rata hari kerja. Per item digunakan angka terbesar antara PRL dan Kanban.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="grid gap-1 text-xs font-medium text-slate-700">Bulan rencana
          <input className={field} type="month" value={period} disabled={saving} onChange={(event) => {
            setPeriod(event.target.value);
            selectPool('');
            setCategory('');
            setModel('');
            setEditing(null);
            setFailure(null);
            setNotice(null);
            setResult(null);
            onPlan(null);
          }} />
        </label>
        <button type="button" className={action} disabled={!period || saving} onClick={refresh}>Muat ulang</button>
      </div>
    </div>
    {notice && <p role={notice.error ? 'alert' : 'status'} className={`text-sm ${notice.error ? 'text-rose-700' : 'text-emerald-700'}`}>{notice.text}</p>}
    {failure && <p role="alert" className="text-sm text-rose-700">{failure}</p>}
    {!plan && !failure && <p role="status" className="text-sm text-slate-600">{period ? 'Menghitung kebutuhan packing…' : 'Pilih bulan rencana.'}</p>}
    {plan && <>
      <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
        <span>{fmt(plan.workingDays)} hari kerja</span>
        <span>{fmt(plan.details.length)} item</span>
        {missing > 0 && <span className="font-medium text-amber-800">{fmt(missing)} item dengan data belum lengkap</span>}
        {plan.skippedBomEdgeCount > 0 && <span className="font-medium text-amber-800">{fmt(plan.skippedBomEdgeCount)} relasi BOM berulang dilewati</span>}
        <span>Stok berdasarkan posisi saat ini</span>
      </div>
      {editing && <form className="flex flex-wrap items-end gap-2 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3" onSubmit={saveCycle}>
        <label className="grid gap-1 text-xs font-medium">Siklus packing {editing.name} (hari kerja)
          <input className={`${field} w-32`} type="number" min="0.01" max="365" step="any" value={days} disabled={saving} onChange={(event) => setDays(event.target.value)} />
        </label>
        <button type="submit" className={action} disabled={saving}>{saving ? 'Menyimpan…' : 'Simpan siklus'}</button>
        <button type="button" className={field} disabled={saving} onClick={() => setEditing(null)}>Batal</button>
        <p className="self-center text-xs text-slate-600">Hitung sejak packing mulai dipakai sampai kembali, lolos cek, dan siap dipakai lagi. Kosongkan untuk menghapus siklus.</p>
      </form>}
      {plan.pools.length > 0 && <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full whitespace-nowrap text-right text-xs">
          <thead className="bg-slate-100 text-slate-700"><tr>
            <th scope="col" className="px-3 py-2 text-left">Tipe packing</th>
            {['Siklus packing', 'PRL', 'Kanban', 'Kebutuhan', 'Layak internal', 'Siap dipakai', 'Terisi', 'Di luar', 'Belum dicek', 'Kurang', 'Bisa dialihkan', 'Andon'].map((label) =>
              <th scope="col" key={label} className="px-3 py-2">{label}</th>)}
          </tr></thead>
          <tbody>{plan.pools.map((pool) => <tr key={pool.code} className={`border-t border-slate-100 tabular-nums ${selected === pool.code ? 'bg-indigo-50/60' : ''}`}>
            <th scope="row" className="px-3 py-2 text-left">
              <button type="button" className="text-indigo-800 hover:underline" onClick={() => selectPool(selected === pool.code ? '' : pool.code)}>{pool.name}</button>
              {pool.dedicated && <span className="ml-1 text-[10px] text-amber-800">· Pisahkan dolly per item</span>}
            </th>
            <td className="px-3 py-2">{canEditCycles ? <button type="button" className="font-medium text-indigo-700 hover:underline" aria-label={`Atur siklus ${pool.name}`}
              onClick={() => { setEditing(pool); setDays(pool.cycle == null ? '' : String(pool.cycle)); setNotice(null); }}>{pool.cycle == null ? 'Isi siklus' : `${fmt(pool.cycle)} hari`}</button>
              : (pool.cycle == null ? '—' : `${fmt(pool.cycle)} hari`)}</td>
            <td className="px-3 py-2">{fmt(pool.prl || null)}</td>
            <td className="px-3 py-2">{fmt(pool.kanban || null)}</td>
            <td className="px-3 py-2 font-semibold">{pool.computed ? fmt(pool.required) : '—'}{pool.computed > 0 && pool.incomplete > 0 && ' *'}</td>
            <td className="px-3 py-2 text-emerald-800">{fmt(pool.good)}</td>
            <td className="px-3 py-2">{fmt(pool.ready)}</td>
            <td className="px-3 py-2">{fmt(pool.filled)}</td>
            <td className="px-3 py-2">{fmt(pool.outside)}</td>
            <td className="px-3 py-2">{fmt(pool.unchecked)}</td>
            <td className={`px-3 py-2 font-medium ${pool.gap > 0 ? 'text-rose-700' : ''}`}>{fmt(pool.gap)}</td>
            <td className="px-3 py-2 text-emerald-800">{fmt(pool.spare)}</td>
            <td className="px-3 py-2 text-amber-800">{pool.andon ? `${fmt(pool.andon)} item` : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      <p className="text-xs text-slate-600">Andon menandai item dengan estimasi PRL di atas standar Kanban. {missing > 0 ? '* Angka sementara karena ada data belum lengkap.' : ''}</p>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h4 className="text-sm font-semibold">Rincian per item</h4>
        <div className="flex flex-wrap gap-2">
          <select className={field} aria-label="Kategori item rencana packing" value={category} onChange={(event) => { setCategory(event.target.value); setLimit(25); }}>
            <option value="">Semua kategori</option>
            {categories.map((value) => <option key={value}>{value}</option>)}
          </select>
          <select className={`${field} max-w-52`} aria-label="Model rencana packing" value={model} onChange={(event) => { setModel(event.target.value); setLimit(25); }}>
            <option value="">Semua model</option>
            {models.map((value) => <option key={value}>{value}</option>)}
          </select>
          <select className={field} aria-label="Filter tipe packing rencana" value={selected} onChange={(event) => selectPool(event.target.value)}>
            <option value="">Semua tipe</option>
            <option value="unmapped">Tipe belum cocok</option>
            {plan.pools.map((pool) => <option key={pool.code} value={pool.code}>{pool.name}</option>)}
          </select>
          <input className={field} aria-label="Cari item rencana packing" placeholder="Cari kode atau nama item" value={query}
            onChange={(event) => { setQuery(event.target.value); setLimit(25); }} />
        </div>
      </div>
      {details.length ? <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full whitespace-nowrap text-left text-xs">
          <thead className="bg-slate-50 text-slate-700"><tr>
            {['Item', 'Model', 'Tipe packing', 'Qty bulanan', 'Qty per Pack', 'Kartu', 'PRL', 'Kanban', 'Kebutuhan', 'Catatan'].map((label, i) =>
              <th scope="col" key={label} className={`px-3 py-2 ${i > 2 && i < 9 ? 'text-right' : ''}`}>{label}</th>)}
          </tr></thead>
          <tbody>{details.slice(0, limit).map((row) => <tr key={row.code} className="border-t border-slate-100">
            <th scope="row" className="px-3 py-2 font-medium">{row.code} · {row.name} <span className="text-slate-500">({row.category || '—'})</span></th>
            <td className="px-3 py-2">{row.model || '—'}</td>
            <td className="px-3 py-2">{row.packingCode || row.typePack || '—'}</td>
            <td className="px-3 py-2 text-right tabular-nums">{row.monthlyQty == null ? '—' : `${fmt(row.monthlyQty)} · ${row.source}`}</td>
            <td className="px-3 py-2 text-right tabular-nums">{row.capacity == null ? '—' : `${fmt(row.capacity)} ${row.unit || ''}`}</td>
            {[row.cards || null, row.prl, row.kanban, row.required].map((value, i) =>
              <td key={i} className="px-3 py-2 text-right tabular-nums">{fmt(value)}</td>)}
            <td className="px-3 py-2 text-amber-800">{row.issues.join(' · ') || (row.prl !== null && row.kanban !== null && row.prl > row.kanban ? 'PRL di atas Kanban' : '—')}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="text-sm text-slate-600">Tidak ada item pada pilihan ini.</p>}
      {details.length > limit && <button type="button" className={action} onClick={() => setLimit((value) => value + 25)}>Tampilkan 25 lagi</button>}
    </>}
  </section>;
}
