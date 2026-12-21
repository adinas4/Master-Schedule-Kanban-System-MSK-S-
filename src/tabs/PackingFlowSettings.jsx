import { useEffect, useState } from 'react';

const labels = { internal: 'Transfer Childpart internal', customer: 'Kirim ke Customer', subcon: 'Kirim ke Subcon' };
const parties = { mrp: 'MRP', customer: 'Customer', subcon: 'Subcon' };
const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:opacity-50';
const initial = { flow: 'internal', partnerId: '', itemCode: '', packingCode: '', qtyPerPack: '', cycleDays: '', owner: 'mrp', providedBy: 'mrp', active: true };
const number = new Intl.NumberFormat('id-ID');

export default function PackingFlowSettings({ apiFetch }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [editing, setEditing] = useState(false);
  const [filter, setFilter] = useState('');
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/packing-assets/flow-standards', { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setData(result); })
      .catch((error) => { if (!controller.signal.aborted) setNotice({ error: true, text: error.message }); });
    return () => controller.abort();
  }, [apiFetch, revision]);

  const setField = (key) => (event) => {
    const value = event.target.type === 'checkbox' ? event.target.checked : event.target.value;
    setForm((current) => key === 'flow' ? { ...current, flow: value, partnerId: '', itemCode: '', owner: 'mrp', providedBy: 'mrp' }
      : { ...current, [key]: value });
  };
  const save = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await apiFetch('/api/packing-assets/flow-standards', { method: 'PUT', body: JSON.stringify({
        ...form, qtyPerPack: Number(form.qtyPerPack), cycleDays: Number(form.cycleDays),
      }) });
      setForm(null);
      setNotice({ text: 'Standar Packing per alur tersimpan.' });
      setRevision((value) => value + 1);
    } catch (error) {
      setNotice({ error: true, text: error.message });
    } finally {
      setBusy(false);
    }
  };
  const edit = (row) => {
    setEditing(true);
    setForm({ flow: row.flow, partnerId: row.partner_id, itemCode: row.item_code, packingCode: row.packing_code,
      qtyPerPack: row.qty_per_pack, cycleDays: row.cycle_days, owner: row.owner, providedBy: row.provided_by, active: row.active });
  };
  const items = data?.items.filter((item) => form?.flow !== 'internal' || item.category === 'Childpart') ?? [];
  const options = form?.flow === 'customer' ? data?.customers : data?.subcons;
  const rows = data?.rules.filter((row) => !filter || row.flow === filter) ?? [];

  return <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h3 className="text-sm font-semibold">Standar Packing per Alur</h3>
        <p className="mt-1 text-xs text-slate-600">Atur tipe, Qty per Pack, siklus, pemilik, dan sumber modal untuk setiap part dan tujuan.</p></div>
      <div className="flex gap-2">
        <select className={field} aria-label="Filter alur packing" value={filter} onChange={(event) => setFilter(event.target.value)}>
          <option value="">Semua alur</option>{Object.entries(labels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
        <button type="button" disabled={!data || busy} className="h-9 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
          onClick={() => { setEditing(false); setForm({ ...initial, flow: filter || 'internal' }); setNotice(null); }}>Tambah standar</button>
      </div>
    </div>
    {notice && <p role={notice.error ? 'alert' : 'status'} className={`text-sm ${notice.error ? 'text-rose-700' : 'text-emerald-700'}`}>{notice.text}</p>}
    {form && <form onSubmit={save} className="space-y-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3">
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="grid gap-1 text-xs font-medium">Alur
          <select className={field} value={form.flow} onChange={setField('flow')} disabled={editing}>
            {Object.entries(labels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
          </select>
        </label>
        {form.flow !== 'internal' && <label className="grid gap-1 text-xs font-medium">Tujuan
          <select className={field} value={form.partnerId} onChange={setField('partnerId')} required disabled={editing}>
            <option value="">Pilih tujuan</option>{options?.map((row) => <option value={row.id} key={row.id}>{row.id} · {row.name}</option>)}
          </select>
        </label>}
        <label className="grid gap-1 text-xs font-medium">Kode part
          <input className={field} list="packing-flow-items" value={form.itemCode} onChange={setField('itemCode')} required disabled={editing} />
          <datalist id="packing-flow-items">{items.map((item) => <option key={item.code} value={item.code}>{item.name}</option>)}</datalist>
        </label>
        <label className="grid gap-1 text-xs font-medium">Tipe packing
          <select className={field} value={form.packingCode} onChange={setField('packingCode')} required>
            <option value="">Pilih tipe</option>{data.packings.map((row) => <option value={row.code} key={row.code}>{row.code} · {row.name}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">Qty per Pack
          <input className={field} type="number" min="0.001" max="100000" step="any" value={form.qtyPerPack} onChange={setField('qtyPerPack')} required />
        </label>
        <label className="grid gap-1 text-xs font-medium">Siklus packing (hari kerja)
          <input className={field} type="number" min="0.01" max="365" step="any" value={form.cycleDays} onChange={setField('cycleDays')} required />
        </label>
        {[['owner', 'Pemilik'], ['providedBy', 'Penyedia / sumber modal']].map(([key, label]) => <label key={key} className="grid gap-1 text-xs font-medium">{label}
          <select className={field} value={form[key]} onChange={setField(key)}>
            {(form.flow === 'internal' ? ['mrp'] : ['mrp', form.flow]).map((id) => <option value={id} key={id}>{parties[id]}</option>)}
          </select>
        </label>)}
        <label className="flex items-center gap-2 self-end py-2 text-xs"><input type="checkbox" checked={form.active} onChange={setField('active')} /> Aktif</label>
      </fieldset>
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="h-9 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white disabled:opacity-50">Simpan standar</button>
        <button type="button" disabled={busy} className={field} onClick={() => setForm(null)}>Batal</button>
      </div>
    </form>}
    {rows.length ? <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full whitespace-nowrap text-left text-xs">
        <thead className="bg-slate-50"><tr>{['Alur / tujuan', 'Part', 'Tipe packing', 'Qty per Pack', 'Siklus', 'Pemilik', 'Penyedia / modal', 'Status', 'Aksi'].map((label) => <th key={label} scope="col" className="px-3 py-2">{label}</th>)}</tr></thead>
        <tbody>{rows.map((row) => <tr className="border-t border-slate-100" key={JSON.stringify([row.flow, row.partner_id, row.item_code])}>
          <td className="px-3 py-2">{labels[row.flow]}{row.partner_id ? ` · ${row.partner_name}` : ''}</td>
          <th scope="row" className="px-3 py-2 font-medium">{row.item_code} · {row.item_name}</th>
          <td className="px-3 py-2">{row.packing_name}</td><td className="px-3 py-2">{number.format(row.qty_per_pack)} {row.unit}</td>
          <td className="px-3 py-2">{number.format(row.cycle_days)} hari</td>
          <td className="px-3 py-2">{parties[row.owner]}</td><td className="px-3 py-2">{parties[row.provided_by]}</td>
          <td className="px-3 py-2">{row.active ? 'Aktif' : 'Nonaktif'}</td>
          <td className="px-3 py-2"><button type="button" disabled={busy} className="font-medium text-indigo-700 hover:underline" onClick={() => edit(row)}>Edit</button></td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="text-sm text-slate-600">{data ? 'Belum ada standar untuk alur ini.' : notice?.error ? '' : 'Memuat standar packing…'}</p>}
  </section>;
}
