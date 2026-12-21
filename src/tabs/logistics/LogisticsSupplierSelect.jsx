import SearchableSelectDropdown from '../../components/SearchableSelectDropdown';

const optionLabel = (supplier) => supplier.name && supplier.name !== supplier.id
  ? `${supplier.id} · ${supplier.name}`
  : String(supplier.id);

export default function LogisticsSupplierSelect({ vendors, value, onChange, label = 'Supplier', disabled = false }) {
  return <div className="min-w-0 space-y-1">
    <span className="block text-xs font-semibold text-slate-600">{label}</span>
    <SearchableSelectDropdown options={vendors} value={value} onChange={onChange} disabled={disabled}
      ariaLabel={label} getOptionLabel={optionLabel} allowClear={false} selectTextOnFocus
      placeholder={`Ketik kode atau nama ${label === 'Customer' ? 'customer' : 'supplier'}…`} controlClassName="rounded-md shadow-none" />
  </div>;
}
