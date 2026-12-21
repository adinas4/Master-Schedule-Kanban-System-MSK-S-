import React, { useEffect, useState } from 'react';
import { Building2, CheckCircle2, Loader2, Save, ShieldCheck, Truck, UserRound } from 'lucide-react';

const inputClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-100 disabled:bg-slate-100';
const initialVehicle = {
  truckId: '',
  plateNumber: '',
  truckType: '',
  capacityKg: '',
  capacityCbm: '',
  driverName: '',
  driverPhone: '',
};

const Field = ({ label, required = false, hint, children }) => (
  <label className="block space-y-1.5">
    <span className="text-xs font-bold text-slate-700">{label}{required && <span className="text-red-500"> *</span>}</span>
    {children}
    {hint && <span className="block text-[11px] text-slate-500">{hint}</span>}
  </label>
);

export default function PublicTruckRequestPage({ token, apiFetch }) {
  const [request, setRequest] = useState(null);
  const [form, setForm] = useState({ submitterName: '', ...initialVehicle });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const data = await apiFetch(`/api/public/logistics/truck-request/${encodeURIComponent(token)}`);
        if (active) setRequest(data);
      } catch (loadError) {
        if (active) setError(loadError?.message || 'Link permintaan data armada tidak dapat dibuka.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [apiFetch, token]);

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    setSuccess(null);
    try {
      const result = await apiFetch(`/api/public/logistics/truck-request/${encodeURIComponent(token)}`, {
        method: 'POST',
        body: form,
      });
      setSuccess(result);
      const refreshed = await apiFetch(`/api/public/logistics/truck-request/${encodeURIComponent(token)}`);
      setRequest(refreshed);
      setForm((current) => ({ submitterName: current.submitterName, ...initialVehicle }));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (submitError) {
      setError(submitError?.message || 'Data armada gagal dikirim.');
    } finally {
      setSubmitting(false);
    }
  };

  const editVehicle = (vehicle) => {
    setSuccess(null);
    setError('');
    setForm({
      truckId: vehicle.id,
      submitterName: vehicle.submitter_name || form.submitterName,
      plateNumber: vehicle.plate_number || '',
      truckType: vehicle.truck_type || '',
      capacityKg: vehicle.capacity_kg ?? '',
      capacityCbm: vehicle.capacity_cbm ?? '',
      driverName: vehicle.driver_name || '',
      driverPhone: vehicle.driver_phone || '',
    });
    window.scrollTo({ top: 420, behavior: 'smooth' });
  };

  const cancelEdit = () => setForm((current) => ({ submitterName: current.submitterName, ...initialVehicle }));

  if (loading) {
    return <div className="flex min-h-screen items-center justify-center gap-2 bg-slate-50 text-sm text-slate-600"><Loader2 className="animate-spin" size={20} />Memeriksa link permintaan...</div>;
  }

  if (!request) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-5">
        <div className="w-full max-w-lg rounded-2xl border border-red-200 bg-white p-7 text-center shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600"><Truck size={28} /></div>
          <h1 className="mt-4 text-xl font-black text-slate-900">Link tidak dapat digunakan</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">{error || 'Link tidak ditemukan, sudah dicabut, atau masa berlakunya berakhir.'}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-7 sm:py-10">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        <header className="bg-slate-950 px-5 py-6 text-white sm:px-8">
          <div className="flex items-start gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-500"><Truck size={25} /></span>
            <div>
              <div className="text-xs font-bold uppercase tracking-[0.18em] text-amber-400">Monitoring Supplier · Logistics</div>
              <h1 className="mt-1 text-2xl font-black">Form Data Armada</h1>
              <p className="mt-1 text-sm leading-6 text-slate-300">Lengkapi satu kendaraan beserta data driver. Form dapat dikirim kembali untuk kendaraan berikutnya.</p>
            </div>
          </div>
        </header>

        <div className="space-y-5 p-5 sm:p-8">
          <div className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:grid-cols-2">
            <div className="flex items-center gap-3"><Building2 className="text-amber-600" size={21} /><div><div className="text-[10px] font-bold uppercase text-amber-700">Perusahaan sesuai Master Supplier</div><div className="font-black text-slate-900">{request.supplier_name}</div></div></div>
            <div className="flex items-center gap-3 sm:justify-end"><ShieldCheck className="text-emerald-600" size={21} /><div className="sm:text-right"><div className="text-[10px] font-bold uppercase text-slate-500">Link berlaku sampai</div><div className="text-sm font-bold text-slate-800">{new Date(request.expires_at).toLocaleString('id-ID')}</div></div></div>
          </div>

          {success && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-800">
              <div className="flex items-center gap-2 font-black"><CheckCircle2 size={20} />Data armada berhasil dikirim</div>
              <p className="mt-1 text-sm">{success.truck?.plateNumber} · {success.truck?.truckType} sudah tercatat. Silakan isi kembali jika masih ada kendaraan lain.</p>
            </div>
          )}
          {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</div>}

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-black text-slate-900">Armada yang Sudah Dikirim</h2>
                <p className="mt-1 text-xs text-slate-500">Satu link dapat digunakan berulang untuk menambah armada. Klik Edit untuk memperbarui jawaban.</p>
              </div>
              <span className="rounded-full bg-slate-950 px-3 py-1.5 text-xs font-black text-white">{request.vehicle_count || 0} armada</span>
            </div>
            {(request.vehicles || []).length === 0 ? (
              <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-white px-4 py-6 text-center text-sm text-slate-500">Belum ada data armada yang dikirim melalui link ini.</div>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {request.vehicles.map((vehicle) => (
                  <div key={vehicle.id} className="rounded-lg border border-slate-200 bg-white p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div><div className="font-black text-slate-900">{vehicle.plate_number}</div><div className="text-xs text-slate-500">{vehicle.truck_type} · {Number(vehicle.capacity_kg || 0).toLocaleString('id-ID')} kg</div></div>
                      <button type="button" onClick={() => editVehicle(vehicle)} className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Edit</button>
                    </div>
                    <div className="mt-2 text-xs text-slate-600">Driver: <strong>{vehicle.driver_name}</strong> · {vehicle.driver_phone}</div>
                    <div className="mt-2 text-[10px] text-slate-400">Terakhir dikirim {new Date(vehicle.submitted_at).toLocaleString('id-ID')} · {vehicle.revision_count || 1} versi</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <form onSubmit={submit} className="space-y-6">
            {form.truckId && <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800"><strong>Mode revisi: {form.plateNumber}</strong><button type="button" onClick={cancelEdit} className="rounded border border-blue-200 bg-white px-3 py-1 text-xs font-bold">Batal Edit</button></div>}
            <section>
              <h2 className="flex items-center gap-2 border-b pb-3 text-base font-black text-slate-900"><UserRound size={19} className="text-amber-600" />Penanggung Jawab Pengisian</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Nama Pengisi" required><input className={inputClass} value={form.submitterName} onChange={(e) => update('submitterName', e.target.value)} placeholder="Nama PIC supplier" required /></Field>
                <Field label="Perusahaan"><input className={inputClass} value={request.supplier_name} disabled /></Field>
              </div>
            </section>

            <section>
              <h2 className="flex items-center gap-2 border-b pb-3 text-base font-black text-slate-900"><Truck size={19} className="text-amber-600" />Data Kendaraan</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Nomor Polisi" required><input className={`${inputClass} uppercase`} value={form.plateNumber} onChange={(e) => update('plateNumber', e.target.value.toUpperCase())} placeholder="B 1234 XYZ" required /></Field>
                <Field label="Jenis / Kategori Armada" required><input className={inputClass} value={form.truckType} onChange={(e) => update('truckType', e.target.value)} placeholder="CDD, Fuso, Wingbox, Trailer" required /></Field>
                <Field label="Kapasitas Kendaraan (kg)" required><input type="number" min="1" step="0.001" className={inputClass} value={form.capacityKg} onChange={(e) => update('capacityKg', e.target.value)} placeholder="Contoh: 8000" required /></Field>
                <Field label="Kapasitas Volume (CBM)" hint="Opsional"><input type="number" min="0" step="0.001" className={inputClass} value={form.capacityCbm} onChange={(e) => update('capacityCbm', e.target.value)} placeholder="Contoh: 25" /></Field>
              </div>
            </section>

            <section>
              <h2 className="flex items-center gap-2 border-b pb-3 text-base font-black text-slate-900"><UserRound size={19} className="text-amber-600" />Data Driver</h2>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Nama Driver" required><input className={inputClass} value={form.driverName} onChange={(e) => update('driverName', e.target.value)} placeholder="Nama lengkap driver" required /></Field>
                <Field label="Nomor Telepon Driver" required><input type="tel" className={inputClass} value={form.driverPhone} onChange={(e) => update('driverPhone', e.target.value)} placeholder="08xxxxxxxxxx" required /></Field>
              </div>
            </section>

            <div className="flex flex-col-reverse gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-5 text-slate-500">Sudah terkirim melalui link ini: <strong>{request.submission_count || 0} kendaraan</strong>.</p>
              <button type="submit" disabled={submitting} className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-5 py-3 text-sm font-black text-white shadow-sm transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60">
                {submitting ? <Loader2 className="animate-spin" size={18} /> : <Save size={18} />}{submitting ? 'Mengirim...' : form.truckId ? 'Simpan Revisi Armada' : 'Kirim Data Armada'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
