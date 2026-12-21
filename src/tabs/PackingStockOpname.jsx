import { useEffect, useRef, useState } from 'react';
import { Camera, ScanLine, X } from 'lucide-react';
import { formatMasterLocationLabel, isLegacyLocation } from '../utils/masterLocation';

const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-indigo-500 focus:outline-none disabled:opacity-50';
const button = `${field} inline-flex shrink-0 items-center justify-center gap-1.5 font-medium hover:bg-slate-50`;

export default function PackingStockOpname({ apiFetch, selected, locations, activeCode, conditionLabels, saving, onAdd, onSave }) {
  const [code, setCode] = useState('');
  const [condition, setCondition] = useState('');
  const [locationId, setLocationId] = useState('');
  const [reading, setReading] = useState(false);
  const [camera, setCamera] = useState(false);
  const [message, setMessage] = useState(null);
  const input = useRef(null);
  const video = useRef(null);
  const read = useRef(null);
  const lookup = useRef(null);
  const canMap = selected.length > 0 && selected.every((asset) => !asset.location_id && !asset.kanban_id);

  useEffect(() => () => lookup.current?.abort(), []);

  const add = async (value) => {
    if (saving || lookup.current) return;
    if (!/^(?:PKA-)?[1-9]\d{0,9}$/i.test(value.trim())) {
      setMessage({ error: true, text: 'Pindai QR aset atau masukkan kode seperti PKA-123.' });
      return;
    }
    const controller = new AbortController();
    lookup.current = controller;
    setReading(true);
    setMessage(null);
    try {
      const { assets } = await apiFetch(`/api/packing-assets?asset=${encodeURIComponent(value.trim())}`, { signal: controller.signal });
      if (controller.signal.aborted) return;
      const asset = assets[0];
      if (!asset) throw new Error('Aset packing aktif tidak ditemukan.');
      if (asset.dispatch_line_id) throw new Error('Wadah masih berada di customer atau subcon. Catat pengembaliannya terlebih dahulu.');
      if (activeCode && asset.packing_code !== activeCode) throw new Error('Kode ini berasal dari tipe packing lain.');
      if (selected.some((row) => row.id === asset.id)) {
        setMessage({ text: `${asset.asset_code} sudah dipilih.` });
      } else {
        onAdd(asset);
        setMessage({ text: `${asset.asset_code} ditambahkan.` });
      }
      setCode('');
    } catch (error) {
      if (!controller.signal.aborted) setMessage({ error: true, text: error.message });
    } finally {
      lookup.current = null;
      if (!controller.signal.aborted) {
        setReading(false);
      }
    }
  };

  useEffect(() => {
    read.current = add;
  });

  useEffect(() => {
    if (!camera) return undefined;
    let disposed = false;
    let scanner;
    const surface = video.current;
    import('qr-scanner').then(async ({ default: QrScanner }) => {
      if (disposed) return;
      scanner = new QrScanner(surface, ({ data }) => {
        if (disposed) return;
        disposed = true;
        setCamera(false);
        setCode(data);
        void read.current(data);
      }, { returnDetailedScanResult: true, preferredCamera: 'environment' });
      await scanner.start();
    }).catch(() => {
      if (disposed) return;
      setCamera(false);
      setMessage({ error: true, text: 'Kamera gagal dibuka. Gunakan scanner eksternal atau ketik kode aset.' });
    });
    return () => {
      disposed = true;
      scanner?.destroy();
    };
  }, [camera]);

  useEffect(() => {
    if (!reading && !camera && !saving && message) input.current?.focus();
  }, [reading, camera, saving, message]);

  return (
    <section className="space-y-3 border-b border-slate-200 bg-slate-50/60 px-4 py-4 sm:px-6">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Stok Opname Packing</h3>
        <p className="mt-1 text-xs text-slate-600">Pilih unit dari satu tipe, lalu simpan kondisi hasil pemeriksaan.</p>
      </div>
      <form className="flex flex-wrap items-center gap-2" onSubmit={(event) => { event.preventDefault(); void add(code); }}>
        <div className="relative flex w-64 max-w-full">
          <ScanLine size={16} className="pointer-events-none absolute left-3 top-2.5 text-slate-500" aria-hidden="true" />
          <input ref={input} className={`${field} w-full pl-9`} aria-label="Pindai atau ketik kode aset"
            placeholder="Pindai atau ketik PKA-123" value={code} onChange={(event) => setCode(event.target.value)}
            disabled={saving || reading || camera} autoComplete="off" />
        </div>
        <button type="submit" className={button} disabled={!code.trim() || saving || reading || camera}>Tambah</button>
        <button type="button" className={button} disabled={saving || reading} onClick={() => setCamera(!camera)}>
          {camera ? <X size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
          {camera ? 'Tutup kamera' : 'Kamera'}
        </button>
      </form>
      {camera && <video ref={video} className="w-full max-w-sm rounded-lg bg-slate-950" playsInline muted />}
      {message && <p className={`text-xs ${message.error ? 'text-red-700' : 'text-indigo-700'}`} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
      {selected.length > 0 && <form className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-3" onSubmit={(event) => {
        event.preventDefault();
        setMessage(null);
        void onSave(condition, canMap ? locationId : '');
      }}>
        <label className="grid gap-1 text-xs font-medium text-slate-700">Kondisi hasil cek
          <select required className={field} value={condition} disabled={saving} onChange={(event) => setCondition(event.target.value)}>
            <option value="">Pilih kondisi</option>
            {Object.entries(conditionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {canMap && <label className="grid min-w-0 max-w-full gap-1 text-xs font-medium text-slate-700">Lokasi fisik (opsional)
          <select className={`${field} w-80 max-w-full`} value={locationId} disabled={saving} onChange={(event) => setLocationId(event.target.value)}>
            <option value="">Tetap global</option>
            {locations.filter((row) => !isLegacyLocation(row)).map((row) =>
              <option key={row.id} value={row.id}>{formatMasterLocationLabel(row)}</option>)}
          </select>
        </label>}
        <button type="submit" className="h-9 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          disabled={!condition || saving || reading || camera}>
          {saving ? 'Menyimpan…' : `Simpan ${selected.length.toLocaleString('id-ID')} unit`}
        </button>
      </form>}
    </section>
  );
}
