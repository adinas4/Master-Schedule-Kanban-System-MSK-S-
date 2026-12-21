const actionLabels = { fill: 'Isi box', move: 'Pindah lokasi', empty: 'Kosongkan box', dispatch: 'Wadah dikirim', return: 'Wadah kembali' };
const conditionLabels = { good: 'Baik', damaged: 'Rusak / NG', unchecked: 'Belum dicek' };
const formatDate = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta',
});

function describeHistory(row, locationLabel) {
  if (row.action === 'dispatch') return [row.destination, row.document_number].filter(Boolean).join(' · ');
  if (row.action === 'return') return [locationLabel(row.to_location), conditionLabels[row.return_condition], row.document_number].filter(Boolean).join(' · ');
  if (row.action === 'move') return `${row.from_location ? locationLabel(row.from_location) : 'Global'} → ${row.to_location ? locationLabel(row.to_location) : 'Global'}`;
  return [row.item_code, row.kanban_id].filter(Boolean).join(' · ');
}

export default function PackingAssetHistory({ history, locationLabel = (code) => code }) {
  if (!history.length) return <p className="text-sm text-slate-600">Belum ada aktivitas wadah.</p>;
  return (
    <ol className="divide-y divide-slate-100">
      {history.map((row) => (
        <li key={row.id} className="py-2.5 first:pt-0 last:pb-0">
          <span className="text-sm font-medium text-slate-900">{actionLabels[row.action]}</span>
          <p className="text-sm text-slate-600">{describeHistory(row, locationLabel)}</p>
          <p className="mt-1 text-xs text-slate-500">{[formatDate.format(new Date(row.created_at)), row.operator_name].filter(Boolean).join(' · ')}</p>
        </li>
      ))}
    </ol>
  );
}
