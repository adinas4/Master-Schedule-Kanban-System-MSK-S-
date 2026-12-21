import { useEffect, useRef, useState } from 'react';
import { Camera, QrCode } from 'lucide-react';
import PackingAssetHistory from '../components/PackingAssetHistory';
import { formatMasterLocationLabel } from '../utils/masterLocation';
import { makePackingRequestId } from '../utils/packingRequestId';

const inputClass = 'h-10 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none';
const primaryClass = 'h-10 shrink-0 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';
const secondaryClass = 'inline-flex h-10 shrink-0 items-center gap-2 rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';

export default function PackingAssetScan({ apiFetch }) {
  const [code, setCode] = useState('');
  const [record, setRecord] = useState(null);
  const [action, setAction] = useState('fill');
  const [locationId, setLocationId] = useState('');
  const [locations, setLocations] = useState([]);
  const [kanban, setKanban] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cameraTarget, setCameraTarget] = useState('');
  const lookup = useRef(null);
  const request = useRef(null);
  const video = useRef(null);
  const asset = record?.asset;
  const locationNames = new Map(locations.map((row) => [row.id, formatMasterLocationLabel(row)]));

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/packing-assets/scan/locations', { signal: controller.signal })
      .then((rows) => { if (!controller.signal.aborted) setLocations(rows); })
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => {
      controller.abort();
      lookup.current?.abort();
    };
  }, [apiFetch]);

  const readAsset = async (value) => {
    const match = /^PKA-([1-9]\d{0,9})$/i.exec(value.trim());
    if (!match) {
      setError('Pindai QR aset packing atau ketik kode seperti PKA-123.');
      return;
    }
    lookup.current?.abort();
    const controller = new AbortController();
    lookup.current = controller;
    setBusy(true);
    setError('');
    setNotice('');
    setRecord(null);
    try {
      const data = await apiFetch(`/api/packing-assets/${match[1]}/history`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      setRecord(data);
      setAction(data.asset.kanban_id ? 'move' : 'fill');
      setLocationId('');
      setKanban('');
    } catch (err) {
      if (!controller.signal.aborted) setError(err.message);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const cameraRead = useRef(null);
  useEffect(() => {
    cameraRead.current = (value) => {
      setCameraTarget('');
      if (cameraTarget === 'kanban') {
        setKanban(value);
      } else {
        setCode(value);
        void readAsset(value);
      }
    };
  });

  useEffect(() => {
    if (!cameraTarget) return undefined;
    const surface = video.current;
    let cancelled = false;
    let scanner;
    import('qr-scanner').then(async ({ default: QrScanner }) => {
      if (cancelled) return;
      scanner = new QrScanner(surface, ({ data }) => {
        if (cancelled) return;
        cancelled = true;
        cameraRead.current(data);
      }, { returnDetailedScanResult: true, preferredCamera: 'environment' });
      await scanner.start();
    }).catch(() => {
      if (!cancelled) {
        setError('Kamera gagal dibuka. Gunakan scanner eksternal atau input manual.');
        setCameraTarget('');
      }
    });
    return () => { cancelled = true; scanner?.destroy(); };
  }, [cameraTarget]);

  const saveMovement = async (event) => {
    event.preventDefault();
    if (!asset || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    const payload = {
      action, version: asset.movement_version,
      locationId: action === 'move' ? locationId : undefined,
      kanban: action === 'fill' ? kanban.trim() : undefined,
    };
    const fingerprint = JSON.stringify({ id: asset.id, ...payload });
    if (request.current?.fingerprint !== fingerprint) {
      request.current = { fingerprint, id: makePackingRequestId() };
    }
    try {
      const data = await apiFetch(`/api/packing-assets/${asset.id}/movements`, {
        method: 'POST', body: JSON.stringify({ ...payload, requestId: request.current.id }),
      });
      request.current = null;
      setRecord(data);
      setAction(data.asset.kanban_id ? 'move' : 'fill');
      setLocationId('');
      setKanban('');
      setNotice('Aktivitas packing tersimpan.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <form onSubmit={(event) => { event.preventDefault(); if (!busy) void readAsset(code); }}>
          <label className="block text-sm font-semibold text-slate-900" htmlFor="packing-scan-code">Pindai QR box atau masukkan kode aset</label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input id="packing-scan-code" className={`${inputClass} min-w-32 flex-1`} value={code} onChange={(event) => { setCode(event.target.value); setRecord(null); }} placeholder="PKA-123" autoComplete="off" required disabled={busy} />
            <button className={primaryClass} type="submit" disabled={busy}><QrCode size={16} className="mr-2 inline" aria-hidden="true" />Baca aset</button>
            <button className={secondaryClass} type="button" disabled={busy} onClick={() => setCameraTarget('asset')}><Camera size={16} aria-hidden="true" />Kamera</button>
          </div>
        </form>
        {cameraTarget && <div className="space-y-2">
          <video ref={video} muted playsInline className="max-h-60 w-full rounded-lg bg-slate-900" aria-label="Kamera pemindai QR" />
          <button type="button" className={secondaryClass} onClick={() => setCameraTarget('')}>Tutup kamera</button>
        </div>}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}
        {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}
        {record?.standard && asset && <p className={`rounded-lg px-3 py-2 text-sm ${record.standard.packing_code === asset.packing_code ? 'bg-indigo-50 text-indigo-900' : 'bg-amber-50 text-amber-900'}`}>
          Standar transfer Childpart · {record.standard.packing_name} · {record.standard.qty_per_pack} {record.standard.unit}/pack · siklus {record.standard.cycle_days} hari kerja.
          {record.standard.packing_code !== asset.packing_code && ` Aset yang dipindai memakai tipe ${asset.packing_name}.`}
        </p>}
        {asset && (
          <>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
              <div className="flex justify-between gap-2">
                <strong>{asset.asset_code} · {asset.packing_name}</strong>
                <span className={asset.kanban_id ? 'font-medium text-indigo-700' : 'font-medium text-emerald-700'}>{asset.kanban_id ? 'Terisi' : 'Kosong'}</span>
              </div>
              <p className="mt-1 text-slate-700">{asset.dispatch_line_id
                ? [record.outside?.destination ?? 'Customer / Subcon', record.outside?.document_number].filter(Boolean).join(' · ')
                : locationNames.get(asset.location_id) || formatMasterLocationLabel({ ...asset, id: asset.location_id }) || 'Global — belum dipetakan'}</p>
              {asset.kanban_id && <p className="mt-1 text-slate-700">{asset.item_code} · {asset.kanban_id}</p>}
            </div>
            {asset.dispatch_line_id ? <p className="text-sm text-slate-600">Gunakan Aset &amp; QR Packing → Keluar &amp; Kembali untuk menerima wadah ini.</p>
              : <form onSubmit={saveMovement} className="space-y-3">
              <div className="grid gap-1.5 text-sm font-medium">
                <label htmlFor="packing-scan-action">Aktivitas</label>
                <select id="packing-scan-action" className={inputClass} value={action} onChange={(event) => setAction(event.target.value)} disabled={busy}>
                  {!asset.kanban_id && <option value="fill">Isi box</option>}
                  <option value="move">Pindah lokasi</option>
                  {asset.kanban_id && <option value="empty">Kosongkan box</option>}
                </select>
              </div>
              {action === 'fill' && (
                <div>
                  <label className="block text-sm font-medium" htmlFor="packing-scan-kanban">Kartu Kanban</label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <input id="packing-scan-kanban" className={`${inputClass} min-w-36 flex-1`} value={kanban} onChange={(event) => setKanban(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }} placeholder="Pindai atau ketik Kanban ID" autoComplete="off" required disabled={busy} />
                    <button className={secondaryClass} type="button" disabled={busy} onClick={() => setCameraTarget('kanban')}><Camera size={16} aria-hidden="true" />Kamera</button>
                  </div>
                </div>
              )}
              {action === 'move' && <div className="grid gap-1.5 text-sm font-medium">
                <label htmlFor="packing-scan-location">Lokasi tujuan</label>
                <select id="packing-scan-location" className={inputClass} value={locationId} onChange={(event) => setLocationId(event.target.value)} required disabled={busy}>
                  <option value="">Pilih lokasi standar</option>
                  {locations.filter((row) => row.id !== asset.location_id).map((row) => (
                    <option key={row.id} value={row.id}>{formatMasterLocationLabel(row)}</option>
                  ))}
                </select>
              </div>}
              <button className={primaryClass} type="submit" disabled={busy}>{busy ? 'Memproses…' : 'Konfirmasi aktivitas'}</button>
            </form>}
          </>
        )}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">Riwayat aset</h3>
        <PackingAssetHistory history={record?.history || []} locationLabel={(id) => locationNames.get(id) || id} />
      </div>
    </section>
  );
}
