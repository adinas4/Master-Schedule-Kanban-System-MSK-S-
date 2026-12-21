import { useEffect, useRef, useState } from 'react';
import { Package, X } from 'lucide-react';

const field = 'h-8 min-w-0 rounded-md border border-slate-300 bg-white px-2 text-xs disabled:opacity-50';
const button = `${field} font-medium hover:bg-slate-50`;

export default function PackingLoadFields({ apiFetch, value, onChange, packings, disabled, onChecking, flow, partner, items = [] }) {
  const [code, setCode] = useState('');
  const [packingCode, setPackingCode] = useState('');
  const [quantity, setQuantity] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [types, setTypes] = useState(null);
  const [standards, setStandards] = useState(null);
  const request = useRef(null);
  const input = useRef(null);
  const refocus = useRef(false);

  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!flow || !partner) return undefined;
    const controller = new AbortController();
    const params = new URLSearchParams({ flow, partner });
    apiFetch(`/api/packing-assets/flow-standards/match?${params}`, { signal: controller.signal })
      .then(({ rules }) => { if (!controller.signal.aborted) setStandards({ flow, partner, rules }); })
      .catch(() => { if (!controller.signal.aborted) setStandards({ flow, partner, rules: [], unavailable: true }); });
    return () => controller.abort();
  }, [apiFetch, flow, partner]);
  const chooseCustomerType = async () => {
    if (packings?.length || types) return;
    try {
      const { packings: available } = await apiFetch('/api/packing-assets/types');
      setTypes(available);
    } catch (err) {
      setError(err.message);
    }
  };

  const addAsset = async () => {
    if (disabled || request.current) return;
    const match = /^(?:PKA-)?([1-9]\d{0,9})$/i.exec(code.trim());
    if (!match || Number(match[1]) > 2147483647) {
      setError('Pindai QR aset atau ketik kode seperti PKA-123.');
      return;
    }
    if (value.assets.some((asset) => asset.id === Number(match[1]))) {
      setError('Aset ini sudah ada di daftar muat.');
      return;
    }
    if (value.assets.length >= 1000) {
      setError('Maksimal 1.000 aset per pengiriman.');
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    onChecking(true);
    setError('');
    try {
      const { assets: [asset] } = await apiFetch(`/api/packing-assets?asset=PKA-${match[1]}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!asset) throw new Error('Aset packing aktif tidak ditemukan.');
      if (asset.dispatch_line_id) throw new Error('Aset masih di customer atau subcon.');
      onChange((current) => ({ ...current, assets: [...current.assets, asset] }));
      setCode('');
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      request.current = null;
      onChecking(false);
      if (!controller.signal.aborted) {
        refocus.current = true;
        setChecking(false);
      }
    }
  };

  useEffect(() => {
    if (!checking && refocus.current) {
      refocus.current = false;
      input.current?.focus();
    }
  }, [checking]);

  const addCustomer = () => {
    const count = Number(quantity);
    if (!packingCode || !Number.isInteger(count) || count < 1 || count > 100000) {
      setError('Pilih tipe packing mitra dan isi jumlah 1–100.000 unit.');
      return;
    }
    setError('');
    onChange((current) => ({
      ...current,
      customer: [...current.customer.filter((row) => row.packingCode !== packingCode), { packingCode, quantity: count }],
    }));
    setPackingCode('');
    setQuantity('');
  };
  const options = packings?.length ? packings : (types ?? []);
  const party = flow === 'subcon' ? 'Subcon' : 'Customer';
  const liveStandards = standards?.flow === flow && standards?.partner === partner ? standards : null;
  const matches = (liveStandards?.rules ?? []).flatMap((rule) => {
    const lines = items.filter((item) => item.code === rule.item_code && Number(item.quantity) > 0);
    return lines.length ? [{ ...rule, units: lines.reduce((sum, item) => {
      const ratio = Number(item.quantity) / Number(rule.qty_per_pack);
      return sum + Math.ceil(ratio - ratio * Number.EPSILON * 4);
    }, 0) }] : [];
  });
  const partnerCounts = new Map();
  for (const row of matches.filter((rule) => rule.owner === flow)) {
    partnerCounts.set(row.packing_code, (partnerCounts.get(row.packing_code) ?? 0) + row.units);
  }

  return <fieldset disabled={disabled || checking} className="mb-3 min-w-0 space-y-2 rounded-lg border border-slate-200 p-3">
    <legend className="px-1 text-xs font-semibold text-slate-800"><span className="inline-flex items-center gap-1"><Package size={14} aria-hidden="true" />Packing saat muat</span></legend>
    <div className="flex flex-wrap items-center gap-2">
      <input ref={input} className={field} aria-label="Kode packing MRP" placeholder="Pindai atau ketik PKA-123" autoComplete="off" value={code}
        onChange={(event) => setCode(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void addAsset(); } }} />
      <button type="button" className={button} disabled={!code.trim()} onClick={addAsset}>{checking ? 'Memeriksa…' : 'Tambah packing MRP'}</button>
    </div>
    {!!value.assets.length && <ul className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
      {value.assets.map((asset) => <li key={asset.id} className="inline-flex items-center gap-1 rounded bg-indigo-50 px-2 py-1 text-xs text-indigo-900">
        {asset.asset_code} · {asset.packing_name}
        <button type="button" className="rounded p-0.5 hover:bg-indigo-100" aria-label={`Keluarkan ${asset.asset_code} dari daftar muat`}
          onClick={() => onChange((current) => ({ ...current, assets: current.assets.filter((row) => row.id !== asset.id) }))}><X size={13} aria-hidden="true" /></button>
      </li>)}
    </ul>}
    {matches.length > 0 && <div className="space-y-2 rounded-md bg-indigo-50 px-3 py-2 text-xs text-indigo-950">
      <ul className="space-y-1">{matches.map((row) => <li key={row.item_code}>
        <strong>{row.item_code} · {row.packing_name}</strong> · {row.qty_per_pack} {row.unit}/pack · {row.units} unit · siklus {row.cycle_days} hari kerja
        {' · '}Pemilik {row.owner === 'mrp' ? 'MRP' : party} · Modal {row.provided_by === 'mrp' ? 'MRP' : party}
      </li>)}</ul>
      {partnerCounts.size > 0 && <button type="button" className={button} onClick={() => onChange((current) => ({
        ...current, customer: [
          ...current.customer.filter((line) => !partnerCounts.has(line.packingCode)),
          ...[...partnerCounts].map(([packingCode, quantity]) => ({ packingCode, quantity })),
        ],
      }))}>Isi jumlah standar packing {party}</button>}
    </div>}
    {liveStandards?.unavailable && <p className="text-xs text-amber-800">Standar packing tujuan belum dapat dimuat. Rincian dapat diisi manual.</p>}
    {(packings || flow) && <>
      <div className="flex flex-wrap items-center gap-2">
        <select className={field} aria-label={`Tipe packing milik ${party}`} value={packingCode} onFocus={chooseCustomerType}
          onChange={(event) => { const type = event.target.value; setPackingCode(type); setQuantity(String(value.customer.find((row) => row.packingCode === type)?.quantity ?? '')); }}>
          <option value="">Packing milik {party}</option>
          {options.map((row) => <option key={row.code} value={row.code}>{row.code} · {row.name}</option>)}
        </select>
        <input className={`${field} w-24`} type="number" aria-label={`Jumlah packing ${party}`} placeholder="Jumlah" min="1" step="1" max="100000" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        <button type="button" className={button} disabled={!packingCode || !quantity} onClick={addCustomer}>Simpan jumlah</button>
      </div>
      {!!value.customer.length && <ul className="flex flex-wrap gap-1.5">
        {value.customer.map((row) => <li key={row.packingCode} className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs">
          {row.packingCode} · {row.quantity} unit
          <button type="button" className="rounded p-0.5 hover:bg-slate-200" aria-label={`Hapus jumlah ${row.packingCode}`}
            onClick={() => onChange((current) => ({ ...current, customer: current.customer.filter((line) => line.packingCode !== row.packingCode) }))}><X size={13} aria-hidden="true" /></button>
        </li>)}
      </ul>}
    </>}
    {error && <p className="text-xs text-rose-700" role="alert">{error}</p>}
  </fieldset>;
}
