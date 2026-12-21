import { useEffect, useRef, useState } from 'react';
import { formatMasterLocationLabel, isLegacyLocation } from '../utils/masterLocation';

const field = 'h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:opacity-50';
const button = `${field} font-medium hover:bg-slate-50`;
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });
const age = (timestamp) => Math.max(0, Math.floor((Date.now() - new Date(timestamp).getTime()) / 86400000));

export default function PackingReturns({ apiFetch, locations, canReturn }) {
  const [data, setData] = useState(null);
  const [standardLocations, setStandardLocations] = useState(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);
  const [selected, setSelected] = useState(null);
  const [locationId, setLocationId] = useState('');
  const [condition, setCondition] = useState('');
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const input = useRef(null);
  const locationOptions = standardLocations ?? locations.filter((row) => !isLegacyLocation(row));

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/packing-assets/outside', { signal: controller.signal })
      .then(({ assets }) => { if (!controller.signal.aborted) setData(assets); })
      .catch((error) => { if (!controller.signal.aborted) setStatus({ error: true, message: error.message }); });
    return () => controller.abort();
  }, [apiFetch, revision]);

  useEffect(() => {
    if (!canReturn) return undefined;
    const controller = new AbortController();
    apiFetch('/api/packing-assets/scan/locations', { signal: controller.signal })
      .then((rows) => { if (!controller.signal.aborted) setStandardLocations(rows); })
      .catch((error) => { if (!controller.signal.aborted) setStatus({ error: true, message: error.message }); });
    return () => controller.abort();
  }, [apiFetch, canReturn]);

  const choose = (asset) => {
    setSelected(asset);
    setCondition('');
    setStatus(null);
  };

  const findAsset = (event) => {
    event.preventDefault();
    const match = /^(?:PKA-)?([1-9]\d{0,9})$/i.exec(query.trim());
    const asset = match && data?.find((row) => row.id === Number(match[1]));
    if (asset) choose(asset);
    else setStatus({ error: true, message: 'Kode tersebut tidak ada dalam daftar wadah yang masih di luar.' });
  };

  const save = async (event) => {
    event.preventDefault();
    if (!selected || busy) return;
    setBusy(true);
    setStatus(null);
    try {
      await apiFetch('/api/packing-assets/outside/return', {
        method: 'POST',
        body: JSON.stringify({ assetId: selected.id, dispatchLineId: selected.dispatch_line_id, locationId, condition }),
      });
      setData((rows) => rows.filter((row) => row.dispatch_line_id !== selected.dispatch_line_id));
      setSelected(null);
      setCondition('');
      setQuery('');
      setStatus({ message: `${selected.asset_code} sudah diterima kembali.` });
      setRevision((value) => value + 1);
    } catch (error) {
      setStatus({ error: true, message: error.message });
      if (error.status === 404 || error.status === 409) {
        setSelected(null);
        setRevision((value) => value + 1);
      }
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!busy && status && !status.error) input.current?.focus();
  }, [busy, status]);

  const term = query.trim().toLowerCase();
  const visible = (data ?? []).filter((row) =>
    [row.asset_code, row.document_number, row.destination, row.packing_name].some((value) => value?.toLowerCase().includes(term)));

  return <section className="space-y-4 p-4 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <h3 className="font-semibold">Wadah di Customer &amp; Subcon</h3>
      <form className="flex min-w-0 flex-wrap gap-2" onSubmit={canReturn ? findAsset : (event) => event.preventDefault()}>
        <input ref={input} className={`${field} w-64 max-w-full`} aria-label="Kode aset, surat jalan, atau tujuan" placeholder="Pindai QR atau cari SJ / tujuan" autoComplete="off"
          value={query} disabled={busy} onChange={(event) => { setQuery(event.target.value); setLimit(50); }} />
        {canReturn && <button type="submit" className={button} disabled={busy || !query.trim() || !data}>Pilih kode aset</button>}
        <button type="button" className={button} disabled={busy} onClick={() => { setStatus(null); setRevision((value) => value + 1); }}>Muat ulang</button>
      </form>
    </div>
    {status && <p className={`rounded-lg px-3 py-2 text-sm ${status.error ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'}`}
      role={status.error ? 'alert' : 'status'}>{status.message}</p>}
    {canReturn && selected && <form className="flex flex-wrap items-end gap-3 rounded-lg border border-indigo-100 bg-indigo-50/40 p-3" onSubmit={save}>
      <div className="min-w-0 self-center text-sm"><strong>{selected.asset_code} · {selected.packing_name}</strong><p className="text-xs text-slate-600">{selected.destination} · {selected.document_number}</p></div>
      <label className="grid min-w-0 gap-1 text-xs font-medium">Lokasi penerimaan
        <select className={`${field} w-64 max-w-full`} required value={locationId} disabled={busy} onChange={(event) => setLocationId(event.target.value)}>
          <option value="">Pilih lokasi</option>
          {locationOptions.map((row) => <option key={row.id} value={row.id}>{formatMasterLocationLabel(row)}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-xs font-medium">Kondisi saat kembali
        <select className={field} required value={condition} disabled={busy} onChange={(event) => setCondition(event.target.value)}>
          <option value="">Pilih kondisi</option><option value="good">Baik</option><option value="damaged">Rusak / NG</option><option value="unchecked">Belum dicek</option>
        </select>
      </label>
      <button className="h-9 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white disabled:opacity-50" type="submit"
        disabled={busy || !locationId || !condition}>{busy ? 'Menyimpan…' : 'Terima wadah'}</button>
      <button className={button} type="button" disabled={busy} onClick={() => setSelected(null)}>Batal</button>
    </form>}
    {data ? (visible.length ? <>
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full whitespace-nowrap text-left text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600"><tr>
            {['Kode aset', 'Tipe packing', 'Tujuan', 'Surat jalan', 'Dikirim', 'Di luar'].map((label) =>
              <th scope="col" key={label} className="px-3 py-2">{label}</th>)}
            {canReturn && <th scope="col" className="px-3 py-2"><span className="sr-only">Aksi</span></th>}
          </tr></thead>
          <tbody>{visible.slice(0, limit).map((row) => <tr key={row.dispatch_line_id} className="border-t border-slate-100">
            <th scope="row" className="px-3 py-2 font-medium">{row.asset_code}</th>
            <td className="px-3 py-2">{row.packing_name}</td>
            <td className="px-3 py-2">{row.destination} <span className="text-xs text-slate-500">· {row.destination_type}</span></td>
            <td className="px-3 py-2">{row.document_number}</td>
            <td className="px-3 py-2">{date.format(new Date(row.dispatched_at))}</td>
            <td className="px-3 py-2 tabular-nums">{age(row.dispatched_at)} hari</td>
            {canReturn && <td className="px-3 py-2 text-right"><button className="text-indigo-700 hover:underline disabled:opacity-50" type="button" disabled={busy}
              aria-label={`Terima ${row.asset_code}`} onClick={() => choose(row)}>Terima</button></td>}
          </tr>)}</tbody>
        </table>
      </div>
      {visible.length > limit && <button type="button" className={button} onClick={() => setLimit((value) => value + 50)}>Tampilkan 50 lagi</button>}
    </> : <p className="text-sm text-slate-600">{term ? 'Tidak ada wadah sesuai pencarian.' : 'Tidak ada wadah MRP yang masih di luar.'}</p>)
      : !status && <p role="status" className="text-sm text-slate-600">Memuat daftar wadah…</p>}
  </section>;
}
