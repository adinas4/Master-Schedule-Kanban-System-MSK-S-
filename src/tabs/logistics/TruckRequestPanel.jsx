import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Eye, EyeOff, Link2, Mail, Truck } from 'lucide-react';
import LogisticsSupplierSelect from './LogisticsSupplierSelect';

const inputClass = 'w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-amber-500 focus:ring-2 focus:ring-amber-100';
const buttonClass = 'inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50';

const describeEmailError = (error) => {
  if (/\b535\b|incorrect authentication|invalid login/i.test(error)) {
    return 'Login SMTP ditolak (535). Minta admin memeriksa akun pengirim.';
  }
  if (/ETIMEDOUT|ECONNREFUSED|ENOTFOUND|timed out|timeout/i.test(error)) {
    return 'Koneksi SMTP gagal. Minta admin menjalankan Uji SMTP di Pengaturan.';
  }
  return error;
};

export default function TruckRequestPanel({ vendors = [], apiFetch, run, busy }) {
  const [supplierId, setSupplierId] = useState(vendors[0]?.id || '');
  const [expiryDays, setExpiryDays] = useState(30);
  const [generatedLink, setGeneratedLink] = useState('');
  const [generatedRequestId, setGeneratedRequestId] = useState(null);
  const [showGeneratedLink, setShowGeneratedLink] = useState(false);
  const [historyLinks, setHistoryLinks] = useState({});
  const [visibleHistoryLinks, setVisibleHistoryLinks] = useState({});
  const [showHistory, setShowHistory] = useState(false);
  const [rows, setRows] = useState([]);
  const resolvedSupplier = supplierId || vendors[0]?.id || '';

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch('/api/logistics/truck-requests');
      setRows(Array.isArray(data) ? data : []);
    } catch {
      setRows([]);
    }
  }, [apiFetch]);

  useEffect(() => {
    let active = true;
    apiFetch('/api/logistics/truck-requests')
      .then((data) => { if (active) setRows(Array.isArray(data) ? data : []); })
      .catch(() => { if (active) setRows([]); });
    return () => { active = false; };
  }, [apiFetch]);

  const createLink = async () => {
    const data = await run(
      'truck-link',
      () => apiFetch('/api/logistics/truck-requests', {
        method: 'POST',
        body: { supplierId: resolvedSupplier, expiryDays: Number(expiryDays) },
      }),
      'Link permintaan data armada dibuat.',
    );
    if (!data?.token) return;
    setGeneratedLink(`${window.location.origin}/public/logistics/truck-request/${data.token}`);
    setGeneratedRequestId(data.id);
    setShowGeneratedLink(false);
    refresh();
  };

  const copyText = async (value) => {
    if (!value) return;
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return;
    }
    const textarea = document.createElement('textarea');
    textarea.value = value;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    textarea.remove();
  };

  const resolveHistoryLink = async (row) => {
    if (historyLinks[row.id]) return historyLinks[row.id];
    const result = await run(
      `truck-link-view-${row.id}`,
      () => apiFetch(`/api/logistics/truck-requests/${row.id}/link`),
    );
    if (!result?.token) return '';
    const value = `${window.location.origin}/public/logistics/truck-request/${result.token}`;
    setHistoryLinks((current) => ({ ...current, [row.id]: value }));
    return value;
  };

  const toggleHistoryLink = async (row) => {
    if (visibleHistoryLinks[row.id]) {
      setVisibleHistoryLinks((current) => ({ ...current, [row.id]: false }));
      return;
    }
    const value = await resolveHistoryLink(row);
    if (value) setVisibleHistoryLinks((current) => ({ ...current, [row.id]: true }));
  };

  const copyHistoryLink = async (row) => {
    const value = await resolveHistoryLink(row);
    if (value) await copyText(value);
  };

  const revoke = async (id) => {
    const result = await run(
      `revoke-truck-link-${id}`,
      () => apiFetch(`/api/logistics/truck-requests/${id}/revoke`, { method: 'POST' }),
      'Link permintaan dicabut.',
    );
    if (result) {
      setGeneratedLink('');
      setGeneratedRequestId(null);
      refresh();
    }
  };

  const sendEmail = async (id, supplierEmail) => {
    if (!id) return;
    if (!supplierEmail) {
      window.alert('Email supplier belum diisi di Master Supplier.');
      return;
    }
    if (!window.confirm(`Kirim permintaan data armada ke ${supplierEmail}?`)) return;
    await run(
      `truck-link-email-${id}`,
      () => apiFetch(`/api/logistics/truck-requests/${id}/email`, { method: 'POST' }),
      `Email permintaan armada dikirim ke ${supplierEmail}.`,
    );
    await refresh();
  };

  const whatsappUrl = generatedLink
    ? `https://wa.me/?text=${encodeURIComponent(`Mohon lengkapi data armada melalui link berikut:\n${generatedLink}`)}`
    : '';
  const selectedVendor = vendors.find((row) => String(row.id) === String(resolvedSupplier));

  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2 border-b bg-slate-50 px-4 py-3">
        <Link2 size={17} className="text-amber-600" />
        <strong className="text-sm">Minta Data Armada dari Supplier</strong>
      </div>
      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_150px_auto]">
        <LogisticsSupplierSelect vendors={vendors} value={resolvedSupplier} onChange={setSupplierId} label="Supplier permintaan armada" />
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-slate-600">Masa Berlaku</span>
          <select className={inputClass} value={expiryDays} onChange={(event) => setExpiryDays(Number(event.target.value))}>
            {[7, 14, 30, 60, 90].map((days) => <option key={days} value={days}>{days} hari</option>)}
          </select>
        </label>
        <button type="button" onClick={createLink} disabled={!resolvedSupplier || busy === 'truck-link'} className={`${buttonClass} self-end bg-slate-950 text-white`}>
          <Link2 size={15} /> Buat Link Supplier
        </button>
      </div>

      {generatedLink && (
        <div className="mx-4 mb-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
          <div className="text-xs font-bold text-emerald-800">Link siap dikirim</div>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <input readOnly value={showGeneratedLink ? generatedLink : '••••••••••••••••••••••••••••••••••••••••'} className={`${inputClass} min-w-0 flex-1 bg-white font-mono text-xs`} />
            <button type="button" onClick={() => setShowGeneratedLink((value) => !value)} className={`${buttonClass} border bg-white`}>{showGeneratedLink ? <EyeOff size={14} /> : <Eye size={14} />}{showGeneratedLink ? 'Sembunyikan' : 'Tampilkan'}</button>
            <button type="button" onClick={() => copyText(generatedLink)} className={`${buttonClass} border bg-white`}><Copy size={14} /> Salin</button>
            <button type="button" onClick={() => sendEmail(generatedRequestId, selectedVendor?.email)} disabled={busy === `truck-link-email-${generatedRequestId}`} title={selectedVendor?.email ? `Kirim ke ${selectedVendor.email}` : 'Isi email pada Master Supplier'} className={`${buttonClass} bg-sky-600 text-white`}><Mail size={14} /> Kirim Email</button>
            <a href={whatsappUrl} target="_blank" rel="noreferrer" className={`${buttonClass} bg-emerald-600 text-white`}>Kirim WhatsApp</a>
          </div>
          <div className="mt-2 text-[11px] text-emerald-700">Link baru otomatis mencabut link aktif sebelumnya untuk supplier yang sama.</div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="border-t">
          <div className="flex items-center justify-between gap-3 bg-slate-50 px-4 py-2"><div className="text-xs font-bold text-slate-600">Riwayat Link <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-[10px]">{rows.length}</span></div><button type="button" onClick={() => setShowHistory((value) => !value)} className={`${buttonClass} border bg-white px-2 py-1 text-xs`}>{showHistory ? <EyeOff size={13}/> : <Eye size={13}/>} {showHistory ? 'Sembunyikan' : 'Lihat'}</button></div>
          {showHistory && <div className="divide-y">
            {rows.slice(0, 8).map((row) => {
              const active = row.status === 'open' && !row.expired;
              const count = Number(row.vehicle_count ?? row.submission_count ?? 0);
              const visible = Boolean(visibleHistoryLinks[row.id]);
              return (
                <div key={row.id} className="px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-slate-800">{row.supplier_name}</div>
                      <div className="text-slate-500">Berlaku sampai {new Date(row.expires_at).toLocaleString('id-ID')}</div>
                    </div>
                    <span title={`${count} kendaraan sudah mengisi`} className={`inline-flex min-w-10 items-center justify-center gap-1 rounded-full px-2.5 py-1.5 font-black ${count > 0 ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-500'}`}><Truck size={13} />{count}</span>
                    <span className={`rounded px-2 py-1 text-[10px] font-bold ${active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{row.expired ? 'expired' : row.status}</span>
                    {active && row.has_recoverable_link && <button type="button" onClick={() => toggleHistoryLink(row)} disabled={busy === `truck-link-view-${row.id}`} className={`${buttonClass} border px-2 py-1 text-xs`}>{visible ? <EyeOff size={13} /> : <Eye size={13} />}{visible ? 'Sembunyikan' : 'Tampilkan'}</button>}
                    {active && row.has_recoverable_link && <button type="button" onClick={() => copyHistoryLink(row)} disabled={busy === `truck-link-view-${row.id}`} className={`${buttonClass} border px-2 py-1 text-xs`}><Copy size={13} />Salin Link</button>}
                    {active && row.has_recoverable_link && <button type="button" onClick={() => sendEmail(row.id, row.supplier_email)} disabled={busy === `truck-link-email-${row.id}`} title={row.supplier_email ? `Kirim ke ${row.supplier_email}` : 'Isi email pada Master Supplier'} className={`${buttonClass} border border-sky-200 bg-sky-50 px-2 py-1 text-xs text-sky-700`}><Mail size={13} />Kirim Email</button>}
                    {active && <button type="button" onClick={() => revoke(row.id)} className={`${buttonClass} border px-2 py-1 text-xs text-red-600`}>Cabut</button>}
                  </div>
                  {row.email_sent_at && <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500"><Mail size={12}/><span>Email terakhir: {new Date(row.email_sent_at).toLocaleString('id-ID')} ke {row.email_sent_to || row.supplier_email}</span><span className={`rounded px-1.5 py-0.5 font-bold ${row.email_smtp_status === 'accepted' ? 'bg-emerald-100 text-emerald-700' : row.email_smtp_status === 'partial' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{String(row.email_smtp_status || 'unknown').toUpperCase()}</span><span>{Number(row.email_send_count || 0)}x kirim</span></div>}
                  {row.email_last_error && (
                    <div className="mt-1 text-xs text-amber-700" title={row.email_last_error}>
                      {describeEmailError(row.email_last_error)}
                    </div>
                  )}
                  {active && !row.has_recoverable_link && <div className="mt-2 rounded bg-amber-50 px-3 py-2 text-amber-700">Link ini dibuat sebelum fitur riwayat terenkripsi. Buat link baru agar dapat ditampilkan dan disalin.</div>}
                  {active && row.has_recoverable_link && visible && <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2"><input readOnly value={historyLinks[row.id] || ''} className={`${inputClass} bg-white font-mono text-xs`} /></div>}
                </div>
              );
            })}
          </div>}
        </div>
      )}
    </section>
  );
}
