import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowLeft, ChevronRight, Clock, Package, Pencil, Plus, Printer, Search, Trash2, X } from 'lucide-react';
import { formatMasterLocationLabel, isLegacyLocation } from '../utils/masterLocation';
import { makePackingRequestId } from '../utils/packingRequestId';
import PackingAssetHistory from '../components/PackingAssetHistory';
import PackingDashboard from './PackingDashboard';
import PackingStockOpname from './PackingStockOpname';
import PackingReturns from './PackingReturns';
import PackingPartCatalog from './PackingPartCatalog';
import PackingStandardProposals from './PackingStandardProposals';

const sourceLabels = { opening: 'Saldo awal', purchase: 'Pembelian' };
const fieldClass = 'h-10 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100';
const buttonClass = 'inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const primaryClass = 'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50';
const emptyForm = { packingCode: '', locationId: '', source: 'opening', condition: 'unchecked', quantity: '1' };
const conditionLabels = { good: 'Baik', damaged: 'Rusak / NG', unchecked: 'Belum dicek' };

function packingErrorMessage(error, fallback) {
  if (error.status === 404 && !error.message?.includes('Aset packing aktif')) {
    return 'Layanan aset packing belum tersedia. Coba lagi setelah server siap.';
  }
  return error.message || fallback;
}

export default function TabPackingAssets({ apiFetch, canManageItems, canEditPackingAssets, canReturnPacking, canUseAI, canReviewPacking, masterLocations, masterPackings }) {
  const [view, setView] = useState('assets');
  const canRegister = canManageItems || canEditPackingAssets;
  const canSubmitProposal = canEditPackingAssets || canReviewPacking;
  const [form, setForm] = useState(emptyForm);
  const [result, setResult] = useState({ assets: [], groups: [], nextBefore: null });
  const [activeType, setActiveType] = useState(null);
  const [options, setOptions] = useState(null);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [assetQuery, setAssetQuery] = useState('');
  const [before, setBefore] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [listError, setListError] = useState('');
  const [notice, setNotice] = useState(null);
  const [registrationError, setRegistrationError] = useState('');
  const [historyAsset, setHistoryAsset] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState('');
  const registration = useRef(null);
  const registrationDialog = useRef(null);
  const deleteDialog = useRef(null);
  const historyDialog = useRef(null);
  const printLabels = useRef(null);
  const grouped = !activeType && !assetQuery;
  const isInspection = view === 'inspection';
  const packings = options?.packings ?? masterPackings;
  const locations = options?.locations ?? masterLocations;
  const isGlobalOpening = form.source === 'opening' && !form.locationId;
  const quantityLimit = isGlobalOpening ? 10000 : 100;
  const locationOptions = locations.filter((location) => !isLegacyLocation(location) || location.id === editing?.location_id);
  const locationById = new Map(locations.map((location) => [location.id, location]));
  const selectedIds = new Set(selected.map((asset) => asset.id));
  const visibleAssets = result.assets ?? [];
  const selectableAssets = isInspection ? visibleAssets.filter((asset) => !asset.dispatch_line_id) : visibleAssets;
  const visibleSelectedCount = selectableAssets.filter((asset) => selectedIds.has(asset.id)).length;
  const allVisibleSelected = selectableAssets.length > 0 && visibleSelectedCount === selectableAssets.length;

  useEffect(() => {
    if (!historyAsset) return undefined;
    const controller = new AbortController();
    apiFetch(`/api/packing-assets/${historyAsset.id}/history`, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setHistory(data.history); })
      .catch((error) => { if (!controller.signal.aborted) setHistoryError(error.message); });
    return () => controller.abort();
  }, [apiFetch, historyAsset]);

  useEffect(() => {
    if (!canRegister) return undefined;
    const controller = new AbortController();
    apiFetch('/api/packing-assets/options', { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setOptions(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [apiFetch, canRegister]);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams();
    if (before != null) params.set('before', before);
    if (assetQuery) params.set('asset', assetQuery);
    else if (activeType) params.set('packingCode', activeType.packing_code);
    else params.set('grouped', '1');
    const load = async () => {
      setLoading(true);
      setListError('');
      try {
        const data = await apiFetch(`/api/packing-assets?${params}`, { signal: controller.signal });
        if (!controller.signal.aborted) setResult(data);
      } catch (error) {
        if (!controller.signal.aborted) setListError(packingErrorMessage(error, 'Daftar aset gagal dimuat.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [apiFetch, activeType, assetQuery, before, revision]);

  const openAssetForm = (asset = null) => {
    setEditing(asset);
    setRegistrationError('');
    setForm(asset ? {
      packingCode: asset.packing_code, locationId: asset.location_id ?? '', source: asset.source, condition: asset.condition ?? 'unchecked',
    } : { ...emptyForm, packingCode: activeType?.packing_code || '' });
    registrationDialog.current.showModal();
  };

  const register = async (event) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setNotice(null);
    setRegistrationError('');
    try {
      if (editing) {
        await apiFetch(`/api/packing-assets/${editing.id}`, { method: 'PUT', body: JSON.stringify(form) });
        const packingName = packings.find((packing) => packing.code === form.packingCode)?.name;
        setSelected((items) => items.map((item) => item.id === editing.id ? {
          ...item, packing_code: form.packingCode, packing_name: packingName || form.packingCode,
          location_id: form.locationId || null, source: form.source, condition: form.condition,
        } : item));
        setNotice({ message: `${editing.asset_code} berhasil diperbarui.` });
        registrationDialog.current.close();
        setRevision((value) => value + 1);
        return;
      }
      const payload = { ...form, quantity: Number(form.quantity) };
      const fingerprint = JSON.stringify(payload);
      if (registration.current?.fingerprint !== fingerprint) {
        registration.current = { fingerprint, batchKey: makePackingRequestId() };
      }
      const data = await apiFetch('/api/packing-assets', {
        method: 'POST',
        body: JSON.stringify({ ...payload, batchKey: registration.current.batchKey }),
      });
      registration.current = null;
      const registeredCount = data.registeredCount ?? data.assets.length;
      setSelected(isGlobalOpening ? [] : data.assets);
      setNotice({ message: isGlobalOpening
        ? `${registeredCount.toLocaleString('id-ID')} unit tercatat sebagai saldo global. Cetak QR dari daftar unit saat dibutuhkan.`
        : `${registeredCount.toLocaleString('id-ID')} unit terdaftar dan siap dicetak.` });
      setForm(emptyForm);
      registrationDialog.current.close();
      setSearch('');
      setAssetQuery('');
      setBefore(null);
      setActiveType(isGlobalOpening ? null : data.assets[0]);
      setRevision((value) => value + 1);
    } catch (error) {
      setRegistrationError(packingErrorMessage(error, 'Pendaftaran gagal.'));
    } finally {
      setSaving(false);
    }
  };

  const removeAsset = async () => {
    if (!deleting || saving) return;
    setSaving(true);
    setRegistrationError('');
    try {
      await apiFetch(`/api/packing-assets/${deleting.id}`, { method: 'DELETE' });
      setSelected((items) => items.filter((item) => item.id !== deleting.id));
      setNotice({ message: `${deleting.asset_code} diarsipkan.` });
      deleteDialog.current.close();
      setRevision((value) => value + 1);
    } catch (error) {
      setRegistrationError(packingErrorMessage(error, 'Aset gagal diarsipkan.'));
    } finally {
      setSaving(false);
    }
  };

  const print = () => {
    const printWindow = window.open('', '_blank', 'popup,width=800,height=650');
    if (!printWindow) {
      setNotice({ error: true, message: 'Jendela cetak diblokir oleh browser.' });
      return;
    }
    const printDocument = printWindow.document;
    printDocument.title = 'Label Aset Packing';
    const style = printDocument.createElement('style');
    style.textContent = `
      body { margin: 0; font: 10pt sans-serif; }
      main { display: flex; flex-wrap: wrap; gap: 3mm; }
      article { box-sizing: border-box; width: 48mm; padding: 2mm; border: 1px solid #333;
        text-align: center; break-inside: avoid; overflow-wrap: anywhere; }
      svg { display: block; width: 24mm; height: 24mm; margin: auto; }
      strong { display: block; }
      @page { margin: 8mm; }
    `;
    printDocument.head.append(style);
    const sheet = printDocument.createElement('main');
    for (const label of printLabels.current.children) sheet.append(printDocument.importNode(label, true));
    printDocument.body.append(sheet);
    printWindow.focus();
    printWindow.print();
  };

  const toggleAsset = (asset) => {
    setSelected((rows) => rows.some((row) => row.id === asset.id)
      ? rows.filter((row) => row.id !== asset.id)
      : [...rows, asset]);
  };

  const toggleVisibleAssets = (checked) => {
    setSelected((current) => {
      if (!checked) {
        const visibleIds = new Set(selectableAssets.map((asset) => asset.id));
        return current.filter((asset) => !visibleIds.has(asset.id));
      }
      const assetsById = new Map(current.map((asset) => [asset.id, asset]));
      for (const asset of selectableAssets) assetsById.set(asset.id, asset);
      return [...assetsById.values()];
    });
  };

  const openView = (nextView) => {
    if (isInspection || nextView === 'inspection') {
      setSelected([]);
      setActiveType(null);
      setBefore(null);
      setSearch('');
      setAssetQuery('');
      setNotice(null);
    }
    setView(nextView);
  };

  const addInspectionAsset = (asset) => {
    if (!activeType) {
      setActiveType(asset);
      setBefore(null);
    }
    setSelected((current) => current.some((row) => row.id === asset.id) ? current : [...current, asset]);
  };

  const saveInspection = async (condition, locationId) => {
    if (!selected.length || !activeType || saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const { checkedCount } = await apiFetch('/api/packing-assets/inspection', {
        method: 'POST',
        body: JSON.stringify({
          condition, locationId, packingCode: activeType.packing_code,
          assets: selected.map((asset) => ({ id: asset.id, version: asset.movement_version })),
        }),
      });
      setSelected([]);
      setNotice({ message: `Opname ${checkedCount.toLocaleString('id-ID')} unit tersimpan sebagai ${conditionLabels[condition]}.` });
      setRevision((value) => value + 1);
    } catch (error) {
      setNotice({ error: true, message: packingErrorMessage(error, 'Hasil opname gagal disimpan.') });
      if (error.status === 409) {
        setSelected([]);
        setRevision((value) => value + 1);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-4 py-5 sm:px-6">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900">Aset & QR Packing</h2>
          <p className="mt-1 text-sm text-slate-600">Daftar wadah milik MRP dan label QR per unit.</p>
        </div>
        {canRegister && view === 'assets' && (
          <button className={primaryClass} type="button" onClick={() => openAssetForm()}><Plus size={16} aria-hidden="true" />Daftarkan aset</button>
        )}
      </header>
      <div className="flex flex-wrap gap-1 border-b border-slate-200 px-4 pt-2 sm:px-6" aria-label="Tampilan Packing">
        {[['assets', 'Daftar aset'], ['dashboard', 'Dashboard'], ['parts', 'Packing per Part'],
          ...(canSubmitProposal ? [['proposals', 'Pengajuan Standar']] : []), ['returns', 'Keluar & Kembali'],
          ...(canEditPackingAssets ? [['inspection', 'Stok Opname']] : [])].map(([key, label]) => (
          <button key={key} type="button" aria-pressed={view === key} disabled={saving} onClick={() => { if (view !== key) openView(key); }}
            className={`border-b-2 px-3 py-2 text-sm font-medium disabled:opacity-50 ${view === key ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}</button>
        ))}
      </div>
      {view === 'dashboard' ? <PackingDashboard apiFetch={apiFetch} canEditCycles={canEditPackingAssets} onOpenReturns={() => openView('returns')} />
        : view === 'parts' ? <PackingPartCatalog apiFetch={apiFetch} canUseAI={canUseAI} canSubmitProposal={canSubmitProposal} onOpenProposals={() => openView('proposals')} />
        : view === 'proposals' ? <PackingStandardProposals apiFetch={apiFetch} canReview={canReviewPacking} />
        : view === 'returns' ? <PackingReturns apiFetch={apiFetch} locations={locations} canReturn={canReturnPacking} /> : <>
      {canRegister && (
        <dialog
          ref={registrationDialog}
          aria-labelledby="packing-registration-title"
          className="m-auto max-h-[90vh] w-[calc(100%_-_2rem)] max-w-lg rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-900/40"
          onCancel={(event) => { if (saving) event.preventDefault(); }}
        >
          <form onSubmit={register}>
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
              <div>
                <h3 id="packing-registration-title" className="text-base font-semibold">{editing ? `Edit ${editing.asset_code}` : 'Daftarkan aset packing'}</h3>
                <p className="mt-1 text-sm text-slate-600">{editing ? 'Kode dan QR aset tetap sama.' : 'Setiap unit mendapat satu kode dan satu label QR.'}</p>
              </div>
              <button className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50" aria-label="Tutup pendaftaran" type="button" disabled={saving} onClick={() => registrationDialog.current.close()}><X size={18} aria-hidden="true" /></button>
            </header>
          <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-4 p-5 sm:grid-cols-2">
            <label className="grid min-w-0 gap-1.5 text-sm font-medium sm:col-span-2">Tipe packing
              <select className={fieldClass} required value={form.packingCode} onChange={(event) => setForm({ ...form, packingCode: event.target.value })}>
                <option value="">Pilih dari Master Packing</option>
                {packings.map((row) => <option key={row.code} value={row.code}>{row.code} — {row.name}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium sm:col-span-2">Lokasi fisik
              <select className={fieldClass} required={form.source === 'purchase'} value={form.locationId} onChange={(event) => setForm({ ...form, locationId: event.target.value })}>
                <option value="">{form.source === 'opening' ? 'Global — belum dipetakan' : 'Pilih dari Master Location'}</option>
                {locationOptions.map((row) => <option key={row.id} value={row.id}>{formatMasterLocationLabel(row)}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Sumber
              <select className={fieldClass} value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })}>
                {Object.entries(sourceLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            <label className="grid min-w-0 gap-1.5 text-sm font-medium">Kondisi
              <select className={fieldClass} value={form.condition} onChange={(event) => setForm({ ...form, condition: event.target.value })}>
                {Object.entries(conditionLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
              </select>
            </label>
            {!editing && <label className="grid min-w-0 gap-1.5 text-sm font-medium">Jumlah unit
              <input className={fieldClass} type="number" min={1} max={quantityLimit} required value={form.quantity} onChange={(event) => setForm({ ...form, quantity: event.target.value })} />
              <span className="text-xs font-normal text-slate-500">Maksimal {quantityLimit.toLocaleString('id-ID')} unit per pendaftaran</span>
            </label>}
          </fieldset>
          {registrationError && <p role="alert" className="mx-5 mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{registrationError}</p>}
          {(!packings.length || (form.source === 'purchase' && !locations.length)) && (
            <p className="mx-5 mb-4 text-sm text-slate-600">Lengkapi tipe packing dan, untuk pembelian, lokasi fisik di Master Data.</p>
          )}
          <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4">
            <button className={`${buttonClass} h-10`} type="button" disabled={saving} onClick={() => registrationDialog.current.close()}>Batal</button>
            <button type="submit" className={primaryClass} disabled={saving || !packings.length || (form.source === 'purchase' && !locations.length)}>
              {saving ? 'Menyimpan...' : editing ? 'Simpan perubahan' : 'Daftarkan unit'}
            </button>
          </footer>
          </form>
        </dialog>
      )}
      {notice && (
        <p role={notice.error ? 'alert' : 'status'} className={`mx-4 mt-4 rounded-lg px-3 py-2 text-sm sm:mx-6 ${notice.error ? 'bg-red-50 text-red-800' : 'bg-emerald-50 text-emerald-800'}`}>{notice.message}</p>
      )}
      <dialog ref={historyDialog} aria-labelledby="packing-history-title" onClose={() => setHistoryAsset(null)}
        className="m-auto max-h-[90vh] w-[calc(100%_-_2rem)] max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl backdrop:bg-slate-900/40">
        <header className="mb-4 flex items-start justify-between gap-2">
          <h3 id="packing-history-title" className="font-semibold">Riwayat {historyAsset?.asset_code}</h3>
          <button type="button" aria-label="Tutup riwayat" className="rounded p-1 hover:bg-slate-100" onClick={() => historyDialog.current.close()}><X size={18} aria-hidden="true" /></button>
        </header>
        {historyError ? <p role="alert" className="text-sm text-red-700">{historyError}</p>
          : history ? <PackingAssetHistory history={history} locationLabel={(id) => formatMasterLocationLabel(locationById.get(id)) || id} />
            : <p role="status" className="text-sm text-slate-600">Memuat riwayat…</p>}
      </dialog>
      {canEditPackingAssets && (
        <dialog
          ref={deleteDialog}
          aria-labelledby="packing-delete-title"
          className="m-auto w-[calc(100%_-_2rem)] max-w-sm rounded-xl border border-slate-200 bg-white p-5 text-slate-900 shadow-xl backdrop:bg-slate-900/40"
          onCancel={(event) => { if (saving) event.preventDefault(); }}
        >
          <h3 id="packing-delete-title" className="text-base font-semibold">Hapus {deleting?.asset_code}?</h3>
          <p className="mt-2 text-sm text-slate-600">Unit ini akan diarsipkan dan dikeluarkan dari jumlah aset aktif.</p>
          {registrationError && <p role="alert" className="mt-3 text-sm text-red-800">{registrationError}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button className={buttonClass} type="button" disabled={saving} onClick={() => deleteDialog.current.close()}>Batal</button>
            <button className="rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-50" type="button" disabled={saving} onClick={removeAsset}>
              {saving ? 'Mengarsipkan...' : 'Hapus aset'}
            </button>
          </div>
        </dialog>
      )}
      {isInspection ? <PackingStockOpname key={activeType?.packing_code ?? ''} apiFetch={apiFetch} selected={selected}
        locations={locations} activeCode={activeType?.packing_code} conditionLabels={conditionLabels}
        saving={saving} onAdd={addInspectionAsset} onSave={saveInspection} />
        : <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <form className="flex w-full min-w-0 items-center gap-2 sm:w-auto" onSubmit={(event) => {
          event.preventDefault();
          setBefore(null);
          setAssetQuery(search.trim());
        }}>
          <div className="relative min-w-0 flex-1 sm:w-64">
            <Search size={16} className="pointer-events-none absolute left-3 top-2.5 text-slate-500" aria-hidden="true" />
            <input aria-label="Kode aset" className={`${fieldClass} h-9 pl-9`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari kode aset, mis. PKA-123" />
          </div>
          <button className={buttonClass} type="submit">Cari</button>
          {assetQuery && <button className={buttonClass} type="button" onClick={() => { setSearch(''); setAssetQuery(''); }}>Reset</button>}
        </form>
        <div className="flex flex-wrap items-center gap-2">
          {selected.length > 0 && <button className="rounded-lg px-2 py-2 text-sm text-slate-600 hover:bg-slate-100" type="button" onClick={() => setSelected([])}>Batal pilih</button>}
          <button className={buttonClass} type="button" disabled={!selected.length} onClick={print}>
            <Printer size={16} aria-hidden="true" />
            Cetak QR{selected.length ? ` (${selected.length})` : ''}
          </button>
        </div>
      </div>}
      {!grouped && (
        <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 px-4 py-3 sm:px-6">
          <button className="inline-flex items-center gap-1.5 rounded px-1 text-sm text-indigo-700 hover:underline disabled:opacity-50" type="button" disabled={saving} onClick={() => {
            if (isInspection) setSelected([]);
            setActiveType(null); setBefore(null); setSearch(''); setAssetQuery('');
          }}><ArrowLeft size={16} aria-hidden="true" /> Semua tipe</button>
          <h3 className="text-sm font-semibold text-slate-900">{assetQuery ? 'Hasil pencarian' : activeType.packing_name}</h3>
          {isInspection && selected.length > 0 && <button type="button" className="ml-auto text-xs font-medium text-slate-600 hover:underline disabled:opacity-50"
            disabled={saving} onClick={() => setSelected([])}>{selected.length.toLocaleString('id-ID')} dipilih · Batal pilih</button>}
        </div>
      )}
      {loading ? <p role="status" className="border-t border-slate-100 px-6 py-8 text-center text-sm text-slate-600">Memuat aset...</p>
        : listError ? <div className="border-t border-slate-200 px-6 py-8 text-center">
          <p role="alert" className="mb-3 text-sm text-slate-700">{listError}</p>
          <button className={buttonClass} type="button" onClick={() => setRevision((value) => value + 1)}>Coba lagi</button>
        </div>
          : grouped && (result.groups?.length ?? 0) > 0 ? <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm">
              <thead className="border-y border-slate-200 bg-slate-50 text-left text-xs text-slate-600"><tr>
                <th className="px-4 py-3 sm:px-6" scope="col">Tipe packing</th>
                <th className="px-4 py-3 text-right" scope="col">Unit aktif</th>
                {isInspection ? <>
                  <th className="px-4 py-3 text-right" scope="col">Baik</th>
                  <th className="px-4 py-3 text-right" scope="col">Rusak / NG</th>
                  <th className="px-4 py-3 text-right" scope="col">Belum dicek</th>
                </> : <>
                  <th className="px-4 py-3 text-right" scope="col">Kosong</th>
                  <th className="px-4 py-3 text-right" scope="col">Terisi</th>
                </>}
                <th className="px-4 py-3 text-right" scope="col">Lokasi</th>
                <th className="w-24 px-4 py-3 text-right sm:px-6" scope="col"><span className="sr-only">Aksi</span></th>
              </tr></thead>
              <tbody>{result.groups.map((group) => (
                <tr key={group.packing_code} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                  <td className="px-4 py-3 sm:px-6"><span className="font-medium text-slate-900">{group.packing_name}</span> <span className="ml-1 text-xs text-slate-500">{group.packing_code}</span></td>
                  <td className="px-4 py-3 text-right tabular-nums">{group.quantity}</td>
                  {isInspection ? <>
                    <td className="px-4 py-3 text-right tabular-nums">{group.good_count ?? 0}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{group.damaged_count ?? 0}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{group.unchecked_count ?? 0}</td>
                  </> : <>
                    <td className="px-4 py-3 text-right tabular-nums">{group.quantity - (group.filled_count ?? 0)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{group.filled_count ?? 0}</td>
                  </>}
                  <td className="px-4 py-3 text-right tabular-nums">{group.location_count}</td>
                  <td className="px-4 py-3 text-right sm:px-6">
                    <button type="button" className="inline-flex items-center gap-1 rounded px-1 text-sm font-medium text-indigo-700 hover:underline" aria-label={`Lihat unit ${group.packing_name}`} onClick={() => {
                      setActiveType(group); setBefore(null);
                    }}>Lihat unit <ChevronRight size={15} aria-hidden="true" /></button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          : grouped || (result.assets?.length ?? 0) === 0 ? <div className="flex flex-col items-center gap-2 border-t border-slate-200 px-6 py-10 text-center">
            <Package size={24} className="text-slate-400" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-800">{assetQuery ? 'Kode aset tidak ditemukan' : 'Belum ada aset packing'}</p>
            {!assetQuery && canRegister && <p className="text-sm text-slate-600">Tambahkan saldo awal atau unit yang baru dibeli.</p>}
          </div>
            : <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap text-sm">
                <thead className="border-y border-slate-200 bg-slate-50 text-left text-xs text-slate-600"><tr>
                  <th className="w-12 px-4 py-3" scope="col">
                    <input className="size-4 align-middle accent-indigo-600" type="checkbox"
                      aria-label="Pilih semua aset di halaman ini" title="Pilih semua aset di halaman ini"
                      checked={allVisibleSelected} disabled={saving || !selectableAssets.length} onChange={(event) => toggleVisibleAssets(event.target.checked)}
                      ref={(node) => { if (node) node.indeterminate = visibleSelectedCount > 0 && !allVisibleSelected; }} />
                  </th>
                  <th className="px-3 py-3" scope="col">Kode aset</th>
                  <th className="px-3 py-3" scope="col">Tipe packing</th>
                  <th className="px-3 py-3" scope="col">Lokasi</th>
                  <th className="px-3 py-3" scope="col" title="Terisi saat wadah terhubung dengan Kanban">Isi wadah</th>
                  <th className="px-3 py-3" scope="col">Kondisi</th>
                  <th className="px-3 py-3" scope="col">Sumber</th>
                  <th className="px-4 py-3 text-right" scope="col">Aksi</th>
                </tr></thead>
                <tbody>{visibleAssets.map((asset) => (
                  <tr key={asset.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50">
                    <td className="px-4 py-3"><input className="size-4 align-middle accent-indigo-600" type="checkbox" aria-label={`Pilih ${asset.asset_code}`} checked={selectedIds.has(asset.id)}
                      disabled={saving || (isInspection && Boolean(asset.dispatch_line_id))} onChange={() => toggleAsset(asset)} /></td>
                    <td className="px-3 py-3 font-medium tabular-nums text-slate-900">{asset.asset_code}</td>
                    <td className="px-3 py-3">{asset.packing_name} <span className="ml-1 text-xs text-slate-500">{asset.packing_code}</span></td>
                    <td className="px-3 py-3 text-slate-700">{asset.dispatch_line_id
                      ? <button type="button" className="text-indigo-700 hover:underline" onClick={() => openView('returns')}>Customer / Subcon</button>
                      : formatMasterLocationLabel(locationById.get(asset.location_id) || { ...asset, id: asset.location_id }) || 'Global — belum dipetakan'}</td>
                    <td className="px-3 py-3" title={asset.kanban_id || 'Belum terhubung ke Kanban'}>{asset.kanban_id ? `Terisi${asset.item_code ? ` · ${asset.item_code}` : ''}` : 'Kosong'}</td>
                    <td className="px-3 py-3">{conditionLabels[asset.condition ?? 'unchecked']}</td>
                    <td className="px-3 py-3 text-slate-700">{sourceLabels[asset.source]}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button type="button" title="Riwayat aset" aria-label={`Riwayat ${asset.asset_code}`} className="rounded-md p-2 text-slate-600 hover:bg-slate-100" onClick={() => {
                          setHistory(null);
                          setHistoryError('');
                          setHistoryAsset(asset);
                          historyDialog.current.showModal();
                        }}><Clock size={16} aria-hidden="true" /></button>
                        {canEditPackingAssets && !isInspection && !asset.kanban_id && !asset.dispatch_line_id && <>
                        <button type="button" title="Edit aset" aria-label={`Edit ${asset.asset_code}`} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 hover:text-indigo-700" onClick={() => openAssetForm(asset)}><Pencil size={16} aria-hidden="true" /></button>
                        <button type="button" title="Hapus aset" aria-label={`Hapus ${asset.asset_code}`} className="rounded-md p-2 text-slate-600 hover:bg-red-50 hover:text-red-700" onClick={() => {
                          setDeleting(asset);
                          setRegistrationError('');
                          deleteDialog.current.showModal();
                        }}><Trash2 size={16} aria-hidden="true" /></button>
                        </>}
                      </div>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>}
      {!grouped && !loading && !listError && (before != null || result.nextBefore != null) && (
        <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-6">
          <button className={buttonClass} type="button" disabled={before == null} onClick={() => setBefore(null)}>Halaman pertama</button>
          <button className={buttonClass} type="button" disabled={result.nextBefore == null} onClick={() => setBefore(result.nextBefore)}>Berikutnya</button>
        </div>
      )}
      {!isInspection && <div ref={printLabels} hidden>
        {selected.map((asset) => (
          <article key={asset.id}>
            <QRCodeSVG value={asset.asset_code} size={128} level="M" marginSize={4} />
            <strong>{asset.asset_code}</strong>
            <span>{asset.packing_code} — {asset.packing_name}</span>
          </article>
        ))}
      </div>}
      </>}
    </section>
  );
}
