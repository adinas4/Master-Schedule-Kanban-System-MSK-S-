import { useRef, useState } from 'react';
import { FileUp, Sparkles } from 'lucide-react';
import { calculatePackingFit, formatPackingSize, packingDimensions, packingQuantityUnit, withMeasuredPacking } from '../../server/lib/packing-fit';
import PackingFitDiagram from '../components/PackingFitDiagram';

const field = 'h-9 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 text-sm disabled:opacity-50';
const kinds = {
  box: 'Box', carton: 'Dus', pallet: 'Pallet', rack: 'Rack',
  dolly: 'Dolly', transfer_dolly: 'Dolly Transfer', bundle: 'Bundle',
};
const number = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const initialKind = (item) => {
  if (Object.hasOwn(kinds, item.specifications?.type)) return item.specifications.type;
  const name = String(item.packing_name || item.type_pack || '');
  return Object.entries(kinds).find(([, label]) => label.toLowerCase() === name.toLowerCase())?.[0] ?? 'box';
};

export default function PartPackingFit({ item, packings, apiFetch, canUseAI, canSubmitProposal, onOpenProposals }) {
  const itemUnit = packingQuantityUnit(item.unit);
  const [measure, setMeasure] = useState({
    length: '', width: '', height: '', weight: '',
    layers: '1', clearance: '5', target: itemUnit && Number(item.pack_qty) > 0 ? String(item.pack_qty) : '', payload: '',
    kind: initialKind(item),
    rotate: false, unit: itemUnit ?? 'pcs',
    measuredCode: '', innerLength: '', innerWidth: '', innerHeight: '', measuredPayload: '',
  });
  const [evaluated, setEvaluated] = useState(null);
  const [advice, setAdvice] = useState(null);
  const [aiError, setAiError] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [fitError, setFitError] = useState('');
  const [proposalOpen, setProposalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [proposal, setProposal] = useState(null);
  const [proposalError, setProposalError] = useState('');
  const [sending, setSending] = useState(false);
  const aiInFlight = useRef(false);
  const proposalInFlight = useRef(false);
  const options = evaluated?.options ?? [];
  const option = options[selectedIndex];
  const eligible = canSubmitProposal && item.category !== 'Finishgood' && Boolean(itemUnit);
  const target = evaluated?.inputs.target ?? 0;
  const targetKg = measure.unit === 'kg' ? target : target * (evaluated?.inputs.weight ?? 0);

  const update = (event) => {
    const { name, value, checked, type } = event.target;
    setMeasure((current) => {
      if (name === 'kind') return { ...current, kind: value, measuredCode: '' };
      if (name === 'measuredCode') {
        const spec = packings.find((packing) => packing.code === value)?.specifications;
        const [length, width, height] = packingDimensions(spec, 'inner');
        return {
          ...current, measuredCode: value, innerLength: length ?? '', innerWidth: width ?? '',
          innerHeight: height ?? '', measuredPayload: spec?.maxLoadKg ?? '',
        };
      }
      return { ...current, [name]: type === 'checkbox' ? checked : value };
    });
    setEvaluated(null);
    setAdvice(null);
    setAiError('');
    setFitError('');
    setProposalOpen(false);
    setProposalError('');
  };

  const calculate = (event) => {
    event.preventDefault();
    const inputs = {
      size: [measure.length, measure.width, measure.height].map(Number), weight: Number(measure.weight),
      layers: Number(measure.layers), clearance: Number(measure.clearance), rotate: measure.rotate,
      target: Number(measure.target), payload: Number(measure.payload), kind: measure.kind, unit: measure.unit,
    };
    const measured = measure.measuredCode ? {
      code: measure.measuredCode, size: [measure.innerLength, measure.innerWidth, measure.innerHeight].map(Number),
      maxLoad: Number(measure.measuredPayload),
    } : null;
    setFitError('');
    setProposalOpen(false);
    setProposalError('');
    try {
      const available = withMeasuredPacking(packings, inputs.kind, measured);
      const incomplete = available.filter((row) => row.specifications?.type === inputs.kind &&
        (!packingDimensions(row.specifications, 'inner').every(Boolean) || !(Number(row.specifications.maxLoadKg) > 0))).length;
      setEvaluated({ inputs, measured, incomplete, options: calculatePackingFit(available, inputs).slice(0, 5) });
      setSelectedIndex(0);
    } catch (error) {
      setEvaluated(null);
      setFitError(error.message);
    }
    setAdvice(null);
    setAiError('');
  };

  const askAI = async () => {
    if (!options.length || aiInFlight.current) return;
    aiInFlight.current = true;
    setBusy(true);
    setAiError('');
    setAdvice(null);
    const candidates = options.map((row, index) => ({
      nomor: index + 1, baru: row.proposed, ukuranDalamMm: row.size, isi: row.qty,
      beratIsiKg: row.kg, batasMuatanKg: row.maxLoad, susunan: row.grid, memenuhiTarget: row.meetsTarget,
    }));
    try {
      const result = await apiFetch('/api/ai/generate', {
        method: 'POST',
        timeoutMs: 60000,
        body: JSON.stringify({
          responseMimeType: 'application/json',
          contents: [{ parts: [{ text: [
            'Pilih satu opsi packing dari data terukur berikut. Gunakan Bahasa Indonesia. Pertimbangkan target, ukuran, pemanfaatan wadah yang sudah ada, dan kemudahan uji muat.',
            'Utamakan opsi yang mencapai target jika tersedia. Semua ukuran dan jumlah berasal dari kalkulator. Jangan menambah, mengubah angka, atau menyatakan layak pakai tanpa uji fisik.',
            'Balas JSON dengan nomor (integer dari opsi), alasan (maksimal dua kalimat tanpa mengulang angka), dan ujiFisik (maksimal tiga poin pendek).',
            JSON.stringify({
              kategori: item.category, jenis: measure.kind, satuan: measure.unit, target: evaluated.inputs.target,
              opsi: candidates,
            }),
          ].join('\n') }] }],
        }),
      });
      const text = result?.candidates?.[0]?.content?.parts?.find((part) => part.text && !part.thought)?.text;
      const answer = text ? JSON.parse(text) : null;
      const index = Number.isInteger(answer?.nomor) ? answer.nomor - 1 : -1;
      if (!options[index] || typeof answer?.alasan !== 'string' ||
        (!options[index].meetsTarget && options.some((row) => row.meetsTarget))) {
        throw new Error('Pilihan AI tidak sesuai dengan opsi hasil hitung. Gunakan opsi yang tersedia.');
      }
      setAdvice({
        option: options[index], reason: answer.alasan.slice(0, 420),
        checks: Array.isArray(answer.ujiFisik) ? answer.ujiFisik.filter((entry) => typeof entry === 'string').slice(0, 3).map((entry) => entry.slice(0, 160)) : [],
      });
      setSelectedIndex(index);
      setProposalOpen(false);
    } catch (error) {
      if (error.code === 'API_TIMEOUT' || error.status === 504) setAiError('AI belum merespons. Hasil hitung kapasitas tetap tersedia.');
      else if (error.status >= 500 || error.status === 429) setAiError('Layanan AI sedang terganggu. Hasil hitung kapasitas tetap tersedia.');
      else setAiError(error instanceof SyntaxError ? 'Format jawaban AI tidak dapat dibaca. Hasil hitung kapasitas tetap tersedia.' : error.message);
    } finally {
      aiInFlight.current = false;
      setBusy(false);
    }
  };

  const sendProposal = async (event) => {
    event.preventDefault();
    if (!eligible || !option || proposal || proposalInFlight.current) return;
    proposalInFlight.current = true;
    setSending(true);
    setProposalError('');
    try {
      const result = await apiFetch('/api/packing-assets/standard-proposals', {
        method: 'POST',
        body: JSON.stringify({
          itemCode: item.code, inputs: evaluated.inputs, measured: evaluated.measured,
          choice: { code: option.code, size: option.size, qty: option.qty }, reason,
        }),
      });
      setProposal(result.proposal);
      setProposalOpen(false);
    } catch (error) {
      setProposalError(error.message || 'Pengajuan gagal disimpan.');
    } finally {
      setSending(false);
      proposalInFlight.current = false;
    }
  };

  const numericField = (label, name, min = '0.001', max, required = true) => (
    <label key={name} className="grid min-w-0 gap-1 text-xs font-medium text-slate-700">{label}
      <input className={field} name={name} type="number" min={min} max={max} step={name === 'layers' ? '1' : 'any'}
        value={measure[name]} onChange={update} required={required} />
    </label>
  );

  return <section className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
    <div>
      <h4 className="font-semibold">Simulasi ukuran &amp; isi packing</h4>
      <p className="mt-1 text-xs text-slate-600">Ukur satu part atau bundel, termasuk pelindungnya. Hasil hitung memakai ukuran dalam dan batas muatan packing.</p>
    </div>
    <form onSubmit={calculate}>
      <fieldset disabled={busy || sending} className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {numericField('Panjang part (mm)', 'length', '0.001', 100000)}
        {numericField('Lebar part (mm)', 'width', '0.001', 100000)}
        {numericField('Tinggi part (mm)', 'height', '0.001', 100000)}
        {numericField('Berat satu part/bundel (kg)', 'weight', '0.001', 100000)}
        <label className="grid gap-1 text-xs font-medium">Jenis packing
          <select className={field} name="kind" value={measure.kind} onChange={update}>
            {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        {numericField('Celah tiap sisi (mm)', 'clearance', '0', 1000)}
        {numericField('Maks. lapis yang diizinkan', 'layers', '1', 100)}
        <label className="grid gap-1 text-xs font-medium">Satuan hasil
          <select className={field} name="unit" value={measure.unit} onChange={update} disabled={Boolean(itemUnit)}>
            <option value="pcs">Pcs</option><option value="set">Set</option><option value="kg">Kg</option>
          </select>
        </label>
        {numericField(`Target Qty per Pack (${measure.unit})`, 'target', '0.001', 100000, false)}
        {['box', 'carton'].includes(measure.kind) && numericField('Batas muatan usulan (kg)', 'payload', '0.001', 100000, false)}
        <label className="grid gap-1 text-xs font-medium sm:col-span-2">Ukur packing yang ada (opsional)
          <select className={field} name="measuredCode" value={measure.measuredCode} onChange={update}>
            <option value="">Pakai spesifikasi Master Packing</option>
            {packings.filter((row) => !row.specifications?.type || row.specifications.type === measure.kind).map((row) =>
              <option value={row.code} key={row.code}>{row.code} · {row.name}</option>)}
          </select>
        </label>
        {measure.measuredCode && <div className="grid gap-2 rounded-lg bg-slate-50 p-2 sm:col-span-2 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-4">
          {numericField('Panjang dalam packing (mm)', 'innerLength', '0.001', 100000)}
          {numericField('Lebar dalam packing (mm)', 'innerWidth', '0.001', 100000)}
          {numericField('Tinggi dalam packing (mm)', 'innerHeight', '0.001', 100000)}
          {numericField('Batas muatan packing (kg)', 'measuredPayload', '0.001', 100000)}
        </div>}
        <label className="flex items-center gap-2 self-end py-2 text-xs">
          <input className="accent-indigo-600" name="rotate" type="checkbox" checked={measure.rotate} onChange={update} /> Boleh dibaringkan
        </label>
        <button type="submit" className="h-9 self-end rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white hover:bg-indigo-700">Hitung opsi</button>
      </fieldset>
    </form>
    {fitError && <p role="alert" className="text-sm text-rose-700">{fitError}</p>}
    {evaluated && <>
      {options.length > 0 ? <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full whitespace-nowrap text-left text-xs">
          <thead className="bg-slate-50"><tr>{['Opsi', 'Ukuran dalam', 'Qty per Pack', 'Berat isi', 'Target'].map((label) => <th className="px-3 py-2" scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{options.map((row, index) => <tr key={row.code ?? 'proposal'} className={`border-t border-slate-100 ${selectedIndex === index ? 'bg-indigo-50' : ''}`}>
            <th scope="row" className="px-3 py-2 font-medium">
              <button type="button" aria-pressed={selectedIndex === index} disabled={busy || sending} className="text-left font-semibold text-indigo-800 hover:underline disabled:opacity-60"
                onClick={() => { setSelectedIndex(index); setProposalOpen(false); setProposalError(''); }}>
                {row.name}{row.code && ` · ${row.code}`}{row.code && row.code === measure.measuredCode && ' · Ukur manual'}
              </button>
            </th>
            <td className="px-3 py-2">{formatPackingSize(row.size)}</td>
            <td className="px-3 py-2 font-semibold">{number.format(row.qty)} {measure.unit}</td>
            <td className="px-3 py-2">{number.format(row.kg)} kg</td>
            <td className={`px-3 py-2 ${row.meetsTarget ? 'text-emerald-800' : 'text-amber-800'}`}>{measure.target ? (row.meetsTarget ? 'Tercapai' : 'Di bawah target') : '—'}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="text-sm text-amber-800">Belum ada opsi dengan ukuran dalam dan batas muatan yang sesuai. Untuk box atau dus baru, isi target dan batas muatan usulan.</p>}
      {option && <PackingFitDiagram option={option} target={evaluated.inputs.target} unit={measure.unit} standard={itemUnit ? item.pack_qty : null} />}
      {option && !option.meetsTarget && targetKg > option.maxLoad + 1e-9 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Target <strong>{number.format(target)} {measure.unit}</strong> memerlukan sekitar <strong>{number.format(targetKg)} kg</strong>.
          Batas muatan {number.format(option.maxLoad)} kg. Untuk opsi ini, target dapat dibagi ke minimal <strong>{number.format(Math.ceil(target / option.qty))} unit packing</strong>.
        </p>
      )}
      {evaluated.incomplete > 0 && <p className="text-xs text-amber-800">{number.format(evaluated.incomplete)} tipe packing dilewati karena ukuran dalam atau batas muatannya belum lengkap.</p>}
      {options.length > 0 && <div className="flex flex-wrap items-center gap-2">
        {canUseAI && <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg border border-indigo-200 px-3 text-sm font-medium text-indigo-700 disabled:opacity-50" disabled={busy || sending} onClick={askAI}>
          <Sparkles size={16} aria-hidden="true" />{busy ? 'AI menilai opsi…' : 'Minta rekomendasi AI'}
        </button>}
        {eligible && !proposal && <button type="button" className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white disabled:opacity-50"
          disabled={busy || sending} onClick={() => {
            setProposalOpen(true);
            setReason(advice?.option === option ? advice.reason : '');
            setProposalError('');
          }}><FileUp size={16} aria-hidden="true" />Ajukan perubahan standar</button>}
        <p className="text-xs text-slate-600">Validasi dengan uji muat fisik sebelum menetapkan standar packing.</p>
      </div>}
      {proposalOpen && option && <form className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50 p-3" onSubmit={sendProposal}>
        <p className="text-sm font-semibold text-indigo-950">Ajukan {option.name} · {number.format(option.qty)} {measure.unit} per pack</p>
        <label className="grid gap-1 text-xs font-medium">Alasan perubahan / catatan uji muat
          <textarea className="min-h-20 rounded-lg border border-slate-300 bg-white p-2 text-sm" value={reason} onChange={(event) => setReason(event.target.value)} maxLength={800} disabled={sending} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="h-9 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white disabled:opacity-50" disabled={sending}>{sending ? 'Mengirim…' : 'Kirim pengajuan'}</button>
          <button type="button" className={field} disabled={sending} onClick={() => { setProposalOpen(false); setProposalError(''); }}>Batal</button>
        </div>
        {proposalError && <p role="alert" className="text-sm text-rose-700">{proposalError}</p>}
      </form>}
      {aiError && <p role="alert" className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{aiError}</p>}
      {advice && <div className="rounded-lg bg-indigo-50 p-3 text-sm text-indigo-950" role="status">
        <p className="font-semibold">Pilihan AI · {advice.option.name} · {formatPackingSize(advice.option.size)} · {number.format(advice.option.qty)} {measure.unit}</p>
        <p className="mt-1">{advice.reason}</p>
        {advice.checks.length > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{advice.checks.map((entry, index) => <li key={index}>{entry}</li>)}</ul>}
      </div>}
    </>}
    {proposal && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
      <span>Pengajuan #{proposal.id} tersimpan dan menunggu review.</span>
      <button type="button" className="font-semibold underline" onClick={onOpenProposals}>Lihat pengajuan</button>
    </div>}
  </section>;
}
