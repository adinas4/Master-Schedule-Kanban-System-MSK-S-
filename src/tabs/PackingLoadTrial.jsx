import { useState } from 'react';
import { formatPackingSize } from '../../server/lib/packing-fit';

const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm disabled:opacity-50';
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });

export default function PackingLoadTrial({ proposal, packings, apiFetch, busy, onSave }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [image, setImage] = useState(null);
  const [reading, setReading] = useState(false);
  const [form, setForm] = useState(null);
  const { trial } = proposal;
  const canRecord = ['pending', 'verified'].includes(proposal.status);
  const options = packings.filter((row) => proposal.proposed_packing
    ? row.code === proposal.proposed_packing
    : (!row.specifications?.type || row.specifications.type === proposal.fit.packing.kind));

  const open = () => {
    setForm({
      packingCode: trial?.packing_code ?? proposal.proposed_packing ?? '',
      size: (trial?.size ?? proposal.fit.packing.size).map(String),
      actualQty: '', loadedKg: '', result: '', note: '', photo: null,
    });
    setError('');
    setEditing(true);
  };
  const change = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const upload = (event) => {
    const file = event.target.files?.[0];
    setForm((current) => ({ ...current, photo: null }));
    setError('');
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 4 * 1024 * 1024) {
      setError('Gunakan foto JPG, PNG, atau WebP maksimal 4 MB.');
      return;
    }
    const reader = new FileReader();
    setReading(true);
    reader.onload = () => {
      setForm((current) => ({ ...current, photo: reader.result }));
      setReading(false);
    };
    reader.onerror = () => { setReading(false); setError('Foto gagal dibaca. Pilih ulang file.'); };
    reader.readAsDataURL(file);
  };

  const save = async (event) => {
    event.preventDefault();
    if (reading || busy) return;
    setError('');
    const saved = await onSave({
      ...form, size: form.size.map(Number), actualQty: Number(form.actualQty), loadedKg: Number(form.loadedKg),
    });
    if (saved) {
      setEditing(false);
      setImage(null);
    }
  };

  const openPhoto = async () => {
    setError('');
    try {
      setImage(await apiFetch(`/api/packing-assets/standard-proposals/${proposal.id}/trials/${trial.id}/photo`));
    } catch (failure) {
      setError(failure.message);
    }
  };

  return <section className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/40 p-3 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h5 className="text-sm font-semibold text-indigo-950">Uji muat fisik</h5>
      {canRecord && !editing && <button type="button" className={`${field} font-semibold text-indigo-700`} disabled={busy || !options.length} onClick={open}>
        {trial ? 'Tambah hasil uji' : 'Catat hasil uji'}
      </button>}
    </div>
    {trial ? <div className="space-y-2 text-sm">
      <p><span className={`rounded-full px-2 py-1 text-xs font-semibold ${trial.result === 'pass' ? 'bg-emerald-100 text-emerald-900' : 'bg-rose-100 text-rose-900'}`}>
        {trial.result === 'pass' ? 'Lulus' : 'Tidak lulus'}
      </span> <strong>{trial.packing_code}</strong> · {formatPackingSize(trial.size)} · {number.format(trial.actual_qty)} {proposal.unit} · {number.format(trial.loaded_kg)} kg isi bersih</p>
      <p className="text-xs text-slate-600">{[date.format(new Date(trial.created_at)), trial.operator, trial.note].filter(Boolean).join(' · ')}</p>
      {trial.has_photo && (image ? <img src={image.photo} alt={`Foto susunan uji muat ${proposal.item_code}`} className="max-h-80 max-w-full rounded-lg border border-slate-200 object-contain" />
        : <button type="button" className={`${field} font-medium text-indigo-700`} onClick={openPhoto}>Lihat foto uji muat</button>)}
    </div> : <p className="text-xs text-slate-600">Belum ada hasil uji fisik.</p>}
    {canRecord && !options.length && <p className="text-xs text-amber-900">Daftarkan tipe packing uji di Master Packing, lalu muat ulang daftar.</p>}
    {editing && <form className="space-y-3" onSubmit={save}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <label className="grid gap-1 text-xs font-medium">Tipe packing uji
          <select required className={field} value={form.packingCode} onChange={change('packingCode')} disabled={busy}>
            <option value="">Pilih Master Packing</option>
            {options.map((row) => <option key={row.code} value={row.code}>{row.code} · {row.name}</option>)}
          </select>
        </label>
        {['Panjang', 'Lebar', 'Tinggi'].map((axis, index) => <label key={axis} className="grid gap-1 text-xs font-medium">{axis} dalam hasil ukur (mm)
          <input required className={field} type="number" min="0.001" max="100000" step="any" value={form.size[index]} disabled={busy}
            onChange={(event) => setForm((current) => ({ ...current, size: current.size.map((value, i) => i === index ? event.target.value : value) }))} />
        </label>)}
        <label className="grid gap-1 text-xs font-medium">Isi aktual ({proposal.unit})
          <input required className={field} type="number" min={proposal.unit === 'kg' ? '0.001' : '1'} max="100000" step={proposal.unit === 'kg' ? '0.001' : '1'}
            value={form.actualQty} onChange={change('actualQty')} disabled={busy} />
        </label>
        <label className="grid gap-1 text-xs font-medium">Berat isi bersih (kg)
          <input required className={field} type="number" min="0.001" max="100000" step="0.001" value={form.loadedKg} onChange={change('loadedKg')} disabled={busy} />
        </label>
        <label className="grid gap-1 text-xs font-medium">Hasil uji
          <select required className={field} value={form.result} onChange={change('result')} disabled={busy}>
            <option value="">Pilih hasil</option><option value="pass">Lulus</option><option value="fail">Tidak lulus</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium sm:col-span-2">Foto susunan {form.result === 'pass' && '(wajib)'}
          <input className="min-w-0 text-sm" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={upload} disabled={busy || reading} />
        </label>
      </div>
      <label className="grid gap-1 text-xs font-medium">Catatan hasil uji
        <textarea className="min-h-16 rounded-lg border border-slate-300 bg-white p-2 text-sm" value={form.note} maxLength={800} onChange={change('note')} disabled={busy} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="h-9 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
          disabled={busy || reading || (form.result === 'pass' && !form.photo)}>Simpan hasil uji</button>
        <button type="button" className={field} disabled={busy || reading} onClick={() => { setEditing(false); setError(''); }}>Batal</button>
      </div>
    </form>}
    {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
  </section>;
}
