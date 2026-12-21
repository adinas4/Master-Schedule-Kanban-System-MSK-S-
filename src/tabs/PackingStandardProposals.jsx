import { useEffect, useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { formatPackingSize, packingDimensions } from '../../server/lib/packing-fit';
import PackingFitDiagram from '../components/PackingFitDiagram';
import PackingLoadTrial from './PackingLoadTrial';

const field = 'h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm disabled:opacity-50';
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeZone: 'Asia/Jakarta' });
const statuses = {
  pending: ['Menunggu review', 'bg-amber-50 text-amber-900'],
  verified: ['Terverifikasi', 'bg-emerald-50 text-emerald-900'],
  rejected: ['Ditolak', 'bg-rose-50 text-rose-900'],
  applied: ['Sudah diterapkan', 'bg-indigo-50 text-indigo-900'],
};

export default function PackingStandardProposals({ apiFetch, canReview }) {
  const [status, setStatus] = useState('pending');
  const [before, setBefore] = useState(null);
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);
  const [reviewNote, setReviewNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const [packings, setPackings] = useState([]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    if (before !== null) params.set('before', before);
    apiFetch(`/api/packing-assets/standard-proposals?${params}`, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setSelected((current) => current && (result.proposals.find((row) => row.id === current.id) ?? null));
      })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message || 'Pengajuan gagal dimuat.'); });
    return () => controller.abort();
  }, [apiFetch, status, before, revision]);

  useEffect(() => {
    const controller = new AbortController();
    apiFetch('/api/packing-assets/standard-proposals/options', { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setPackings(result.packings); })
      .catch((failure) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [apiFetch, revision]);

  const reload = () => { setData(null); setError(''); setRevision((value) => value + 1); };
  const open = (row) => { setSelected(row); setReviewNote(''); setError(''); };
  const send = async (suffix, method, body) => apiFetch(`/api/packing-assets/standard-proposals/${selected.id}${suffix}`, {
    method, body: JSON.stringify(body),
  });
  const saveTrial = async (trial) => {
    if (!selected || saving) return false;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await send('/trials', 'POST', trial);
      setNotice('Hasil uji muat tersimpan.');
      reload();
      return true;
    } catch (failure) {
      setError(failure.message);
      return false;
    } finally {
      setSaving(false);
    }
  };
  const review = async (decision) => {
    if (!selected || saving) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      await send('', 'PATCH', { status: decision, note: reviewNote, trialId: selected.trial?.id });
      setNotice(`Pengajuan #${selected.id} ${decision === 'verified' ? 'terverifikasi' : 'ditolak'}.`);
      setSelected(null);
      setStatus(decision);
      setBefore(null);
      reload();
    } catch (failure) {
      setError(failure.message);
      if (failure.status === 409) {
        setRevision((value) => value + 1);
        setSelected(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const activate = async () => {
    if (!selected || saving || !window.confirm(`Aktifkan ${selected.trial.packing_code} dengan isi ${number.format(selected.trial.actual_qty)} ${selected.unit} untuk ${selected.item_code} mulai hari ini?`)) return;
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const result = await send('/apply', 'POST', { trialId: selected.trial.id });
      setNotice(`Standar ${selected.item_code} aktif sejak ${date.format(new Date(result.effective_date))}.`);
      setSelected(null);
      setStatus('applied');
      setBefore(null);
      reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  };
  const trialApproved = selected?.status === 'verified' && Boolean(selected.trial?.id) && selected.trial.id === selected.reviewed_trial_id
    && selected.trial.result === 'pass';
  const needsReview = selected && ['pending', 'verified'].includes(selected.status) && !trialApproved;
  const missingSpecifications = packings.filter((row) => row.item_count > 0 &&
    (!row.specifications?.type || !packingDimensions(row.specifications, 'inner').every(Boolean) || !(Number(row.specifications?.maxLoadKg) > 0)));

  return <section className="space-y-4 p-4 sm:p-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 font-semibold"><ClipboardList size={17} className="text-indigo-700" aria-hidden="true" />Pengajuan Standar Packing</h3>
        <p className="mt-1 text-xs text-slate-600">Catat uji muat, setujui hasilnya, lalu aktifkan standar part.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <select className={field} aria-label="Filter status pengajuan" value={status} disabled={saving} onChange={(event) => {
          setData(null); setError(''); setStatus(event.target.value); setBefore(null); setSelected(null);
        }}>
          {Object.entries(statuses).map(([value, [label]]) => <option key={value} value={value}>{label}</option>)}
          <option value="">Semua status</option>
        </select>
        <button type="button" className={field} disabled={saving} onClick={reload}>Muat ulang</button>
      </div>
    </div>
    {error && <p role="alert" className="rounded-lg bg-rose-50 p-2 text-sm text-rose-800">{error}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{notice}</p>}
    {missingSpecifications.length > 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-950">
      Prioritas kelengkapan Master Packing · {missingSpecifications.slice(0, 3).map((row) => `${row.name} (${number.format(row.item_count)} part)`).join(' · ')}.
      Lengkapi jenis, ukuran dalam, dan batas muatan.
    </p>}
    {data?.proposals.length > 0 ? <div className="overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full whitespace-nowrap text-left text-xs">
        <thead className="bg-slate-50 text-slate-700"><tr>
          {['Part', 'Kategori / model', 'Standar lama', 'Usulan', 'Status', 'Diajukan', ''].map((label, index) =>
            <th className="px-3 py-2" scope="col" key={index}>{label || <span className="sr-only">Aksi</span>}</th>)}
        </tr></thead>
        <tbody>{data.proposals.map((row) => <tr className="border-t border-slate-100" key={row.id}>
          <th scope="row" className="px-3 py-2 font-semibold">{row.item_code} · {row.item_name}</th>
          <td className="px-3 py-2">{[row.category, row.model].filter(Boolean).join(' · ')}</td>
          <td className="px-3 py-2">{[row.previous_packing, Number(row.previous_qty) > 0 && `${number.format(row.previous_qty)} ${row.unit}`].filter(Boolean).join(' · ') || '—'}</td>
          <td className="px-3 py-2 font-medium">{row.status === 'applied' ? row.trial.packing_code : row.proposed_name} · {number.format(row.status === 'applied' ? row.trial.actual_qty : row.proposed_qty)} {row.unit}</td>
          <td className="px-3 py-2"><span className={`rounded-full px-2 py-1 ${statuses[row.status][1]}`}>{statuses[row.status][0]}</span></td>
          <td className="px-3 py-2">{[date.format(new Date(row.created_at)), row.creator_name].filter(Boolean).join(' · ')}</td>
          <td className="px-3 py-2 text-right"><button type="button" className="font-semibold text-indigo-700 hover:underline disabled:opacity-50" disabled={saving}
            aria-label={`Lihat pengajuan ${row.item_code}`} onClick={() => open(row)}>Detail</button></td>
        </tr>)}</tbody>
      </table>
    </div> : <p className="text-sm text-slate-600">{data ? 'Belum ada pengajuan untuk status ini.' : error ? '' : 'Memuat pengajuan…'}</p>}
    {(before !== null || data?.nextBefore != null) && <div className="flex flex-wrap gap-2">
      <button type="button" className={field} disabled={saving || before === null} onClick={() => { setData(null); setSelected(null); setError(''); setBefore(null); }}>Halaman pertama</button>
      <button type="button" className={field} disabled={saving || data?.nextBefore == null} onClick={() => { setBefore(data.nextBefore); setData(null); setSelected(null); setError(''); }}>Berikutnya</button>
    </div>}
    {selected && <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="font-semibold">Pengajuan #{selected.id} · {selected.item_code}</h4>
        <button type="button" className={field} disabled={saving} onClick={() => setSelected(null)}>Tutup detail</button>
      </div>
      <p className="text-xs text-slate-600">Part {formatPackingSize(selected.fit.measurements.size)} · {number.format(selected.fit.measurements.weight)} kg per unit ukur</p>
      <PackingFitDiagram unit={selected.unit} standard={selected.previous_qty} option={{
        ...selected.fit.packing, name: selected.proposed_name, qty: Number(selected.proposed_qty),
        kg: selected.fit.packing.load, maxLoad: selected.fit.packing.limit,
      }} />
      {selected.reason && <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm"><strong>Alasan pengajuan</strong><br />{selected.reason}</p>}
      {selected.reviewed_at && <p className="whitespace-pre-wrap text-sm text-slate-700">{[statuses[selected.status][0], selected.reviewer_name, date.format(new Date(selected.reviewed_at)), selected.review_note].filter(Boolean).join(' · ')}</p>}
      <PackingLoadTrial key={selected.id} proposal={selected} packings={packings} apiFetch={apiFetch} busy={saving} onSave={saveTrial} />
      {selected.status === 'applied' && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
        Standar aktif sejak {date.format(new Date(selected.effective_date))} · {selected.trial.packing_code} · {number.format(selected.trial.actual_qty)} {selected.unit}
        {selected.activator_name && ` · ${selected.activator_name}`}
      </p>}
      {canReview && trialApproved && <button type="button" className="h-9 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
        disabled={saving} onClick={activate}>Aktifkan standar di Master Item</button>}
      {canReview && needsReview && <div className="space-y-2">
        <label className="grid gap-1 text-xs font-medium">Catatan review
          <textarea className="min-h-16 rounded-lg border border-slate-300 p-2 text-sm" value={reviewNote} maxLength={800} disabled={saving} onChange={(event) => setReviewNote(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="h-9 rounded-lg bg-emerald-700 px-3 text-sm font-semibold text-white disabled:opacity-50"
            disabled={saving || selected.trial?.result !== 'pass'} onClick={() => review('verified')}>Setujui hasil uji</button>
          <button type="button" className={`${field} font-semibold text-rose-700`} disabled={saving} onClick={() => review('rejected')}>Tolak usulan</button>
        </div>
      </div>}
    </div>}
  </section>;
}
