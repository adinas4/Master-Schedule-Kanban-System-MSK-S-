import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Download,
  Edit,
  Flag,
  FileSpreadsheet,
  FileUp,
  PackageCheck,
  Plus,
  Route,
  Save,
  Trash2,
  X as XIcon,
} from 'lucide-react';
import BomManager from '../components/BomManager';
import IdentificationLabelModal from '../components/IdentificationLabelModal';
import SearchableSelectDropdown from '../components/SearchableSelectDropdown';
import { formatMaterialSpecification, isMaterialSpecificationCategory, normalizeMaterialForm } from '../utils/materialSpecification';
import { formatMasterLocationLabel, getStandardLocationType, isLegacyLocation, standardLocationTypes } from '../utils/masterLocation';

const packingTypeLabels = {
  box: 'Box',
  carton: 'Dus',
  bundle: 'Bundle',
  dolly: 'Dolly',
  transfer_dolly: 'Dolly Transfer',
  pallet: 'Pallet',
  rack: 'Rack',
  other: 'Lainnya',
};
const isDollyPackingType = (type) => type === 'dolly' || type === 'transfer_dolly';
const packingSizeFields = [
  ['outerLengthMm', 'Panjang luar (mm)'],
  ['outerWidthMm', 'Lebar luar (mm)'],
  ['outerHeightMm', 'Tinggi luar (mm)'],
  ['innerLengthMm', 'Panjang dalam (mm)'],
  ['innerWidthMm', 'Lebar dalam (mm)'],
  ['innerHeightMm', 'Tinggi dalam (mm)'],
  ['tareKg', 'Berat kosong (kg)'],
  ['maxLoadKg', 'Batas muatan (kg)'],
];
const formatPackingSize = (specifications, prefix) => {
  const dimensions = ['Length', 'Width', 'Height'].map((axis) => specifications?.[`${prefix}${axis}Mm`]);
  return dimensions.some((value) => value != null)
    ? `${dimensions.map((value) => value ?? '–').join(' × ')} mm`
    : '–';
};

const TabMasterRef = (props) => {
  const {
    activeConfigModal,
    addModelCodeToItemForm,
    apiFetch,
    appendConfigToken,
    areaForm,
    bomProcessOptions,
    canImportExport,
    canViewMaster,
    canManageMaster,
    canManageVendors,
    canManageItems,
    categoryForm,
    categoryNameByCode,
    closeConfigModal,
    configModalDraft,
    configModalKey,
    configModalValue,
    customerForm,
    deliveryForm,
    editingLocationId,
    fetchMasterReferences,
    fifoMethodOptions,
    filteredMasterItems,
    formatModelCodes,
    formatRelationList,
    handleDeleteMaster,
    handleDeleteModel,
    handleDeleteProcess,
    handleDownloadItemsTemplate,
    handleEditModel,
    handleEditProcess,
    handleExportItemsXls,
    handleExportBomProjectXls,
    handleSaveArea,
    handleSaveCategory,
    handleSaveConfig,
    handleSaveCustomer,
    handleSaveDelivery,
    handleSaveItemMaster,
    handleSaveLocation,
    handleSaveModel,
    handleSaveProcess,
    handleSavePacking,
    handleSavePlant,
    handleSaveVendor,
    handleSaveWarehouse,
    itemBulkCategory,
    itemBulkCustomer,
    itemBulkOpen,
    itemBulkSaving,
    itemBulkRoutingTemplateCode,
    itemBulkRoutingMode,
    itemBulkRoutingSaving,
    itemBulkShelfLife,
    itemBulkSupplier,
    itemBulkTypePack,
    itemCustomerMap,
    itemMasterForm,
    itemMenuOpen,
    itemModelEntry,
    itemsImportRef,
    itemSupplierMap,
    itemTableFilters,
    itemDuplicateKeySets,
    locationForm,
    mainTab,
    masterAreas,
    masterCategories,
    masterCategoryOptions,
    masterConfig,
    masterCustomers,
    masterDeliveries,
    masterError,
    masterFormVisible,
    masterEditingItemCode,
    masterItems,
    masterItemsPaginationMeta,
    masterLoading,
    masterLocations,
    masterModels,
    masterModelsMap,
    masterProcesses,
    masterPackings,
    masterPlants,
    masterRefTab,
    masterVendorSearch,
    masterVendors,
    masterWarehouses,
    modelCatalogForm,
    modelFormVisible,
    processCatalogForm,
    processFormVisible,
    openConfigModal,
    packingForm,
    packingNameByCode,
    parseModelCodes,
    plantForm,
    removeModelCodeFromItemForm,
    renderPaginationControls,
    resetMasterForms,
    selectedItemCodes,
    setActiveMenu,
    setAreaForm,
    setCategoryForm,
    setConfigModalDraft,
    setConfigModalValue,
    setCustomerForm,
    setDeliveryForm,
    setEditingAreaId,
    setEditingCategoryCode,
    setEditingCustomerId,
    setEditingDeliveryId,
    setEditingLocationId,
    setEditingModelCode,
    setEditingProcessCode,
    editingPackingCode,
    setEditingPackingCode,
    setEditingPlantId,
    setEditingVendorId,
    setEditingWarehouseId,
    setItemBulkCategory,
    setItemBulkCustomer,
    setItemBulkOpen,
    setItemBulkSaving,
    setItemBulkRoutingTemplateCode,
    setItemBulkRoutingMode,
    setItemBulkRoutingSaving,
    setItemBulkShelfLife,
    setItemBulkSupplier,
    setItemBulkTypePack,
    setItemMasterForm,
    setItemMenuOpen,
    setItemModelEntry,
    setItemTableFilters,
    setLocationForm,
    setMasterEditingItemCode,
    setMasterFormVisible,
    setMasterRefTab,
    setMasterVendorSearch,
    setModelCatalogForm,
    setModelFormVisible,
    setProcessCatalogForm,
    setProcessFormVisible,
    setPackingForm,
    setPlantForm,
    setSelectedItemCodes,
    setVendorForm,
    setWarehouseForm,
    showToastMessage,
    vendorForm,
    vendorTypeOptions,
    warehouseForm,
    warehouseTypeOptions,
  } = props;

  const [localItemFilters, setLocalItemFilters] = useState(itemTableFilters || {});
  const lastFiltersRef = useRef(itemTableFilters || {});
  const [orgSubTab, setOrgSubTab] = useState('warehouse');
  const [configSubTab, setConfigSubTab] = useState('format');
  const itemImageInputRef = useRef(null);
  const itemPackingStandardInputRef = useRef(null);
  const [itemImageUploading, setItemImageUploading] = useState(false);
  const [itemImagePreview, setItemImagePreview] = useState(null);
  const [itemImageError, setItemImageError] = useState('');
  const [itemPackingStandardUploading, setItemPackingStandardUploading] = useState(false);
  const [itemPackingStandardError, setItemPackingStandardError] = useState('');
  const [identificationLabel, setIdentificationLabel] = useState(null);
  const labelQueryHandledRef = useRef('');
  const closeItemEditor = () => {
    resetMasterForms();
    setMasterFormVisible((prev) => ({ ...prev, item: false }));
  };
  const areFiltersEqual = (a, b) => (
    (a?.duplicatesOnly ?? false) === (b?.duplicatesOnly ?? false)
    && String(a?.code ?? '') === String(b?.code ?? '')
    && String(a?.partNo ?? '') === String(b?.partNo ?? '')
    && String(a?.name ?? '') === String(b?.name ?? '')
    && String(a?.category ?? '') === String(b?.category ?? '')
    && String(a?.unit ?? '') === String(b?.unit ?? '')
    && String(a?.materialSpec ?? '') === String(b?.materialSpec ?? '')
    && String(a?.typePack ?? '') === String(b?.typePack ?? '')
    && String(a?.supplier ?? '') === String(b?.supplier ?? '')
    && String(a?.customer ?? '') === String(b?.customer ?? '')
    && String(a?.status ?? '') === String(b?.status ?? '')
    && String(a?.model ?? '') === String(b?.model ?? '')
  );
  const normalizeItemActiveStatus = (value) => {
    const raw = String(value ?? '').trim().toLowerCase();
    if (!raw) return 'active';
    const compact = raw.replace(/[^a-z0-9]+/g, '');
    return ['inactive', 'nonactive', 'nonaktif', 'tidakaktif', 'disabled', 'disable', '0', 'false'].includes(compact)
      ? 'inactive'
      : 'active';
  };
  const locationTypeOptions = standardLocationTypes;
  const [locationTypeFilter, setLocationTypeFilter] = useState('');
  const isProcessLocationType = (value) => {
    const normalized = getStandardLocationType(value);
    return normalized === 'Production Line' || normalized === 'Work Center';
  };
  const buildWarehouseLabel = (warehouse) => {
    if (!warehouse) return '';
    const warehouseId = String(warehouse.id || '').trim();
    const warehouseName = String(warehouse.name || '').trim();
    return [warehouseId, warehouseName].filter(Boolean).join(' - ');
  };
  const standardUnitOptions = [
    'PCS',
    'BOX',
    'PACK',
    'SET',
    'UNIT',
    'KG',
    'GR',
    'G',
    'M',
    'MTR',
    'CM',
    'MM',
    'L',
    'LTR',
    'ML',
    'M2',
    'M3',
    'ROLL',
    'BUNDLE',
    'PAIR',
    'DOZ',
  ];
  const routingTemplateItems = useMemo(() => (
    Array.isArray(masterItems) ? masterItems : []
  ).filter((item) => {
    const flow = Array.isArray(item?.process_routing) && item.process_routing.length > 0
      ? item.process_routing
      : Array.isArray(item?.process_flow) && item.process_flow.length > 0
        ? item.process_flow
        : [];
    const hasRoutingText = flow.length > 0;
    const hasLine = String(item?.line_production || '').trim();
    const hasLocation = String(item?.location_name || '').trim();
    const hasCycle = Number(item?.cycle_time_seconds || 0) > 0;
    const hasLead = Number(item?.lead_time_days || 0) > 0;
    return hasRoutingText || hasLine || hasLocation || hasCycle || hasLead;
  }), [masterItems]);
  const itemWarehouseOptions = useMemo(() => {
    const seen = new Set();
    return (masterWarehouses || [])
      .map((warehouse) => {
        const value = String(warehouse.id || '').trim();
        return {
          value,
          label: buildWarehouseLabel(warehouse),
          warehouse,
        };
      })
      .filter((option) => {
        if (!option.value || seen.has(option.value)) return false;
        seen.add(option.value);
        return true;
      });
  }, [masterWarehouses]);
  const itemPackingOptions = useMemo(() => {
    const seen = new Set();
    return (masterPackings || [])
      .map((packing) => {
        const value = String(packing.code || '').trim();
        const name = String(packing.name || '').trim();
        return {
          value,
          label: [value, name].filter(Boolean).join(' - '),
          packing,
        };
      })
      .filter((option) => {
        if (!option.value || seen.has(option.value)) return false;
        seen.add(option.value);
        return true;
      });
  }, [masterPackings]);
  const itemProcessOptions = useMemo(() => {
    const seen = new Set();
    return (masterProcesses || [])
      .map((process) => {
        const value = String(process.code || '').trim();
        return {
          value,
          label: [String(process.code || '').trim(), String(process.name || '').trim()].filter(Boolean).join(' - '),
          process,
        };
      })
      .filter((option) => {
        if (!option.value || seen.has(option.value)) return false;
        seen.add(option.value);
        return true;
      });
  }, [masterProcesses]);
  const getItemCategoryCode = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '-';
    const matched = (masterCategories || []).find((category) => (
      String(category.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(category.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    if (matched) return String(matched.code || '').trim();
    const lowered = raw.toLowerCase();
    const matchedByKeyword = (masterCategories || []).find((category) => {
      const code = String(category.code || '').trim().toLowerCase();
      const name = String(category.name || '').trim().toLowerCase();
      return (
        (lowered.includes('raw') && (code.includes('raw') || name.includes('raw'))) ||
        (lowered.includes('indirect') && (code.includes('indirect') || name.includes('indirect'))) ||
        (lowered.includes('consum') && (code.includes('consum') || name.includes('consum'))) ||
        (lowered.includes('subcon') && (code.includes('subcon') || name.includes('subcon'))) ||
        (lowered.includes('child') && (code.includes('child') || name.includes('child'))) ||
        (lowered.includes('sub assy') && (code.includes('sub') || name.includes('sub'))) ||
        (lowered.includes('subassy') && (code.includes('sub') || name.includes('sub'))) ||
        (lowered.includes('fin') && (code.includes('fg') || name.includes('finish') || name.includes('fg')))
      );
    });
    return matchedByKeyword ? String(matchedByKeyword.code || '').trim() : raw;
  };
  const isProductionOutputItemCategory = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return false;
    const matched = (masterCategories || []).find((category) => (
      String(category.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(category.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    const text = [
      raw,
      matched?.code || '',
      matched?.name || '',
    ].join(' ').toLowerCase();
    const compact = text.replace(/[^a-z0-9]+/g, '');
    return (
      compact === 'fg'
      || compact === 'sa'
      || compact === 'cp'
      || compact.includes('finishedgood')
      || compact.includes('finishgood')
      || compact.includes('finishgoods')
      || compact.includes('childpart')
      || compact.includes('assembly')
      || compact.includes('assy')
      || compact.includes('subassy')
      || compact.includes('subassembly')
    );
  };
  const isCustomerSuppliedItemCategory = (value) => {
    const compact = String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    return ['ssp', 'issp', 'suppliedsupplypart', 'indirectssp', 'customersuppliedmaterial'].includes(compact);
  };
  const isCustomerAllowedItemCategory = (value) => (
    isProductionOutputItemCategory(value) || isCustomerSuppliedItemCategory(value)
  );
  const isSupplierAllowedItemCategory = (value) => !isCustomerAllowedItemCategory(value);
  const isItemCustomerEnabled = isCustomerAllowedItemCategory(itemMasterForm?.type);
  const isItemSupplierEnabled = isSupplierAllowedItemCategory(itemMasterForm?.type);
  const renderRelationCodeBadges = (rows = [], idKey = 'vendorId') => {
    const entries = [];
    const seen = new Set();
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      const code = String(row?.[idKey] || '').trim();
      if (!code) return;
      const share = Number(row?.sharePercent || 0);
      const key = `${code}-${Number.isFinite(share) ? share : 0}`;
      if (seen.has(key)) return;
      seen.add(key);
      entries.push({ code, share: Number.isFinite(share) ? share : 0 });
    });
    if (entries.length === 0) return <span className="text-slate-400">-</span>;
    return (
      <div className="flex max-w-[150px] flex-wrap gap-1">
        {entries.map((entry) => (
          <span
            key={`${idKey}-${entry.code}-${entry.share}`}
            className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700"
          >
            <span>{entry.code}</span>
            {entry.share > 0 && <span className="text-sky-500">({entry.share}%)</span>}
          </span>
        ))}
      </div>
    );
  };

  useEffect(() => {
    if (isItemCustomerEnabled) return;
    if (!Array.isArray(itemMasterForm?.customers) || itemMasterForm.customers.length === 0) return;
    setItemMasterForm((prev) => ({ ...prev, customers: [] }));
  }, [isItemCustomerEnabled, itemMasterForm?.customers?.length, setItemMasterForm]);

  useEffect(() => {
    if (isItemSupplierEnabled) return;
    if (!Array.isArray(itemMasterForm?.suppliers) || itemMasterForm.suppliers.length === 0) return;
    setItemMasterForm((prev) => ({ ...prev, suppliers: [] }));
  }, [isItemSupplierEnabled, itemMasterForm?.suppliers?.length, setItemMasterForm]);

  const getItemPackingCode = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '-';
    const matched = (masterPackings || []).find((packing) => (
      String(packing.code || '').trim().toLowerCase() === raw.toLowerCase()
      || String(packing.name || '').trim().toLowerCase() === raw.toLowerCase()
    ));
    return matched ? String(matched.code || raw).trim() : raw;
  };
  const getItemModelCodesOnly = (item) => {
    const sourceCodes = Array.isArray(item?.modelCodes) && item.modelCodes.length > 0
      ? item.modelCodes
      : parseModelCodes(item?.model || '');
    return formatModelCodes(masterModelsMap, sourceCodes) || '-';
  };
  const itemProcessRoutingRows = useMemo(() => {
    const rows = Array.isArray(itemMasterForm?.processRouting) && itemMasterForm.processRouting.length > 0
      ? itemMasterForm.processRouting
      : [{
        processCode: '',
        processName: '',
        workCenter: '',
        processType: '',
        appliesToLevel: 'All',
        sequence: 1,
        cycleTimeSeconds: '',
      }];
    return rows;
  }, [itemMasterForm?.processRouting]);
  const updateItemProcessRoutingRow = (rowIndex, patch) => {
    setItemMasterForm((prev) => {
      const nextRows = Array.isArray(prev.processRouting) ? [...prev.processRouting] : [];
      while (nextRows.length <= rowIndex) {
        nextRows.push({
          processCode: '',
          processName: '',
          workCenter: '',
          processType: '',
          appliesToLevel: 'All',
          sequence: nextRows.length + 1,
          cycleTimeSeconds: '',
        });
      }
      nextRows[rowIndex] = { ...nextRows[rowIndex], ...patch };
      return { ...prev, processRouting: nextRows };
    });
  };
  const addItemProcessRoutingRow = () => {
    setItemMasterForm((prev) => ({
      ...prev,
      processRouting: [
        ...(Array.isArray(prev.processRouting) ? prev.processRouting : []),
        {
          processCode: '',
          processName: '',
          workCenter: '',
          processType: '',
          appliesToLevel: 'All',
          sequence: (Array.isArray(prev.processRouting) ? prev.processRouting.length : 0) + 1,
          cycleTimeSeconds: '',
        },
      ],
    }));
  };
  const removeItemProcessRoutingRow = (rowIndex) => {
    setItemMasterForm((prev) => {
      const nextRows = (Array.isArray(prev.processRouting) ? prev.processRouting : []).filter((_, index) => index !== rowIndex);
      return { ...prev, processRouting: nextRows };
    });
  };
  const handleItemProcessRoutingChange = (rowIndex, value) => {
    const processCode = String(value || '').trim();
    const matchedProcess = (masterProcesses || []).find((process) => String(process.code || '').trim() === processCode) || null;
    const currentRow = Array.isArray(itemMasterForm?.processRouting) ? itemMasterForm.processRouting[rowIndex] : null;
    updateItemProcessRoutingRow(rowIndex, {
      processCode,
      processName: matchedProcess?.name || processCode,
      workCenter: String(matchedProcess?.work_center || '').trim(),
      processType: String(matchedProcess?.process_type || '').trim(),
      appliesToLevel: String(matchedProcess?.applies_to_level || 'All').trim() || 'All',
      cycleTimeSeconds: String(currentRow?.cycleTimeSeconds || '').trim() || String(matchedProcess?.standard_time ?? ''),
    });
  };
  const handleItemWarehouseChange = (value, option = null) => {
    const nextLocationId = String(value || '').trim();
    const selectedWarehouse = option?.warehouse || (masterWarehouses || []).find(
      (warehouse) => String(warehouse.id || '').trim() === nextLocationId,
    );
    const nextLocationName = selectedWarehouse ? buildWarehouseLabel(selectedWarehouse) : '';
    setItemMasterForm((prev) => ({
      ...prev,
      locationId: nextLocationId,
      locationName: nextLocationName,
    }));
  };
  const handleItemLineProductionChange = (value) => {
    setItemMasterForm((prev) => ({ ...prev, lineProduction: String(value || '').trim() }));
  };

  const processTypeOptions = useMemo(() => {
    const defaults = ['Subcon', 'Assembly', 'Machining', 'Welding', 'Painting', 'Inspection', 'Packing', 'Other'];
    const dynamic = (masterProcesses || [])
      .map((process) => String(process.process_type || process.processType || '').trim())
      .filter(Boolean);
    return Array.from(new Set([...defaults, ...dynamic])).filter(Boolean);
  }, [masterProcesses]);
  const processWorkCenterOptions = useMemo(() => {
    const seen = new Set();
    return (masterLocations || [])
      .map((location) => {
        const locationId = String(location.id || '').trim();
        const lineDescription = getStandardLocationType(location.line_description || location.lineDescription);
        return {
          value: locationId,
          label: formatMasterLocationLabel(location),
          isProcessType: !isLegacyLocation(location) && isProcessLocationType(lineDescription),
        };
      })
      .filter((option) => {
        if (!option.value || seen.has(option.value)) return false;
        seen.add(option.value);
        return true;
      });
  }, [masterLocations]);
  const getProcessWorkCenterLabel = (value) => {
    const raw = String(value || '').trim();
    if (!raw) return '-';
    const matched = processWorkCenterOptions.find(
      (option) => option.value === raw || String(option.label || '').toLowerCase() === raw.toLowerCase(),
    );
    return matched?.label || raw;
  };
  const warehouseById = useMemo(
    () => new Map((masterWarehouses || []).map((wh) => [wh.id, wh])),
    [masterWarehouses],
  );
  const areaById = useMemo(
    () => new Map((masterAreas || []).map((area) => [area.id, area])),
    [masterAreas],
  );
  const getIdentificationLabelType = (value) => {
    const categoryCode = getItemCategoryCode(value);
    const matchedCategory = (masterCategories || []).find((category) => (
      String(category.code || '').trim().toLowerCase() === String(categoryCode || '').trim().toLowerCase()
      || String(category.name || '').trim().toLowerCase() === String(value || '').trim().toLowerCase()
    ));
    const compact = [value, categoryCode, matchedCategory?.name]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
    if (compact === 'rm' || compact.includes('rawmaterial') || compact.includes('bahanbaku')) return 'RAW MATERIAL';
    if (compact === 'fg' || compact.includes('finishedgood') || compact.includes('finishgood')) return 'FG';
    if (compact === 'im' || compact.includes('indirect') || compact.includes('consumable')) return 'INDIRECT';
    return 'CHILDPART';
  };
  const buildItemIdentificationLabel = (item) => {
    const itemCode = String(item.code || '').trim();
    const locationId = String(item.location_id || item.locationId || '').trim();
    const location = (masterLocations || []).find((row) => String(row.id || '').trim() === locationId) || null;
    const locationText = location
      ? formatMasterLocationLabel(location)
      : (item.location_name || item.locationName || locationId || '-');
    const packQty = Number(item.pack_qty ?? item.packQty ?? 0);
    const customerText = (itemCustomerMap.get(itemCode) || [])
      .map((row) => String(row.customerId || row.customer_id || row.customerName || '').trim())
      .filter(Boolean)
      .join(', ');
    const webOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    return {
      kind: 'item',
      kindLabel: 'Master Item',
      code: itemCode,
      partNo: String(item.part_no || item.partNo || '').trim(),
      name: String(item.name || '').trim(),
      location: locationText,
      customer: customerText || '-',
      packQty: packQty > 0 ? String(packQty) : '-',
      model: String(item.model || '').trim() || '-',
      maxStock: '-',
      minStock: '-',
      imageUrl: item.image_url || item.imageUrl || item.image_thumb_url || item.imageThumbUrl || '',
      category: item.type,
      labelType: getIdentificationLabelType(item.type),
      qrValue: webOrigin ? `${webOrigin}/public/identification-label/${encodeURIComponent(itemCode)}` : itemCode,
    };
  };
  const enrichIdentificationLabelKanbanStock = async (entry) => {
    try {
      const current = await apiFetch(`/api/public/identification-label/${encodeURIComponent(entry.code)}`);
      return { ...entry, maxStock: current.maxStock || '-', minStock: current.minStock || '-' };
    } catch (_error) {
      return entry;
    }
  };
  const openItemIdentificationLabel = async (item) => {
    const entry = await enrichIdentificationLabelKanbanStock(buildItemIdentificationLabel(item));
    setIdentificationLabel({ labels: [entry], repeatSingle: true, title: entry.code });
  };
  const openLocationIdentificationLabel = async (location) => {
    const locationId = String(location?.id || '').trim();
    if (!locationId) return;
    const normalizedLocationId = locationId.toLowerCase();
    const locationItems = (masterItems || []).filter((item) => [
      item.location_id,
      item.locationId,
      item.line_production,
      item.lineProduction,
    ].some((value) => String(value || '').trim().toLowerCase() === normalizedLocationId));
    if (locationItems.length === 0) {
      showToastMessage(`Belum ada UNIQ pada lokasi ${locationId}.`, '', null, 'warning');
      return;
    }
    const labels = await Promise.all(locationItems.map((item) => enrichIdentificationLabelKanbanStock(buildItemIdentificationLabel(item))));
    setIdentificationLabel({
      labels,
      repeatSingle: false,
      title: `Lokasi ${locationId}`,
    });
  };
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search || '');
    const itemCode = String(params.get('label') || '').trim();
    const locationId = String(params.get('location') || '').trim();
    const queryKey = itemCode ? `item:${itemCode}` : locationId ? `location:${locationId}` : '';
    if (!queryKey || labelQueryHandledRef.current === queryKey) return;
    if (itemCode) {
      const item = (masterItems || []).find((row) => String(row.code || '').trim().toLowerCase() === itemCode.toLowerCase());
      if (!item) return;
      labelQueryHandledRef.current = queryKey;
      openItemIdentificationLabel(item);
      return;
    }
    const location = (masterLocations || []).find((row) => String(row.id || '').trim().toLowerCase() === locationId.toLowerCase())
      || { id: locationId };
    const hasItems = (masterItems || []).some((item) => [item.location_id, item.locationId, item.line_production, item.lineProduction]
      .some((value) => String(value || '').trim().toLowerCase() === locationId.toLowerCase()));
    if (!hasItems) return;
    labelQueryHandledRef.current = queryKey;
    openLocationIdentificationLabel(location);
  }, [masterItems, masterLocations, itemCustomerMap]);
  const itemProductionSourceMeta = useMemo(() => {
    const warehouseId = String(itemMasterForm?.locationId || '').trim();
    const lineId = String(itemMasterForm?.lineProduction || '').trim();
    const warehouse = warehouseById.get(warehouseId) || null;
    const line = (masterLocations || []).find((location) => String(location.id || '').trim() === lineId) || null;
    const areaId = String(line?.area_id || line?.areaId || '').trim();
    const area = areaById.get(areaId) || null;
    const plant = (masterPlants || []).find((row) => String(row.id || '').trim() === String(area?.plant_id || area?.plantId || '').trim()) || null;
    return {
      warehouse: buildWarehouseLabel(warehouse) || itemMasterForm?.locationName || warehouseId || '-',
      line: formatMasterLocationLabel(line) || getProcessWorkCenterLabel(lineId),
      area: area ? `${area.id} - ${area.name}` : '-',
      plant: plant ? `${plant.id} - ${plant.name}` : String(warehouse?.site || plant?.site || '').trim() || '-',
    };
  }, [areaById, itemMasterForm?.lineProduction, itemMasterForm?.locationId, itemMasterForm?.locationName, masterLocations, masterPlants, warehouseById]);
  const masterFormHelperText = {
    warehouse: 'Gedung fisik atau fungsi utama secara keseluruhan. Contoh: Gudang Material (RM), Gudang Barang Jadi (FG).',
    area: 'Pembagian zona atau blok di dalam Gudang. Contoh: Area Karantina, Area Rak Besi.',
    location: 'Titik koordinat paling spesifik untuk meletakkan barang fisik. Contoh: Rak A-01, Bin B-05, Palet 12.',
    productionLine: 'Jalur produksi atau area perakitan secara keseluruhan. Contoh: Line Perakitan Rangka, Line Pengecatan.',
    workCenter: 'Titik mesin atau stasiun kerja spesifik di dalam Line. Contoh: Mesin Las 01, Meja Inspeksi 02.',
  };
  const itemFieldToneClasses = {
    identity: 'border-sky-200 bg-sky-50/70 focus:border-sky-400 focus:ring-2 focus:ring-sky-100',
    reference: 'border-indigo-200 bg-indigo-50/60 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100',
    packing: 'border-amber-200 bg-amber-50/70 focus:border-amber-400 focus:ring-2 focus:ring-amber-100',
    process: 'border-violet-200 bg-violet-50/70 focus:border-violet-400 focus:ring-2 focus:ring-violet-100',
    timing: 'border-emerald-200 bg-emerald-50/70 focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100',
    relation: 'border-teal-200 bg-teal-50/60 focus:border-teal-400 focus:ring-2 focus:ring-teal-100',
  };
  const getItemFieldClass = (tone = 'identity', extra = '') => (
    `h-10 w-full border rounded-lg px-3 py-2 text-sm outline-none transition ${itemFieldToneClasses[tone] || itemFieldToneClasses.identity} ${extra}`.trim()
  );
  const getItemCompactFieldClass = (tone = 'identity', extra = '') => (
    `h-7 w-full border rounded px-2 py-1 text-xs outline-none transition ${itemFieldToneClasses[tone] || itemFieldToneClasses.identity} ${extra}`.trim()
  );
  const getSearchableControlClass = (tone = 'reference') => (
    `min-h-10 rounded-lg border text-sm ${itemFieldToneClasses[tone] || itemFieldToneClasses.reference}`
  );
  const itemFormLabelClass = 'mb-1.5 block text-xs font-semibold text-slate-700';
  const renderItemFormGroup = (label, child, className = '') => (
    <div className={`min-w-0 ${className}`.trim()}>
      <label className={itemFormLabelClass}>{label}</label>
      {child}
    </div>
  );

  useEffect(() => {
    setLocalItemFilters(itemTableFilters || {});
    lastFiltersRef.current = itemTableFilters || {};
  }, [itemTableFilters]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (!areFiltersEqual(localItemFilters, lastFiltersRef.current)) {
        setItemTableFilters(localItemFilters);
        lastFiltersRef.current = localItemFilters;
      }
    }, 400);
    return () => clearTimeout(handle);
  }, [localItemFilters, setItemTableFilters]);

  useEffect(() => {
    const nextPreview = itemMasterForm?.imageThumbUrl || itemMasterForm?.imageUrl || null;
    setItemImagePreview(nextPreview);
  }, [itemMasterForm?.imageThumbUrl, itemMasterForm?.imageUrl]);

  const handleItemImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const itemCode = masterEditingItemCode || itemMasterForm?.code;
    if (!itemCode) {
      setItemImageError('Isi kode item terlebih dahulu.');
      if (itemImageInputRef.current) itemImageInputRef.current.value = '';
      return;
    }
    const hasExistingItem = (masterItems || []).some((item) => item.code === itemCode);
    if (!hasExistingItem && !masterEditingItemCode) {
      setItemImageError('Simpan item terlebih dahulu sebelum upload.');
      if (itemImageInputRef.current) itemImageInputRef.current.value = '';
      return;
    }
    setItemImageUploading(true);
    setItemImageError('');
    try {
      const payload = new FormData();
      payload.append('image', file);
      const response = await apiFetch(`/api/master/items/${encodeURIComponent(itemCode)}/image`, {
        method: 'POST',
        body: payload,
      });
      const imageUrl = response?.imageUrl || response?.image_url || '';
      const imageThumbUrl = response?.imageThumbUrl || response?.image_thumb_url || '';
      setItemMasterForm((prev) => ({
        ...prev,
        imageUrl: imageUrl || prev.imageUrl,
        imageThumbUrl: imageThumbUrl || prev.imageThumbUrl,
      }));
      if (imageThumbUrl || imageUrl) {
        setItemImagePreview(imageThumbUrl || imageUrl);
      }
      if (typeof fetchMasterReferences === 'function') {
        fetchMasterReferences({ silent: true });
      }
      if (showToastMessage) {
        showToastMessage('Gambar item berhasil diunggah.');
      }
    } catch (error) {
      const message = error?.message || 'Gagal mengunggah gambar.';
      setItemImageError(message);
      if (showToastMessage) showToastMessage(message, '', null, 'error');
    } finally {
      setItemImageUploading(false);
      if (itemImageInputRef.current) itemImageInputRef.current.value = '';
    }
  };

  const handleItemPackingStandardUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const itemCode = masterEditingItemCode || itemMasterForm?.code;
    if (!itemCode) {
      setItemPackingStandardError('Isi kode item terlebih dahulu.');
      if (itemPackingStandardInputRef.current) itemPackingStandardInputRef.current.value = '';
      return;
    }
    const hasExistingItem = (masterItems || []).some((item) => item.code === itemCode);
    if (!hasExistingItem && !masterEditingItemCode) {
      setItemPackingStandardError('Simpan item terlebih dahulu sebelum upload.');
      if (itemPackingStandardInputRef.current) itemPackingStandardInputRef.current.value = '';
      return;
    }
    setItemPackingStandardUploading(true);
    setItemPackingStandardError('');
    try {
      const payload = new FormData();
      payload.append('packingStandard', file);
      const response = await apiFetch(`/api/master/items/${encodeURIComponent(itemCode)}/packing-standard`, {
        method: 'POST',
        body: payload,
      });
      const packingStandardPdfUrl = response?.packingStandardPdfUrl || response?.packing_standard_pdf_url || '';
      setItemMasterForm((prev) => ({ ...prev, packingStandardPdfUrl: packingStandardPdfUrl || prev.packingStandardPdfUrl }));
      if (typeof fetchMasterReferences === 'function') await fetchMasterReferences({ silent: true });
      if (showToastMessage) showToastMessage('Packing Standard berhasil diunggah.');
    } catch (error) {
      const message = error?.message || 'Gagal mengunggah Packing Standard.';
      setItemPackingStandardError(message);
      if (showToastMessage) showToastMessage(message, '', null, 'error');
    } finally {
      setItemPackingStandardUploading(false);
      if (itemPackingStandardInputRef.current) itemPackingStandardInputRef.current.value = '';
    }
  };

  const handleQuickSaveModelForItem = async () => {
    const savedModel = await handleSaveModel?.();
    if (!savedModel?.code) return;
    const savedCode = String(savedModel.code || '').trim();
    if (!savedCode) return;
    setItemModelEntry(savedCode);
    setItemMasterForm((prev) => {
      const existing = prev.modelCodes || [];
      if (existing.includes(savedCode)) return prev;
      return { ...prev, modelCodes: [...existing, savedCode] };
    });
  };

  const allowMasterEdit = !!canManageMaster;
  const allowVendorEdit = !!(canManageVendors || canManageMaster);
  const [orgSearch, setOrgSearch] = useState('');
  const [vendorSearch, setVendorSearch] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [processSearch, setProcessSearch] = useState('');
  const [categorySearch, setCategorySearch] = useState('');
  const [packingSearch, setPackingSearch] = useState('');
  const [masterRefPagination, setMasterRefPagination] = useState({});
  const masterRefPageSizeOptions = [25, 50, 100, 250];

  const matchesSearch = (row, query, selectors) => {
    const normalizedQuery = String(query || '').trim().toLowerCase();
    if (!normalizedQuery) return true;
    return selectors.some((selector) => String(selector(row) || '').toLowerCase().includes(normalizedQuery));
  };

  useEffect(() => {
    if (typeof masterVendorSearch !== 'string') return;
    setVendorSearch(masterVendorSearch);
  }, [masterVendorSearch]);

  const filteredVendors = useMemo(() => {
    if (!vendorSearch) return masterVendors;
    const query = String(vendorSearch || '').trim().toLowerCase();
    if (!query) return masterVendors;
    return (masterVendors || []).filter((vendor) => {
      const id = String(vendor.id || '').toLowerCase();
      const name = String(vendor.name || '').toLowerCase();
      const type = String(vendor.type || '').toLowerCase();
      const email = String(vendor.email || '').toLowerCase();
      return id.includes(query) || name.includes(query) || type.includes(query) || email.includes(query);
    });
  }, [masterVendors, vendorSearch]);
  const filteredCustomers = useMemo(() => (
    (masterCustomers || []).filter((customer) => matchesSearch(customer, customerSearch, [
      (row) => row.id,
      (row) => row.name,
      (row) => row.email,
      (row) => row.lead_time_days,
    ]))
  ), [customerSearch, masterCustomers]);
  const filteredModels = useMemo(() => (
    (masterModels || []).filter((model) => matchesSearch(model, modelSearch, [
      (row) => row.code,
      (row) => row.name,
    ]))
  ), [masterModels, modelSearch]);
  const filteredProcesses = useMemo(() => (
    (masterProcesses || []).filter((process) => matchesSearch(process, processSearch, [
      (row) => row.code,
      (row) => row.name,
      (row) => row.process_type || row.processType,
      (row) => row.applies_to_level || row.appliesToLevel,
      (row) => row.work_center || row.workCenter,
      (row) => row.sequence,
      (row) => row.standard_time,
    ]))
  ), [masterProcesses, processSearch]);
  const filteredCategories = useMemo(() => (
    (masterCategories || []).filter((category) => matchesSearch(category, categorySearch, [
      (row) => row.code,
      (row) => row.name,
    ]))
  ), [categorySearch, masterCategories]);
  const filteredPackings = useMemo(() => (
    (masterPackings || []).filter((packing) => matchesSearch(packing, packingSearch, [
      (row) => row.code,
      (row) => row.name,
    ]))
  ), [masterPackings, packingSearch]);
  const getAreaWarehouseId = (area) => area?.warehouse_id || area?.plant_id || '';
  const getWarehouseLabel = (warehouseId) => {
    if (!warehouseId) return '-';
    const wh = warehouseById.get(warehouseId);
    return wh ? `${wh.id} - ${wh.name}` : warehouseId;
  };
  const getAreaLabel = (areaId) => {
    if (!areaId) return '-';
    const area = areaById.get(areaId);
    return area ? `${area.id} - ${area.name}` : areaId;
  };
  const filteredWarehouses = useMemo(() => (
    (masterWarehouses || []).filter((warehouse) => matchesSearch(warehouse, orgSearch, [
      (row) => row.id,
      (row) => row.name,
      (row) => row.site,
      (row) => row.type,
    ]))
  ), [masterWarehouses, orgSearch]);
  const filteredAreas = useMemo(() => (
    (masterAreas || []).filter((area) => matchesSearch(area, orgSearch, [
      (row) => row.id,
      (row) => row.name,
      (row) => getAreaWarehouseId(row),
      (row) => getWarehouseLabel(getAreaWarehouseId(row)),
    ]))
  ), [masterAreas, orgSearch, warehouseById]);
  const standardLocations = useMemo(() => (masterLocations || []).filter((location) => !isLegacyLocation(location)), [masterLocations]);
  const filteredLocations = useMemo(() => (
    standardLocations.filter((location) => (
      !locationTypeFilter || getStandardLocationType(location.line_description || location.lineDescription) === locationTypeFilter
    ) && matchesSearch(location, orgSearch, [
      (row) => row.id,
      (row) => row.line_description || row.lineDescription,
      (row) => row.area_id || row.areaId,
      (row) => getAreaLabel(row.area_id || row.areaId),
      (row) => row.warehouse_id || row.warehouseId,
      (row) => getWarehouseLabel(row.warehouse_id || row.warehouseId),
      (row) => row.fifo_lane || row.fifoLane,
      (row) => row.machine_note || row.machineNote,
    ]))
  ), [areaById, standardLocations, locationTypeFilter, orgSearch, warehouseById]);
  const filteredDeliveries = useMemo(() => (
    (masterDeliveries || []).filter((delivery) => matchesSearch(delivery, orgSearch, [
      (row) => row.id,
      (row) => row.area_id || row.areaId,
      (row) => getAreaLabel(row.area_id || row.areaId),
      (row) => row.address,
    ]))
  ), [areaById, masterDeliveries, orgSearch]);

  const getLocalPage = (key, rows = []) => {
    const safeRows = Array.isArray(rows) ? rows : [];
    const pagination = masterRefPagination[key] || {};
    const pageSize = masterRefPageSizeOptions.includes(Number(pagination.pageSize))
      ? Number(pagination.pageSize)
      : 25;
    const totalRows = safeRows.length;
    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
    const currentPage = Math.min(Math.max(1, Number(pagination.page) || 1), totalPages);
    const startIndex = totalRows === 0 ? 0 : (currentPage - 1) * pageSize;
    const endIndex = Math.min(startIndex + pageSize, totalRows);
    return {
      key,
      rows: safeRows.slice(startIndex, endIndex),
      totalRows,
      totalPages,
      currentPage,
      pageSize,
      startDisplay: totalRows === 0 ? 0 : startIndex + 1,
      endDisplay: endIndex,
    };
  };

  const setLocalPage = (key, patch) => {
    setMasterRefPagination((prev) => ({
      ...prev,
      [key]: {
        ...(prev[key] || {}),
        ...patch,
      },
    }));
  };

  const renderLocalPagination = (pageData) => {
    if (!pageData) return null;
    return (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <div>
          Showing {pageData.startDisplay} to {pageData.endDisplay} of {pageData.totalRows} entries
        </div>
        <div className="flex items-center gap-2">
          <span>Rows per page</span>
          <select
            className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"
            value={pageData.pageSize}
            onChange={(e) => setLocalPage(pageData.key, { pageSize: Number(e.target.value), page: 1 })}
          >
            {masterRefPageSizeOptions.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
          <span>Halaman {pageData.currentPage} dari {pageData.totalPages}</span>
          <button
            type="button"
            disabled={pageData.currentPage <= 1}
            onClick={() => setLocalPage(pageData.key, { page: pageData.currentPage - 1 })}
            className="rounded border border-slate-200 px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={pageData.currentPage >= pageData.totalPages}
            onClick={() => setLocalPage(pageData.key, { page: pageData.currentPage + 1 })}
            className="rounded border border-slate-200 px-3 py-1 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Next
          </button>
        </div>
      </div>
    );
  };

  const warehousePage = getLocalPage('org-warehouse', filteredWarehouses);
  const areaPage = getLocalPage('org-area', filteredAreas);
  const locationPage = getLocalPage('org-location', filteredLocations);
  const deliveryPage = getLocalPage('org-delivery', filteredDeliveries);
  const vendorPage = getLocalPage('vendor', filteredVendors);
  const customerPage = getLocalPage('customer', filteredCustomers);
  const modelPage = getLocalPage('model', filteredModels);
  const processPage = getLocalPage('process', filteredProcesses);
  const categoryPage = getLocalPage('category', filteredCategories);
  const packingPage = getLocalPage('packing', filteredPackings);
  const isLocationProcessEnabled = isProcessLocationType(locationForm?.lineDescription);
  const getProcessScopeLabel = (value) => {
    const normalized = String(value || '').trim().toLowerCase();
    if (normalized === 'single') return 'Single-Level';
    if (normalized === 'multi') return 'Multi-Level';
    return 'All';
  };
  const isCreatingLocation = !editingLocationId;
  const normalizePrefix = (value, fallback) => {
    const trimmed = String(value || '').trim();
    return trimmed || fallback;
  };
  const locationPrefixMap = {
    Warehouse: normalizePrefix(masterConfig?.locationPrefixWarehouse, 'LOC-WH'),
    'Production Line': normalizePrefix(masterConfig?.locationPrefixProduction, 'LOC-PR'),
    'Work Center': normalizePrefix(masterConfig?.locationPrefixWorkCenter, 'LOC-WC'),
  };
  const getLocationPrefix = (locationType) => locationPrefixMap[locationType] || '';
  const escapeRegExp = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const buildNextLocationId = (prefix, locations) => {
    const trimmedPrefix = String(prefix || '').trim().replace(/-+$/, '');
    if (!trimmedPrefix) return '';
    const regex = new RegExp(`^${escapeRegExp(trimmedPrefix)}-(\\d+)$`, 'i');
    let maxCounter = 0;
    (locations || []).forEach((loc) => {
      const idValue = String(loc?.id || '').trim();
      const match = idValue.match(regex);
      if (match) {
        const counter = Number(match[1]);
        if (Number.isFinite(counter)) maxCounter = Math.max(maxCounter, counter);
      }
    });
    const nextCounter = String(maxCounter + 1).padStart(3, '0');
    return `${trimmedPrefix}-${nextCounter}`;
  };

  useEffect(() => {
    if (!isCreatingLocation) return;
    const normalizedType = getStandardLocationType(locationForm?.lineDescription);
    if (!normalizedType) return;
    const prefix = getLocationPrefix(normalizedType);
    if (!prefix) return;
    const nextId = buildNextLocationId(prefix, masterLocations);
    if (!nextId) return;
    setLocationForm((prev) => (prev.id === nextId ? prev : { ...prev, id: nextId }));
  }, [isCreatingLocation, locationForm?.lineDescription, masterLocations, masterConfig, setLocationForm]);

  const normalizeVendorScheduleRows = (input) => {
    let rows = input;
    if (typeof rows === 'string') {
      try {
        rows = JSON.parse(rows);
      } catch (error) {
        return [];
      }
    }
    if (typeof rows === 'string') {
      try {
        rows = JSON.parse(rows);
      } catch (error) {
        return [];
      }
    }
    if (!Array.isArray(rows)) return [];
    return rows
      .map((row) => {
        const ritRaw = row?.rit ?? row?.RIT ?? row?.rit_no ?? row?.ritNo ?? '';
        const ritValue = ritRaw !== null && ritRaw !== undefined ? String(ritRaw).trim() : '';
        const timeValue = String(row?.time ?? row?.delivery_time ?? row?.deliveryTime ?? '').trim();
        const cycleValue = String(row?.cycle ?? '').trim();
        return {
          rit: ritValue,
          time: timeValue,
          cycle: cycleValue,
        };
      })
      .filter((row) => row.rit || row.time || row.cycle);
  };

  const buildVendorScheduleRows = (vendor) => {
    if (!vendor) return [];
    const schedule = normalizeVendorScheduleRows(vendor.delivery_schedule || vendor.deliverySchedule);
    if (schedule.length > 0) return schedule;
    const legacy = {
      rit: String(vendor.rit ?? '').trim(),
      time: String(vendor.delivery_time ?? vendor.deliveryTime ?? '').trim(),
      cycle: String(vendor.cycle ?? '').trim(),
    };
    return normalizeVendorScheduleRows([legacy]);
  };

  const vendorScheduleRows = vendorForm?.deliverySchedule || [];

  const addVendorScheduleRow = () => {
    setVendorForm((prev) => ({
      ...prev,
      deliverySchedule: [...(prev.deliverySchedule || []), { rit: '', time: '', cycle: '' }],
    }));
  };

  const updateVendorScheduleRow = (index, patch) => {
    setVendorForm((prev) => {
      const rows = [...(prev.deliverySchedule || [])];
      rows[index] = { ...rows[index], ...patch };
      return { ...prev, deliverySchedule: rows };
    });
  };

  const removeVendorScheduleRow = (index) => {
    setVendorForm((prev) => {
      const rows = [...(prev.deliverySchedule || [])];
      rows.splice(index, 1);
      return { ...prev, deliverySchedule: rows };
    });
  };
  const allowItemEdit = !!canManageItems;
  const normalizeDuplicateKey = (value) => String(value ?? '').trim().toLowerCase();
  const getMasterActionTitle = (allowed, label) => (allowed ? label : `${label} - tidak tersedia untuk role ini`);
  const getMasterActionClassName = (baseClassName, disabled) => `${baseClassName}${disabled ? ' opacity-50 cursor-not-allowed' : ''}`;

  return (
    <>
            {mainTab === 'masterref' && !canViewMaster && (
            <div className="bg-white rounded-xl border p-6 text-sm text-slate-500">
              Anda tidak memiliki akses untuk melihat Master Referensi.
            </div>
            )}
            {mainTab === 'masterref' && canViewMaster && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200/70 bg-white/80 backdrop-blur p-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold text-slate-900">Master Referensi</div>
                    <div className="mt-1 text-xs text-slate-500">Data master terintegrasi untuk alur Kanban-DN-RN-FIFO.</div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-2 text-xs">
                  {[
                    { key: 'org', label: 'Org' },
                    { key: 'vendor', label: 'Vendor' },
                    { key: 'customer', label: 'Customer' },
                    { key: 'item', label: 'Item' },
                    { key: 'bom', label: 'BOM' },
                    { key: 'model', label: 'Model' },
                    { key: 'process', label: 'Process' },
                    { key: 'category', label: 'Category' },
                    { key: 'packing', label: 'Packing' },
                    { key: 'config', label: 'Config' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      onClick={() => setMasterRefTab(tab.key)}
                      className={`px-3 py-1.5 rounded-full border transition-all ${
                        masterRefTab === tab.key
                          ? 'bg-gradient-to-r from-indigo-500 to-cyan-500 text-white border-transparent shadow-sm'
                          : 'bg-white/80 text-slate-600 border-slate-200 hover:border-indigo-200 hover:text-indigo-700 hover:bg-indigo-50/60'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {masterError && (
                <div className="bg-red-50 text-red-600 text-xs p-3 rounded-lg flex items-center gap-2">
                  <AlertTriangle size={14} /> {masterError}
                </div>
              )}

              {masterLoading && (
                <div className="text-xs text-slate-500">Memuat master referensi...</div>
              )}

              {masterRefTab === 'org' && (
              <div className="space-y-4">
                <div className="bg-white/90 rounded-xl border px-4">
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    {[
                      { key: 'warehouse', label: 'Master Warehouse' },
                      { key: 'area', label: 'Master Area' },
                      { key: 'location', label: 'Master Location' },
                      { key: 'delivery', label: 'Delivery Address' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setOrgSubTab(tab.key)}
                        className={`relative py-3 text-sm transition ${
                          orgSubTab === tab.key
                            ? 'text-slate-900 font-semibold'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                        {orgSubTab === tab.key && (
                          <span className="absolute left-0 -bottom-[1px] h-[2px] w-full rounded-full bg-slate-900" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
                {orgSubTab === 'warehouse' && (
                <div className="bg-white rounded-xl border p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-semibold">Warehouse</div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <input
                        className="w-56 rounded border px-3 py-1.5 text-xs"
                        placeholder="Cari warehouse..."
                        value={orgSearch}
                        onChange={(e) => setOrgSearch(e.target.value)}
                      />
                      <div className="text-[11px] text-slate-500">
                        {filteredWarehouses.length} / {masterWarehouses.length} warehouse
                      </div>
                      <button
                        type="button"
                        disabled={!allowMasterEdit}
                        title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                        onClick={() => {
                          if (!allowMasterEdit) return;
                          setWarehouseForm({ id: '', name: '', site: '', type: 'MAIN' });
                          setEditingWarehouseId(null);
                          setMasterFormVisible((prev) => ({ ...prev, warehouse: true }));
                        }}
                        className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                      >
                        <Plus size={14} />
                        <span>Tambah Baru</span>
                      </button>
                    </div>
                  </div>
                  {masterFormVisible.warehouse && allowMasterEdit && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                        <input className="border rounded px-3 py-2" placeholder="Warehouse ID" value={warehouseForm.id} onChange={(e) => setWarehouseForm({ ...warehouseForm, id: e.target.value })} />
                        <input className="border rounded px-3 py-2" placeholder="Name" value={warehouseForm.name} onChange={(e) => setWarehouseForm({ ...warehouseForm, name: e.target.value })} />
                        <input className="border rounded px-3 py-2" placeholder="Site" value={warehouseForm.site} onChange={(e) => setWarehouseForm({ ...warehouseForm, site: e.target.value })} />
                        <select
                          className="border rounded px-3 py-2"
                          value={warehouseForm.type}
                          onChange={(e) => setWarehouseForm({ ...warehouseForm, type: e.target.value })}
                        >
                          {warehouseTypeOptions.map((type) => (
                            <option key={type} value={type}>{type}</option>
                          ))}
                        </select>
                      </div>
                      <div className="mb-3 text-[11px] text-slate-500 leading-relaxed">
                        {masterFormHelperText.warehouse}
                      </div>
                      <div className="flex gap-2 mb-4 text-xs">
                        <button onClick={handleSaveWarehouse} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                          <Save size={14} />
                          <span>Simpan</span>
                        </button>
                        <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, warehouse: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                          <XIcon size={14} />
                          <span>Batal</span>
                        </button>
                      </div>
                    </>
                  )}
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left p-2">Warehouse ID</th>
                        <th className="text-left p-2">Name</th>
                        <th className="text-left p-2">Site</th>
                        <th className="text-left p-2">Type</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {warehousePage.rows.map((wh) => (
                        <tr key={wh.id} className="border-t">
                          <td className="p-2">{wh.id}</td>
                          <td className="p-2">{wh.name}</td>
                          <td className="p-2">{wh.site}</td>
                          <td className="p-2">{wh.type}</td>
                          <td className="p-2">
                          {allowMasterEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setWarehouseForm({ id: wh.id, name: wh.name, site: wh.site, type: wh.type || 'MAIN' }); setEditingWarehouseId(wh.id); setMasterFormVisible((prev) => ({ ...prev, warehouse: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/warehouses/${wh.id}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {renderLocalPagination(warehousePage)}
                </div>
              )}
            {orgSubTab === 'area' && (
              <div className="bg-white rounded-xl border p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-semibold">Area</div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <input
                        className="w-56 rounded border px-3 py-1.5 text-xs"
                        placeholder="Cari area..."
                        value={orgSearch}
                        onChange={(e) => setOrgSearch(e.target.value)}
                      />
                      <div className="text-[11px] text-slate-500">
                        {filteredAreas.length} / {masterAreas.length} area
                      </div>
                      <button
                        type="button"
                        disabled={!allowMasterEdit}
                        title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                        onClick={() => {
                          if (!allowMasterEdit) return;
                          setAreaForm({ id: '', name: '', warehouseId: '' });
                          setEditingAreaId(null);
                          setMasterFormVisible((prev) => ({ ...prev, area: true }));
                        }}
                        className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                      >
                        <Plus size={14} />
                        <span>Tambah Baru</span>
                      </button>
                    </div>
                  </div>
                  {masterFormVisible.area && allowMasterEdit && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                        <input className="border rounded px-3 py-2" placeholder="Area ID" value={areaForm.id} onChange={(e) => setAreaForm({ ...areaForm, id: e.target.value })} />
                        <input className="border rounded px-3 py-2" placeholder="Name" value={areaForm.name} onChange={(e) => setAreaForm({ ...areaForm, name: e.target.value })} />
                        <select className="border rounded px-3 py-2" value={areaForm.warehouseId} onChange={(e) => setAreaForm({ ...areaForm, warehouseId: e.target.value })}>
                          <option value="">Pilih Warehouse</option>
                          {masterWarehouses.map((wh) => (
                            <option key={wh.id} value={wh.id}>{wh.id} - {wh.name}</option>
                          ))}
                        </select>
                      </div>
                      <div className="mb-3 text-[11px] text-slate-500 leading-relaxed">
                        {masterFormHelperText.area}
                      </div>
                      <div className="flex gap-2 mb-4 text-xs">
                        <button onClick={handleSaveArea} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                          <Save size={14} />
                          <span>Simpan</span>
                        </button>
                        <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, area: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                          <XIcon size={14} />
                          <span>Batal</span>
                        </button>
                      </div>
                    </>
                  )}
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left p-2">ID</th>
                        <th className="text-left p-2">Name</th>
                        <th className="text-left p-2">Warehouse</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {areaPage.rows.map((area) => (
                        <tr key={area.id} className="border-t">
                          <td className="p-2">{area.id}</td>
                          <td className="p-2">{area.name}</td>
                          <td className="p-2">{getWarehouseLabel(getAreaWarehouseId(area))}</td>
                          <td className="p-2">
                          {allowMasterEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setAreaForm({ id: area.id, name: area.name, warehouseId: getAreaWarehouseId(area) }); setEditingAreaId(area.id); setMasterFormVisible((prev) => ({ ...prev, area: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/areas/${area.id}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {renderLocalPagination(areaPage)}
                </div>
              )}
            {orgSubTab === 'location' && (
              <div className="bg-white rounded-xl border p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-semibold">Location</div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <select aria-label="Filter tipe lokasi" className="rounded border bg-white px-3 py-1.5 text-xs" value={locationTypeFilter} onChange={(event) => setLocationTypeFilter(event.target.value)}>
                        <option value="">Semua tipe lokasi</option>
                        {locationTypeOptions.map((type) => <option key={type} value={type}>{type}</option>)}
                      </select>
                      <input
                        className="w-56 rounded border px-3 py-1.5 text-xs"
                        placeholder="Cari location..."
                        value={orgSearch}
                        onChange={(e) => setOrgSearch(e.target.value)}
                      />
                      <div className="text-[11px] text-slate-500">
                        {filteredLocations.length} / {standardLocations.length} lokasi
                      </div>
                      <button
                        type="button"
                        disabled={!allowMasterEdit}
                        title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                        onClick={() => {
                          if (!allowMasterEdit) return;
                          setLocationForm({ id: '', lineDescription: '', areaId: '', warehouseId: '', category: 'Raw Material', fifoLane: '', machineNote: '' });
                          setEditingLocationId(null);
                          setMasterFormVisible((prev) => ({ ...prev, location: true }));
                        }}
                        className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                      >
                        <Plus size={14} />
                        <span>Tambah Baru</span>
                      </button>
                    </div>
                  </div>
                  {masterFormVisible.location && allowMasterEdit && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                        <input
                          className="border rounded px-3 py-2 bg-slate-50 text-slate-600"
                          placeholder="Kode Lokasi"
                          value={locationForm.id}
                          onChange={(e) => setLocationForm({ ...locationForm, id: e.target.value })}
                          required
                          readOnly
                        />
                        <select
                          className="border rounded px-3 py-2"
                          value={locationForm.lineDescription}
                          onChange={(e) => {
                            const nextType = e.target.value;
                            const shouldEnableProcess = isProcessLocationType(nextType);
                            const defaultProcess = bomProcessOptions[0] || '';
                            const normalizedType = getStandardLocationType(nextType);
                            const prefix = normalizedType ? getLocationPrefix(normalizedType) : '';
                            const generatedId = isCreatingLocation && normalizedType
                              ? buildNextLocationId(prefix, masterLocations)
                              : '';
                            setLocationForm((prev) => ({
                              ...prev,
                              lineDescription: nextType,
                              fifoLane: shouldEnableProcess
                                ? (prev.fifoLane || defaultProcess)
                                : '',
                              machineNote: shouldEnableProcess ? prev.machineNote : '',
                              id: generatedId || prev.id,
                            }));
                          }}
                          required
                          >
                            <option value="">Pilih Tipe Lokasi</option>
                            {locationTypeOptions.map((type) => (
                              <option key={type} value={type}>{type}</option>
                            ))}
                          </select>
                      </div>
                      <div className="mb-3 text-[11px] text-slate-500 leading-relaxed">
                        {locationForm.lineDescription === 'Production Line'
                          ? masterFormHelperText.productionLine
                          : locationForm.lineDescription === 'Work Center'
                            ? masterFormHelperText.workCenter
                            : masterFormHelperText.location}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                        <select
                          className="border rounded px-3 py-2"
                          value={locationForm.areaId}
                          onChange={(e) => {
                            const nextAreaId = e.target.value;
                            const area = areaById.get(nextAreaId);
                            const areaWarehouseId = getAreaWarehouseId(area);
                            setLocationForm({ ...locationForm, areaId: nextAreaId, warehouseId: areaWarehouseId });
                          }}
                          required
                        >
                          <option value="">Pilih Area</option>
                          {masterAreas.map((area) => (
                            <option key={area.id} value={area.id}>{area.id} - {area.name}</option>
                          ))}
                        </select>
                        <input
                          className={`border rounded px-3 py-2 ${isLocationProcessEnabled ? '' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}`}
                          placeholder={isLocationProcessEnabled ? 'Process Name' : 'Process Name (Production Line / Work Center)'}
                          list={isLocationProcessEnabled ? 'bom-process-options' : undefined}
                          value={locationForm.fifoLane}
                          onChange={(e) => setLocationForm({ ...locationForm, fifoLane: e.target.value })}
                          disabled={!isLocationProcessEnabled}
                          required={isLocationProcessEnabled}
                        />
                      </div>
                      {isLocationProcessEnabled && (
                        <div className="grid grid-cols-1 gap-2 text-xs mb-3 items-stretch">
                          <input
                            className="border rounded px-3 py-2"
                            placeholder="Note / Deskripsi Mesin"
                            value={locationForm.machineNote}
                            onChange={(e) => setLocationForm({ ...locationForm, machineNote: e.target.value })}
                          />
                        </div>
                      )}
                      <div className="flex gap-2 mb-4 text-xs">
                        <button onClick={handleSaveLocation} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                          <Save size={14} />
                          <span>Simpan</span>
                        </button>
                        <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, location: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                          <XIcon size={14} />
                          <span>Batal</span>
                        </button>
                      </div>
                    </>
                  )}
                  <datalist id="bom-process-options">
                    {bomProcessOptions.map((proc, idx) => (
                      <option key={`proc-${idx}`} value={proc} />
                    ))}
                  </datalist>
                  <datalist id="master-process-type-options">
                    {processTypeOptions.map((type) => (
                      <option key={type} value={type} />
                    ))}
                  </datalist>
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left p-2">Kode Lokasi</th>
                        <th className="text-left p-2">Tipe Lokasi</th>
                        <th className="text-left p-2">Area</th>
                        <th className="text-left p-2">Warehouse</th>
                        <th className="text-left p-2">Proses</th>
                        <th className="text-left p-2">Catatan</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {locationPage.rows.map((loc) => {
                        const resolvedAreaId = loc.area_id
                          || loc.areaId
                          || '';
                        return (
                          <tr key={loc.id} className="border-t">
                            <td className="p-2">
                              <button
                                type="button"
                                onClick={() => openLocationIdentificationLabel(loc)}
                                className="font-semibold text-indigo-700 underline decoration-dotted underline-offset-2 hover:text-indigo-900"
                                title={`Buka label lokasi ${loc.id}`}
                              >
                                {loc.id}
                              </button>
                            </td>
                            <td className="p-2">{getStandardLocationType(loc.line_description || loc.lineDescription) || '-'}</td>
                            <td className="p-2">{getAreaLabel(resolvedAreaId)}</td>
                            <td className="p-2">{getWarehouseLabel(loc.warehouse_id)}</td>
                            <td className="p-2">{loc.fifo_lane || '-'}</td>
                            <td className="p-2">{loc.machine_note || loc.machineNote || '-'}</td>
                            <td className="p-2">
                              {allowMasterEdit ? (
                                <div className="flex gap-2">
                                  <button onClick={() => {
                                    const rawLineDescription = loc.line_description || loc.lineDescription || '';
                                    const lineDescription = getStandardLocationType(rawLineDescription);
                                    const isProcessEnabled = isProcessLocationType(lineDescription);
                                    const defaultProcess = bomProcessOptions[0] || '';
                                    setLocationForm({
                                      id: loc.id,
                                      lineDescription,
                                      areaId: resolvedAreaId,
                                      warehouseId: loc.warehouse_id,
                                      category: loc.category,
                                      fifoLane: loc.fifo_lane || (isProcessEnabled ? defaultProcess : ''),
                                      machineNote: loc.machine_note || loc.machineNote || '',
                                    });
                                    setEditingLocationId(loc.id);
                                    setMasterFormVisible((prev) => ({ ...prev, location: true }));
                                  }} className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700" title="Edit" aria-label="Edit">
                                    <Edit size={14} />
                                    <span>Edit</span>
                                  </button>
                                  <button onClick={() => handleDeleteMaster(`/api/master/locations/${loc.id}`)} className="inline-flex items-center gap-1 text-red-600 hover:text-red-700" title="Hapus" aria-label="Hapus">
                                    <Trash2 size={14} />
                                    <span>Hapus</span>
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-slate-400">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {renderLocalPagination(locationPage)}
                </div>
              )}
            {orgSubTab === 'delivery' && (
            <div className="bg-white rounded-xl border p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-semibold">Delivery Address</div>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <input
                        className="w-56 rounded border px-3 py-1.5 text-xs"
                        placeholder="Cari delivery..."
                        value={orgSearch}
                        onChange={(e) => setOrgSearch(e.target.value)}
                      />
                      <div className="text-[11px] text-slate-500">
                        {filteredDeliveries.length} / {masterDeliveries.length} delivery
                      </div>
                      <button
                        type="button"
                        disabled={!allowMasterEdit}
                        title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                        onClick={() => {
                          if (!allowMasterEdit) return;
                          setDeliveryForm({ id: '', areaId: '', address: '' });
                          setEditingDeliveryId(null);
                          setMasterFormVisible((prev) => ({ ...prev, delivery: true }));
                        }}
                        className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                      >
                        <Plus size={14} />
                        <span>Tambah Baru</span>
                      </button>
                    </div>
                  </div>
                  {masterFormVisible.delivery && allowMasterEdit && (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                        <input className="border rounded px-3 py-2" placeholder="Delivery ID" value={deliveryForm.id} onChange={(e) => setDeliveryForm({ ...deliveryForm, id: e.target.value })} />
                        <select className="border rounded px-3 py-2" value={deliveryForm.areaId} onChange={(e) => setDeliveryForm({ ...deliveryForm, areaId: e.target.value })}>
                          <option value="">Pilih Area</option>
                          {masterAreas.map((area) => (
                            <option key={area.id} value={area.id}>{area.id} - {area.name}</option>
                          ))}
                        </select>
                        <input className="border rounded px-3 py-2" placeholder="Address" value={deliveryForm.address} onChange={(e) => setDeliveryForm({ ...deliveryForm, address: e.target.value })} />
                      </div>
                      <div className="flex gap-2 mb-4 text-xs">
                        <button onClick={handleSaveDelivery} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                          <Save size={14} />
                          <span>Simpan</span>
                        </button>
                        <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, delivery: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                          <XIcon size={14} />
                          <span>Batal</span>
                        </button>
                      </div>
                    </>
                  )}
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left p-2">ID</th>
                        <th className="text-left p-2">Area</th>
                        <th className="text-left p-2">Address</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {deliveryPage.rows.map((delivery) => (
                        <tr key={delivery.id} className="border-t">
                          <td className="p-2">{delivery.id}</td>
                          <td className="p-2">{delivery.area_id}</td>
                          <td className="p-2">{delivery.address}</td>
                          <td className="p-2">
                          {allowMasterEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setDeliveryForm({ id: delivery.id, areaId: delivery.area_id, address: delivery.address }); setEditingDeliveryId(delivery.id); setMasterFormVisible((prev) => ({ ...prev, delivery: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/deliveries/${delivery.id}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {renderLocalPagination(deliveryPage)}
                </div>
              )}

              </div>
              )}

              {masterRefTab === 'vendor' && (
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Vendor</div>
                  <div className="flex items-center gap-2">
                    <input
                      className="border rounded px-3 py-1.5 text-xs"
                      placeholder="Cari vendor..."
                      value={vendorSearch}
                      onChange={(e) => {
                        const next = e.target.value;
                        setVendorSearch(next);
                        if (typeof setMasterVendorSearch === 'function') setMasterVendorSearch(next);
                      }}
                    />
                    <button
                      type="button"
                      disabled={!allowVendorEdit}
                      title={getMasterActionTitle(allowVendorEdit, 'Tambah Baru')}
                      onClick={() => {
                        if (!allowVendorEdit) return;
                        setVendorForm({
                          id: '',
                          name: '',
                          type: 'Supplier',
                          supplyCategory: '',
                          sspCustomerId: '',
                          role: 'Delivery Note',
                          email: '',
                          leadTimeDays: '',
                          dailyCapacityQty: '',
                          deliverySchedule: [],
                        });
                        setEditingVendorId(null);
                        setMasterFormVisible((prev) => ({ ...prev, vendor: true }));
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowVendorEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Baru</span>
                    </button>
                  </div>
                </div>
                {masterFormVisible.vendor && allowVendorEdit && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                      <input className="border rounded px-3 py-2" placeholder="Vendor ID" value={vendorForm.id} onChange={(e) => setVendorForm({ ...vendorForm, id: e.target.value })} />
                      <input className="border rounded px-3 py-2" placeholder="Vendor Name" value={vendorForm.name} onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })} />
                      <select className="border rounded px-3 py-2" value={vendorForm.type} onChange={(e) => setVendorForm({ ...vendorForm, type: e.target.value })}>
                        {vendorTypeOptions.map((type) => (
                          <option key={type} value={type}>{type}</option>
                        ))}
                      </select>
                      <select className="border rounded px-3 py-2" value={vendorForm.role} onChange={(e) => setVendorForm({ ...vendorForm, role: e.target.value })}>
                        <option value="Delivery Note">Delivery Note</option>
                        <option value="Schedule">Schedule</option>
                      </select>
                      <label className="grid gap-1 font-medium text-slate-700">
                        Kategori
                        <select
                          className="rounded border px-3 py-2"
                          value={vendorForm.supplyCategory || ''}
                          onChange={(event) => setVendorForm({ ...vendorForm, supplyCategory: event.target.value, sspCustomerId: '' })}
                        >
                          <option value="">Reguler</option>
                          <option value="SSP">SSP</option>
                        </select>
                      </label>
                      {vendorForm.supplyCategory === 'SSP' && (
                        <label className="grid gap-1 font-medium text-slate-700">
                          Customer SSP <span className="sr-only">(wajib)</span>
                          <select
                            className="rounded border px-3 py-2"
                            value={vendorForm.sspCustomerId || ''}
                            onChange={(event) => setVendorForm({ ...vendorForm, sspCustomerId: event.target.value })}
                            required
                          >
                            <option value="">Pilih customer</option>
                            {(masterCustomers || []).map((customer) => (
                              <option key={customer.id} value={customer.id}>{customer.id} - {customer.name}</option>
                            ))}
                          </select>
                        </label>
                      )}
                      <div className="md:col-span-2">
                        <textarea
                          className="min-h-[70px] w-full resize-y rounded border px-3 py-2"
                          placeholder="Email DN/Schedule: supplier1@email.com, supplier2@email.com"
                          value={vendorForm.email}
                          onChange={(e) => setVendorForm({ ...vendorForm, email: e.target.value })}
                        />
                        <div className="mt-1 text-[11px] text-slate-500">Bisa lebih dari 1 email. Pisahkan dengan koma, titik koma, atau baris baru.</div>
                      </div>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="border rounded px-3 py-2"
                        placeholder="Lead Time (days)"
                        value={vendorForm.leadTimeDays}
                        onChange={(e) => setVendorForm({ ...vendorForm, leadTimeDays: e.target.value })}
                      />
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="border rounded px-3 py-2"
                        placeholder="Kapasitas Harian (Qty/day)"
                        value={vendorForm.dailyCapacityQty}
                        onChange={(e) => setVendorForm({ ...vendorForm, dailyCapacityQty: e.target.value })}
                      />
                      <div className="md:col-span-2 border rounded px-3 py-2">
                          <div className="flex items-center justify-between mb-2">
                            <div className="text-[11px] font-semibold text-slate-600">Delivery Schedule</div>
                            <button type="button" onClick={addVendorScheduleRow} className="px-2 py-1 text-[10px] border rounded inline-flex items-center gap-1">
                              <Plus size={12} />
                              <span>Tambah Rit</span>
                            </button>
                          </div>
                        {vendorScheduleRows.length === 0 && (
                          <div className="text-[10px] text-slate-400">Belum ada jadwal pengiriman.</div>
                        )}
                        {vendorScheduleRows.map((row, idx) => (
                          <div key={`schedule-${idx}`} className="grid grid-cols-[60px_90px_1fr_auto] gap-2 mb-2">
                            <input
                              type="number"
                              min="1"
                              className="border rounded px-2 py-1"
                              placeholder="Rit"
                              value={row.rit}
                              onChange={(e) => updateVendorScheduleRow(idx, { rit: e.target.value })}
                            />
                            <input
                              type="time"
                              className="border rounded px-2 py-1"
                              value={row.time}
                              onChange={(e) => updateVendorScheduleRow(idx, { time: e.target.value })}
                            />
                            <input
                              className="border rounded px-2 py-1"
                              placeholder="Cycle (e.g. 1-8-8)"
                              value={row.cycle}
                              onChange={(e) => updateVendorScheduleRow(idx, { cycle: e.target.value })}
                            />
                            <button
                              type="button"
                              onClick={() => removeVendorScheduleRow(idx)}
                              className="px-2 py-1 text-[10px] border rounded text-rose-600 inline-flex items-center gap-1"
                              title="Hapus"
                            >
                              <Trash2 size={12} />
                              <span>Hapus</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex gap-2 mb-4 text-xs">
                      <button onClick={handleSaveVendor} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                      <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, vendor: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                    </div>
                  </>
                )}
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="text-left p-2">Vendor ID</th>
                      <th className="text-left p-2">Vendor Name</th>
                      <th className="text-left p-2">Type</th>
                      <th className="text-left p-2">Role</th>
                      <th className="text-left p-2">Email Dokumen</th>
                      <th className="text-left p-2">Lead Time</th>
                      <th className="text-left p-2">Qty/Day</th>
                      <th className="text-left p-2">Schedule</th>
                      <th className="text-left p-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendorPage.rows.map((vendor) => (
                      <tr key={vendor.id} className="border-t">
                        <td className="p-2">{vendor.id}</td>
                        <td className="p-2">{vendor.name}</td>
                        <td className="p-2">
                          {vendor.type}
                          {vendor.supply_category === 'SSP' && (
                            <div className="text-xs font-medium text-slate-600">
                              SSP · {(masterCustomers || []).find((customer) => customer.id === vendor.ssp_customer_id)?.name || vendor.ssp_customer_id}
                            </div>
                          )}
                        </td>
                        <td className="p-2">{vendor.role || 'Delivery Note'}</td>
                        <td className="p-2">{vendor.email}</td>
                        <td className="p-2">{vendor.lead_time_days}</td>
                        <td className="p-2">{vendor.daily_capacity_qty ?? '-'}</td>
                        <td className="p-2">
                          {(() => {
                            const rows = buildVendorScheduleRows(vendor);
                            if (rows.length === 0) return '-';
                            return (
                              <div className="space-y-1">
                                {rows.map((row, idx) => (
                                  <div key={`${vendor.id}-sch-${idx}`}>
                                    Rit {row.rit || '-'} {row.time ? `(${row.time})` : ''}{row.cycle ? ` • ${row.cycle}` : ''}
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </td>
                        <td className="p-2">
                          {allowVendorEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setVendorForm({ id: vendor.id, name: vendor.name, type: vendor.type, supplyCategory: vendor.supply_category || '', sspCustomerId: vendor.ssp_customer_id || '', role: vendor.role || 'Delivery Note', email: vendor.email || '', leadTimeDays: String(vendor.lead_time_days ?? ''), dailyCapacityQty: String(vendor.daily_capacity_qty ?? ''), deliverySchedule: buildVendorScheduleRows(vendor) }); setEditingVendorId(vendor.id); setMasterFormVisible((prev) => ({ ...prev, vendor: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/vendors/${encodeURIComponent(vendor.id)}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderLocalPagination(vendorPage)}
              </div>
              )}

              {masterRefTab === 'customer' && (
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Customer</div>
                  <div className="flex items-center gap-2">
                    <input
                      className="border rounded px-3 py-1.5 text-xs"
                      placeholder="Cari customer..."
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={!allowMasterEdit}
                      title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                      onClick={() => {
                        if (!allowMasterEdit) return;
                        setCustomerForm({ id: '', name: '', email: '', leadTimeDays: '' });
                        setEditingCustomerId(null);
                        setMasterFormVisible((prev) => ({ ...prev, customer: true }));
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Baru</span>
                    </button>
                  </div>
                </div>
                {masterFormVisible.customer && allowMasterEdit && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                      <input className="border rounded px-3 py-2" placeholder="Customer ID" value={customerForm.id} onChange={(e) => setCustomerForm({ ...customerForm, id: e.target.value })} />
                      <input className="border rounded px-3 py-2" placeholder="Customer Name" value={customerForm.name} onChange={(e) => setCustomerForm({ ...customerForm, name: e.target.value })} />
                      <input className="border rounded px-3 py-2" placeholder="Email" value={customerForm.email} onChange={(e) => setCustomerForm({ ...customerForm, email: e.target.value })} />
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className="border rounded px-3 py-2"
                        placeholder="Lead Time (days)"
                        value={customerForm.leadTimeDays}
                        onChange={(e) => setCustomerForm({ ...customerForm, leadTimeDays: e.target.value })}
                      />
                    </div>
                    <div className="flex gap-2 mb-4 text-xs">
                      <button onClick={handleSaveCustomer} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                      <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, customer: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                    </div>
                  </>
                )}
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="text-left p-2">Customer ID</th>
                      <th className="text-left p-2">Customer Name</th>
                      <th className="text-left p-2">Email</th>
                      <th className="text-left p-2">Lead Time</th>
                      <th className="text-left p-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customerPage.rows.map((customer) => (
                      <tr key={customer.id} className="border-t">
                        <td className="p-2">{customer.id}</td>
                        <td className="p-2">{customer.name}</td>
                        <td className="p-2">{customer.email || '-'}</td>
                        <td className="p-2">{customer.lead_time_days}</td>
                        <td className="p-2">
                          {allowMasterEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setCustomerForm({ id: customer.id, name: customer.name, email: customer.email || '', leadTimeDays: String(customer.lead_time_days ?? '') }); setEditingCustomerId(customer.id); setMasterFormVisible((prev) => ({ ...prev, customer: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/customers/${customer.id}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderLocalPagination(customerPage)}
              </div>
              )}

              {masterRefTab === 'bom' && (
              <div className="bg-white rounded-xl border p-4">
                <BomManager
                  apiFetch={apiFetch}
                  allowEdit={allowMasterEdit}
                  refreshMasterData={fetchMasterReferences}
                  masterPlants={masterPlants}
                  masterAreas={masterAreas}
                  masterDeliveries={masterDeliveries}
                  masterWarehouses={masterWarehouses}
                  masterVendors={masterVendors}
                  masterCustomers={masterCustomers}
                  itemSupplierMap={itemSupplierMap}
                  itemCustomerMap={itemCustomerMap}
                  masterItems={masterItems}
                  masterCategories={masterCategories}
                  masterLocations={masterLocations}
                  masterPackings={masterPackings}
                  masterConfig={masterConfig}
                  masterModels={masterModels}
                  masterProcesses={masterProcesses}
                />
              </div>
              )}

              {masterRefTab === 'model' && (
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Model Catalog</div>
                  <div className="flex items-center gap-2">
                    <input
                      className="border rounded px-3 py-1.5 text-xs"
                      placeholder="Cari model..."
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={!allowMasterEdit}
                      title={getMasterActionTitle(allowMasterEdit, 'Tambah Model Baru')}
                      onClick={() => {
                        if (!allowMasterEdit) return;
                        setModelCatalogForm({ code: '', name: '' });
                        setEditingModelCode(null);
                        setModelFormVisible(true);
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Model Baru</span>
                    </button>
                  </div>
                </div>
                {modelFormVisible && allowMasterEdit && (
                  <div className="space-y-3 border-b pb-3 mb-4">
                    <div className="grid gap-2 text-xs">
                      <input
                        className="border rounded px-3 py-2"
                        placeholder="Kode Model"
                        value={modelCatalogForm.code}
                        onChange={(e) => setModelCatalogForm({ ...modelCatalogForm, code: e.target.value })}
                      />
                      <input
                        className="border rounded px-3 py-2"
                        placeholder="Nama Model"
                        value={modelCatalogForm.name}
                        onChange={(e) => setModelCatalogForm({ ...modelCatalogForm, name: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={handleSaveModel} className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs inline-flex items-center gap-1">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                      <button type="button" onClick={() => { resetMasterForms(); setModelFormVisible(false); }} className="px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                    </div>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left p-2">Kode Model</th>
                        <th className="text-left p-2">Nama Model</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modelPage.rows.map((model) => (
                        <tr key={model.code} className="border-t">
                          <td className="p-2">{model.code}</td>
                          <td className="p-2">{model.name}</td>
                          <td className="p-2 flex gap-2 text-xs">
                            {allowMasterEdit ? (
                              <>
                                <button
                                  onClick={() => handleEditModel(model)}
                                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                  title="Edit"
                                  aria-label="Edit"
                                >
                                  <Edit size={14} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  onClick={() => handleDeleteModel(model.code)}
                                  className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                  title="Hapus"
                                  aria-label="Hapus"
                                >
                                  <Trash2 size={14} />
                                  <span>Hapus</span>
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredModels.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-4 text-center text-gray-500">Belum ada model.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {renderLocalPagination(modelPage)}
              </div>
              )}

              {masterRefTab === 'process' && (
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Process Catalog</div>
                  <div className="flex items-center gap-2">
                    <input
                      className="border rounded px-3 py-1.5 text-xs"
                      placeholder="Cari process..."
                      value={processSearch}
                      onChange={(e) => setProcessSearch(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={!allowMasterEdit}
                      title={getMasterActionTitle(allowMasterEdit, 'Tambah Process Baru')}
                      onClick={() => {
                        if (!allowMasterEdit) return;
                        setProcessCatalogForm({
                          code: '',
                          name: '',
                          processType: '',
                          appliesToLevel: 'All',
                          workCenter: '',
                          sequence: '',
                          standardTime: '',
                        });
                        setEditingProcessCode(null);
                        setProcessFormVisible(true);
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Process Baru</span>
                    </button>
                  </div>
                </div>
                {processFormVisible && allowMasterEdit && (
                  <div className="space-y-3 border-b pb-3 mb-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                      <input
                        className="border rounded px-3 py-2"
                        placeholder="Kode Process"
                        value={processCatalogForm.code}
                        onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, code: e.target.value })}
                      />
                      <input
                        className="border rounded px-3 py-2"
                        placeholder="Nama Process"
                        value={processCatalogForm.name}
                        onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, name: e.target.value })}
                      />
                      <input
                        className="border rounded px-3 py-2"
                        list="master-process-type-options"
                        placeholder="Process Type (contoh: Subcon)"
                        value={processCatalogForm.processType}
                        onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, processType: e.target.value })}
                      />
                      <select
                        className="border rounded px-3 py-2 bg-white"
                        value={processCatalogForm.appliesToLevel}
                        onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, appliesToLevel: e.target.value })}
                      >
                        <option value="All">All</option>
                        <option value="Single">Single-Level</option>
                        <option value="Multi">Multi-Level</option>
                      </select>
                        <select
                          className="border rounded px-3 py-2 bg-white"
                          value={processCatalogForm.workCenter}
                          onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, workCenter: e.target.value })}
                          required
                        >
                          <option value="">- Pilih Work Center / Production Line -</option>
                          {processWorkCenterOptions.filter((option) => option.isProcessType || option.value === processCatalogForm.workCenter).map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      <input
                        type="number"
                        className="border rounded px-3 py-2"
                        placeholder="Sequence"
                        value={processCatalogForm.sequence}
                        onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, sequence: e.target.value })}
                      />
                      <input
                        type="number"
                        step="0.01"
                        className="border rounded px-3 py-2"
                        placeholder="Standard Time (detik)"
                        value={processCatalogForm.standardTime}
                        onChange={(e) => setProcessCatalogForm({ ...processCatalogForm, standardTime: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" onClick={handleSaveProcess} className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs inline-flex items-center gap-1">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                      <button type="button" onClick={() => { resetMasterForms(); setProcessFormVisible(false); }} className="px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                    </div>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-100 text-slate-600">
                      <tr>
                        <th className="text-left p-2">Kode Process</th>
                        <th className="text-left p-2">Nama Process</th>
                        <th className="text-left p-2">Tipe</th>
                        <th className="text-left p-2">Scope</th>
                        <th className="text-left p-2">Work Center</th>
                        <th className="text-right p-2">Seq</th>
                        <th className="text-right p-2">Std Time</th>
                        <th className="text-left p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {processPage.rows.map((process) => (
                        <tr key={process.code} className="border-t">
                          <td className="p-2">{process.code}</td>
                          <td className="p-2">{process.name}</td>
                          <td className="p-2">{process.process_type || process.processType || '-'}</td>
                          <td className="p-2">{getProcessScopeLabel(process.applies_to_level || process.appliesToLevel || 'All')}</td>
                          <td className="p-2">{getProcessWorkCenterLabel(process.work_center || process.workCenter || '')}</td>
                          <td className="p-2 text-right">{process.sequence ?? 0}</td>
                          <td className="p-2 text-right">{process.standard_time ?? 0}</td>
                          <td className="p-2 flex gap-2 text-xs">
                            {allowMasterEdit ? (
                              <>
                                <button
                                  onClick={() => handleEditProcess(process)}
                                  className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                  title="Edit"
                                  aria-label="Edit"
                                >
                                  <Edit size={14} />
                                  <span>Edit</span>
                                </button>
                                <button
                                  onClick={() => handleDeleteProcess(process.code)}
                                  className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                  title="Hapus"
                                  aria-label="Hapus"
                                >
                                  <Trash2 size={14} />
                                  <span>Hapus</span>
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {filteredProcesses.length === 0 && (
                        <tr>
                          <td colSpan={8} className="p-4 text-center text-gray-500">Belum ada process.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {renderLocalPagination(processPage)}
              </div>
              )}

              {masterRefTab === 'category' && (
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Category</div>
                  <div className="flex items-center gap-2">
                    <input
                      className="border rounded px-3 py-1.5 text-xs"
                      placeholder="Cari category..."
                      value={categorySearch}
                      onChange={(e) => setCategorySearch(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={!allowMasterEdit}
                      title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                      onClick={() => {
                        if (!allowMasterEdit) return;
                        setCategoryForm({ code: '', name: '' });
                        setEditingCategoryCode(null);
                        setMasterFormVisible((prev) => ({ ...prev, category: true }));
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Baru</span>
                    </button>
                  </div>
                </div>
                {masterFormVisible.category && allowMasterEdit && (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3 items-stretch">
                      <input className="border rounded px-3 py-2" placeholder="Code" value={categoryForm.code} onChange={(e) => setCategoryForm({ ...categoryForm, code: e.target.value })} />
                      <input className="border rounded px-3 py-2" placeholder="Name" value={categoryForm.name} onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })} />
                    </div>
                    <div className="flex gap-2 mb-4 text-xs">
                      <button onClick={handleSaveCategory} className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                      <button onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, category: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                    </div>
                  </>
                )}
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="text-left p-2">Code</th>
                      <th className="text-left p-2">Name</th>
                      <th className="text-left p-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryPage.rows.map((category) => (
                      <tr key={category.code} className="border-t">
                        <td className="p-2">{category.code}</td>
                        <td className="p-2">{category.name}</td>
                        <td className="p-2">
                          {allowMasterEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setCategoryForm({ code: category.code, name: category.name }); setEditingCategoryCode(category.code); setMasterFormVisible((prev) => ({ ...prev, category: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/categories/${category.code}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {renderLocalPagination(categoryPage)}
              </div>
              )}

              {masterRefTab === 'item' && (
              <div className="bg-white rounded-xl border p-4">
                  <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Item</div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!allowItemEdit}
                      title={getMasterActionTitle(allowItemEdit, 'Tambah Baru')}
                      onClick={() => {
                        if (!allowItemEdit) return;
                        setItemMasterForm({ code: '', name: '', partNo: '', type: 'Raw Material', unit: 'PCS', typePack: '', packQty: '', orderLotSize: '', maxDeliveryPerRit: '', isSeasonal: false, suppliers: [], customers: [], modelCodes: [], weight: '', materialGrade: '', grade: '', materialForm: '', widthMm: '', thicknessMm: '', lengthMm: '', diameterMm: '', locationId: '', locationName: '', lineProduction: '', processRouting: [], itemStatus: 'active', inactiveRemarks: '', leadTimeDays: '', cycleTimeSeconds: '', imageUrl: '', imageThumbUrl: '', packingStandardPdfUrl: '', shelfLifeDays: '' });
                        setItemModelEntry('');
                        setItemImageError('');
                        setItemImageUploading(false);
                        setItemPackingStandardError('');
                        setItemPackingStandardUploading(false);
                        setMasterEditingItemCode(null);
                        setMasterFormVisible((prev) => ({ ...prev, item: true }));
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowItemEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Baru</span>
                    </button>
                    <button
                      type="button"
                      disabled={!allowItemEdit || selectedItemCodes.length === 0}
                      title={getMasterActionTitle(allowItemEdit, 'Bulk Action')}
                      onClick={() => {
                        if (!allowItemEdit || selectedItemCodes.length === 0) return;
                        setItemBulkOpen(true);
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowItemEdit || selectedItemCodes.length === 0)}
                    >
                      <Flag size={14} />
                      <span>Bulk Action</span>
                    </button>
                    <div className="relative">
                      <button
                        type="button"
                        disabled={!allowItemEdit || !canImportExport}
                        onClick={(e) => {
                          if (!allowItemEdit || !canImportExport) return;
                          e.stopPropagation();
                          setItemMenuOpen((prev) => !prev);
                          setActiveMenu(null);
                        }}
                        className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs flex items-center gap-1 bg-slate-50 hover:bg-slate-100 text-slate-700', !allowItemEdit || !canImportExport)}
                        title={getMasterActionTitle(allowItemEdit && canImportExport, 'Template & Import/Export Item')}
                      >
                        <FileSpreadsheet size={14} />
                        <span>Data XLS</span>
                        <ChevronDown size={12} />
                      </button>
                      {itemMenuOpen && (
                        <div
                          className="absolute right-0 top-full mt-2 w-52 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-20"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (itemsImportRef.current) itemsImportRef.current.click();
                              setItemMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm text-slate-700 flex items-center gap-2 border-b border-gray-50"
                          >
                            <FileUp size={16} className="text-green-600" />
                            Import Items (.xls/.xlsx)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleExportItemsXls();
                              setItemMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm text-slate-700 flex items-center gap-2 border-b border-gray-50"
                          >
                            <Download size={16} className="text-blue-600" />
                            Export Items (.xlsx)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleExportBomProjectXls();
                              setItemMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm text-slate-700 flex items-center gap-2 border-b border-gray-50"
                          >
                            <FileSpreadsheet size={16} className="text-amber-600" />
                            Export BOM Per Project
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              handleDownloadItemsTemplate();
                              setItemMenuOpen(false);
                            }}
                            className="w-full text-left px-4 py-3 hover:bg-slate-50 text-sm text-slate-700 flex items-center gap-2"
                          >
                            <FileSpreadsheet size={16} className="text-indigo-600" />
                            Template XLS Item
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                {masterFormVisible.item && allowItemEdit && (
                  <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-3 sm:p-5"
                    onMouseDown={(event) => {
                      if (event.target === event.currentTarget) closeItemEditor();
                    }}
                  >
                    <section
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="item-editor-title"
                      className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                    >
                      <header className="flex items-start justify-between gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4">
                        <div>
                          <h2 id="item-editor-title" className="text-lg font-bold text-slate-900">
                            {masterEditingItemCode ? 'Edit Item Master' : 'Tambah Item Master'}
                          </h2>
                          <p className="mt-1 text-sm text-slate-500">Lengkapi identitas, spesifikasi, pengemasan, dan sumber item.</p>
                        </div>
                        <button type="button" onClick={closeItemEditor} className="rounded-lg border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100" aria-label="Tutup form item">
                          <XIcon size={18} />
                        </button>
                      </header>
                      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
                    <div className="mb-4 space-y-4 text-sm">
                      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="col-span-full text-xs font-bold uppercase tracking-wide text-slate-500">Identitas & Status</div>
                        {renderItemFormGroup('UNIQ', (
                          <input className={getItemFieldClass('identity')} placeholder="UNIQ" value={itemMasterForm.code} onChange={(e) => setItemMasterForm({ ...itemMasterForm, code: e.target.value })} />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Part Name', (
                          <input className={getItemFieldClass('identity')} placeholder="Part Name" value={itemMasterForm.name} onChange={(e) => setItemMasterForm({ ...itemMasterForm, name: e.target.value })} />
                        ), 'lg:col-span-6')}
                        {renderItemFormGroup('Part No', (
                          <input className={getItemFieldClass('identity')} placeholder="Part No" value={itemMasterForm.partNo} onChange={(e) => setItemMasterForm({ ...itemMasterForm, partNo: e.target.value })} />
                        ), 'lg:col-span-4')}
                        {renderItemFormGroup('Category', (
                          <SearchableSelectDropdown
                            value={itemMasterForm.type || ''}
                            options={masterCategories.length > 0
                              ? masterCategories.map((category) => ({ value: String(category.code || ''), label: `${category.code} - ${category.name}` }))
                              : masterCategoryOptions.map((category) => ({ value: String(category), label: String(category) }))}
                            onChange={(nextType) => {
                              setItemMasterForm((prev) => ({
                                ...prev,
                                type: nextType,
                                customers: isCustomerAllowedItemCategory(nextType) ? prev.customers : [],
                                suppliers: isSupplierAllowedItemCategory(nextType) ? prev.suppliers : [],
                              }));
                            }}
                            placeholder="Cari category"
                            searchPlaceholder="Ketik kode / nama category"
                            ariaLabel="Category"
                            controlClassName={getSearchableControlClass('reference')}
                          />
                        ), 'lg:col-span-4')}
                        {renderItemFormGroup('Status', (
                          <SearchableSelectDropdown
                            value={normalizeItemActiveStatus(itemMasterForm.itemStatus ?? itemMasterForm.item_status)}
                            options={[
                              { value: 'active', label: 'Active' },
                              { value: 'inactive', label: 'Non Aktif' },
                            ]}
                            onChange={(value) => {
                              const nextStatus = normalizeItemActiveStatus(value);
                              setItemMasterForm({
                                ...itemMasterForm,
                                itemStatus: nextStatus,
                                inactiveRemarks: nextStatus === 'inactive' ? (itemMasterForm.inactiveRemarks || '') : '',
                              });
                            }}
                            placeholder="Cari status"
                            searchPlaceholder="Ketik status"
                            ariaLabel="Status item"
                            allowClear={false}
                            controlClassName={getSearchableControlClass('reference')}
                          />
                        ), 'lg:col-span-2')}
                        {normalizeItemActiveStatus(itemMasterForm.itemStatus ?? itemMasterForm.item_status) === 'inactive' && renderItemFormGroup('Remarks Non Aktif', (
                          <input
                            className={getItemFieldClass('reference')}
                            placeholder="Alasan item non aktif"
                            value={itemMasterForm.inactiveRemarks || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, inactiveRemarks: e.target.value })}
                          />
                        ), 'lg:col-span-4')}
                      </div>

                      {isMaterialSpecificationCategory(itemMasterForm?.type, masterCategories) && (
                        <div className="grid grid-cols-1 gap-3 rounded-xl border border-cyan-200 bg-cyan-50/40 p-4 sm:grid-cols-2 lg:grid-cols-12">
                          <div className="col-span-full">
                            <div className="text-xs font-bold uppercase tracking-wide text-cyan-700">Spesifikasi Raw Material</div>
                            <div className="mt-1 text-xs text-slate-500">Pilih form material untuk menampilkan ukuran yang sesuai.</div>
                          </div>
                          {renderItemFormGroup('Form', (
                            <SearchableSelectDropdown
                              value={itemMasterForm.materialForm || ''}
                              options={['Plate', 'Coil', 'Pipe', 'Wire'].map((value) => ({ value, label: value }))}
                              onChange={(nextForm) => {
                                const normalizedForm = normalizeMaterialForm(nextForm);
                                setItemMasterForm((prev) => ({
                                  ...prev,
                                  materialForm: nextForm,
                                  widthMm: ['plate', 'coil'].includes(normalizedForm) ? prev.widthMm : '',
                                  thicknessMm: ['plate', 'coil', 'pipe'].includes(normalizedForm) ? prev.thicknessMm : '',
                                  lengthMm: ['pipe', 'wire'].includes(normalizedForm) ? prev.lengthMm : '',
                                  diameterMm: ['pipe', 'wire'].includes(normalizedForm) ? prev.diameterMm : '',
                                }));
                              }}
                              placeholder="Pilih form"
                              searchPlaceholder="Ketik form material"
                              ariaLabel="Form material"
                              controlClassName={getSearchableControlClass('reference')}
                            />
                          ), 'lg:col-span-2')}
                          {normalizeMaterialForm(itemMasterForm.materialForm) && renderItemFormGroup('Grade', (
                            <input
                              className={getItemFieldClass('identity')}
                              placeholder="Contoh: STKM370G"
                              value={itemMasterForm.grade || ''}
                              onChange={(e) => setItemMasterForm({ ...itemMasterForm, grade: e.target.value })}
                            />
                          ), 'lg:col-span-4')}
                          {['plate', 'coil'].includes(normalizeMaterialForm(itemMasterForm.materialForm)) && renderItemFormGroup('Width (mm)', (
                            <input inputMode="decimal" className={getItemFieldClass('identity')} placeholder="Width" value={itemMasterForm.widthMm || ''} onChange={(e) => setItemMasterForm({ ...itemMasterForm, widthMm: e.target.value })} />
                          ), 'lg:col-span-2')}
                          {['plate', 'coil', 'pipe'].includes(normalizeMaterialForm(itemMasterForm.materialForm)) && renderItemFormGroup('Thickness (mm)', (
                            <input inputMode="decimal" className={getItemFieldClass('identity')} placeholder="Thickness" value={itemMasterForm.thicknessMm || ''} onChange={(e) => setItemMasterForm({ ...itemMasterForm, thicknessMm: e.target.value })} />
                          ), 'lg:col-span-2')}
                          {['pipe', 'wire'].includes(normalizeMaterialForm(itemMasterForm.materialForm)) && renderItemFormGroup('Length (mm)', (
                            <input inputMode="decimal" className={getItemFieldClass('identity')} placeholder="Length" value={itemMasterForm.lengthMm || ''} onChange={(e) => setItemMasterForm({ ...itemMasterForm, lengthMm: e.target.value })} />
                          ), 'lg:col-span-2')}
                          {['pipe', 'wire'].includes(normalizeMaterialForm(itemMasterForm.materialForm)) && renderItemFormGroup('Diameter (mm)', (
                            <input inputMode="decimal" className={getItemFieldClass('identity')} placeholder="Diameter" value={itemMasterForm.diameterMm || ''} onChange={(e) => setItemMasterForm({ ...itemMasterForm, diameterMm: e.target.value })} />
                          ), 'lg:col-span-2')}
                        </div>
                      )}

                      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="col-span-full text-xs font-bold uppercase tracking-wide text-slate-500">Packing, Quantity & Location</div>
                        {renderItemFormGroup('Unit', (
                          <SearchableSelectDropdown
                            value={itemMasterForm.unit || ''}
                            options={Array.from(new Set([String(itemMasterForm.unit || '').trim(), ...standardUnitOptions].filter(Boolean))).map((unit) => ({ value: unit, label: unit }))}
                            onChange={(unit) => setItemMasterForm((prev) => ({ ...prev, unit }))}
                            placeholder="Pilih unit"
                            searchPlaceholder="Ketik unit"
                            ariaLabel="Unit"
                            controlClassName={getSearchableControlClass('reference')}
                          />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Type Pack', (
                          <SearchableSelectDropdown
                            value={itemMasterForm.typePack || ''}
                            options={itemPackingOptions}
                            onChange={(value) => setItemMasterForm((prev) => ({ ...prev, typePack: String(value || '').trim() }))}
                            placeholder="Pilih Type Pack"
                            searchPlaceholder="Ketik kode / nama packing"
                            emptyText="Master packing belum tersedia."
                            getOptionValue={(option) => String(option?.value || '').trim()}
                            getOptionLabel={(option) => option?.label || option?.value || ''}
                            controlClassName={getSearchableControlClass('packing')}
                          />
                        ), 'lg:col-span-4')}
                        {renderItemFormGroup('SNP / Pack Qty', (
                          <input
                            type="number"
                            className={getItemFieldClass('packing')}
                            placeholder="SNP / Pack Qty"
                            value={itemMasterForm.packQty || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, packQty: e.target.value })}
                          />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Order Lot Size', (
                          <input
                            type="number"
                            className={getItemFieldClass('packing')}
                            placeholder="Order Lot Size"
                            value={itemMasterForm.orderLotSize || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, orderLotSize: e.target.value })}
                          />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Max Delivery / Rit', (
                          <input
                            type="number"
                            className={getItemFieldClass('packing')}
                            placeholder="Max Delivery / Rit"
                            value={itemMasterForm.maxDeliveryPerRit || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, maxDeliveryPerRit: e.target.value })}
                          />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Berat Part (Kg)', (
                          <input
                            type="number"
                            className={getItemFieldClass('identity')}
                            placeholder="Berat Part (Kg)"
                            value={itemMasterForm.weight || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, weight: e.target.value })}
                          />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Master Ord Warehouse', (
                          <SearchableSelectDropdown
                            value={itemMasterForm.locationId || ''}
                            options={itemWarehouseOptions}
                            onChange={handleItemWarehouseChange}
                            placeholder="Pilih Master Ord Warehouse"
                            searchPlaceholder="Ketik kode / nama warehouse"
                            emptyText="Master warehouse belum tersedia."
                            getOptionValue={(option) => String(option?.value || '').trim()}
                            getOptionLabel={(option) => option?.label || option?.value || ''}
                            controlClassName={getSearchableControlClass('reference')}
                          />
                        ), 'lg:col-span-4')}
                        {renderItemFormGroup('Line / Work Center', (
                          <div>
                            <SearchableSelectDropdown
                              value={itemMasterForm.lineProduction || ''}
                              options={processWorkCenterOptions.filter((option) => option.isProcessType || option.value === itemMasterForm.lineProduction)}
                              onChange={handleItemLineProductionChange}
                              placeholder="Pilih Line / Work Center"
                              searchPlaceholder="Ketik nama line / work center"
                              emptyText="Master location line/work center belum tersedia."
                              getOptionValue={(option) => String(option?.value || '').trim()}
                              getOptionLabel={(option) => option?.label || option?.value || ''}
                              controlClassName={getSearchableControlClass('process')}
                            />
                            <div className="mt-1 text-[11px] text-slate-500">Contoh: Welding Line 1</div>
                          </div>
                        ), 'lg:col-span-6')}
                        <div className="col-span-full rounded border border-violet-200 bg-violet-50/40 p-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[11px] font-semibold text-slate-700">Routing Proses</div>
                          </div>
                          <button
                            type="button"
                            onClick={addItemProcessRoutingRow}
                            className="px-2 py-1 rounded border text-[10px] inline-flex items-center gap-1 bg-white hover:bg-slate-50"
                          >
                            <Plus size={12} />
                            <span>Tambah Proses</span>
                          </button>
                        </div>
                          <div className="mt-2 hidden grid-cols-12 gap-2 px-1 text-[11px] font-semibold text-slate-600 md:grid">
                            <div className="col-span-7">Process</div>
                            <div className="col-span-4">Cycle Time (s)</div>
                          </div>
                          <div className="space-y-1.5">
                          {itemProcessRoutingRows.map((row, index) => (
                              <div key={`item-routing-${index}`} className="grid grid-cols-1 items-end gap-2 md:grid-cols-12">
                                <div className="md:col-span-7">
                                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 md:hidden">Process</label>
                                  <SearchableSelectDropdown
                                    value={row.processCode || ''}
                                    options={itemProcessOptions}
                                    onChange={(value) => handleItemProcessRoutingChange(index, value)}
                                    placeholder="Pilih Process"
                                    searchPlaceholder="Ketik kode / nama process"
                                    emptyText="Master process belum tersedia."
                                    getOptionValue={(option) => String(option?.value || '').trim()}
                                    getOptionLabel={(option) => option?.label || option?.value || ''}
                                    controlClassName={getSearchableControlClass('process')}
                                  />
                                </div>
                                <div className="md:col-span-4">
                                  <label className="mb-1 block text-[11px] font-semibold text-slate-600 md:hidden">Cycle Time (s)</label>
                                  <input
                                    type="number"
                                    step="0.01"
                                    className={getItemFieldClass('process', 'w-full')}
                                    placeholder="Contoh: 120"
                                    value={row.cycleTimeSeconds || ''}
                                    onChange={(e) => updateItemProcessRoutingRow(index, { cycleTimeSeconds: e.target.value })}
                                  />
                                </div>
                                <div className="md:col-span-1 flex md:justify-end">
                                <button
                                  type="button"
                                  onClick={() => removeItemProcessRoutingRow(index)}
                                  className="px-2 py-1 rounded border text-[10px] inline-flex items-center gap-1 bg-white hover:bg-rose-50 text-rose-600"
                                >
                                  <Trash2 size={12} />
                                  <span>Hapus</span>
                                </button>
                              </div>
                              </div>
                          ))}
                          </div>
                        </div>
                        {renderItemFormGroup('Lead Time (hari)', (
                          <input
                            type="number"
                            className={getItemFieldClass('timing')}
                            placeholder="Lead Time (hari)"
                            value={itemMasterForm.leadTimeDays || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, leadTimeDays: e.target.value })}
                          />
                        ), 'lg:col-span-2')}
                        {renderItemFormGroup('Shelf Life (hari)', (
                          <input
                            type="number"
                            className={getItemFieldClass('timing')}
                            placeholder="Shelf Life (hari)"
                            value={itemMasterForm.shelfLifeDays || ''}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, shelfLifeDays: e.target.value })}
                          />
                        ), 'lg:col-span-2')}
                        <label className="mt-4 flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 text-xs font-semibold text-emerald-700 lg:col-span-3">
                          <input
                            type="checkbox"
                            checked={!!itemMasterForm.isSeasonal}
                            onChange={(e) => setItemMasterForm({ ...itemMasterForm, isSeasonal: e.target.checked })}
                          />
                          Seasonal Override
                        </label>
                        <div className="lg:col-span-6">
                          <label className="text-[10px] font-bold text-gray-400 uppercase block mb-1">Model / Spesifikasi</label>
                          <div className="flex flex-wrap gap-1 min-h-[32px]">
                            {itemMasterForm.modelCodes?.length ? (
                              itemMasterForm.modelCodes.map((code) => (
                              <span key={`model-chip-${code}`} className="text-[10px] flex items-center gap-1 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                                <span title={masterModelsMap.get(code)?.name || code}>{code}</span>
                                  <button
                                    type="button"
                                    onClick={() => removeModelCodeFromItemForm(code)}
                                    className="text-[10px] text-rose-600 hover:text-rose-700 inline-flex items-center"
                                    title="Hapus model"
                                  >
                                    <XIcon size={12} />
                                  </button>
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-slate-400">Belum ada model</span>
                            )}
                          </div>
                          <div className="flex gap-2 mt-2">
                            <SearchableSelectDropdown
                              value={itemModelEntry}
                              options={masterModels.map((model) => ({
                                value: String(model.code || ''),
                                label: `${model.code || ''}${model.name ? ` - ${model.name}` : ''}`,
                              }))}
                              onChange={setItemModelEntry}
                              placeholder="Cari kode / nama model"
                              searchPlaceholder="Ketik kode / nama model"
                              emptyText="Model belum tersedia."
                              ariaLabel="Model"
                              controlClassName={`${getSearchableControlClass('reference')} flex-1`}
                            />
                            <button
                              type="button"
                              onClick={() => addModelCodeToItemForm(itemModelEntry)}
                              className="px-3 py-2 text-[10px] rounded border border-slate-200 bg-white hover:bg-slate-50 inline-flex items-center gap-1"
                            >
                              <Plus size={12} />
                              <span>Tambah</span>
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                            <button
                              type="button"
                              onClick={() => {
                                setModelCatalogForm({ code: '', name: '' });
                                setEditingModelCode(null);
                                setModelFormVisible(true);
                              }}
                              className="inline-flex items-center gap-1 rounded border border-dashed border-slate-300 px-2 py-1 text-slate-600 hover:bg-slate-50"
                            >
                              <Plus size={12} />
                              <span>Model belum ada? Tambah di sini</span>
                            </button>
                          </div>
                          {modelFormVisible && allowMasterEdit && (
                            <div className="mt-3 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-3">
                              <div className="text-[11px] font-semibold text-slate-700">Tambah Model Baru</div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                                <input
                                  className={getItemFieldClass('reference')}
                                  placeholder="Kode Model"
                                  value={modelCatalogForm.code}
                                  onChange={(e) => setModelCatalogForm({ ...modelCatalogForm, code: e.target.value })}
                                />
                                <input
                                  className={getItemFieldClass('reference')}
                                  placeholder="Nama Model"
                                  value={modelCatalogForm.name}
                                  onChange={(e) => setModelCatalogForm({ ...modelCatalogForm, name: e.target.value })}
                                />
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={handleQuickSaveModelForItem}
                                  className="px-3 py-1.5 rounded bg-slate-900 text-white text-xs inline-flex items-center gap-1"
                                >
                                  <Save size={14} />
                                  <span>Simpan &amp; Pakai</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setModelFormVisible(false);
                                    setModelCatalogForm({ code: '', name: '' });
                                  }}
                                  className="px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1"
                                >
                                  <XIcon size={14} />
                                  <span>Batal</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                        {isProductionOutputItemCategory(itemMasterForm?.type) && (
                          <div className="col-span-full rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
                            <div className="mb-2 flex items-center justify-between gap-2">
                              <div>
                                <div className="text-[11px] font-semibold text-slate-700">Production Source</div>
                                <div className="text-[10px] text-slate-500">FG/Subassy/Assy menggunakan lokasi produksi, bukan supplier eksternal.</div>
                              </div>
                              <span className="rounded-full border border-indigo-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Supplier locked
                              </span>
                            </div>
                            <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
                              <div className="rounded border border-indigo-100 bg-white px-3 py-2">
                                <div className="text-[9px] font-semibold uppercase text-slate-400">Warehouse</div>
                                <div className="mt-0.5 font-semibold text-slate-700">{itemProductionSourceMeta.warehouse}</div>
                              </div>
                              <div className="rounded border border-indigo-100 bg-white px-3 py-2">
                                <div className="text-[9px] font-semibold uppercase text-slate-400">Line / Work Center</div>
                                <div className="mt-0.5 font-semibold text-slate-700">{itemProductionSourceMeta.line}</div>
                              </div>
                              <div className="rounded border border-indigo-100 bg-white px-3 py-2">
                                <div className="text-[9px] font-semibold uppercase text-slate-400">Area</div>
                                <div className="mt-0.5 font-semibold text-slate-700">{itemProductionSourceMeta.area}</div>
                              </div>
                              <div className="rounded border border-indigo-100 bg-white px-3 py-2">
                                <div className="text-[9px] font-semibold uppercase text-slate-400">Plant / Site</div>
                                <div className="mt-0.5 font-semibold text-slate-700">{itemProductionSourceMeta.plant}</div>
                              </div>
                            </div>
                          </div>
                        )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div className="rounded-lg border border-sky-200 bg-sky-50/30 p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold text-slate-700">Gambar Item</div>
                          <button
                            type="button"
                            onClick={() => itemImageInputRef.current?.click()}
                            className="px-2 py-1 text-[10px] border rounded inline-flex items-center gap-1 disabled:opacity-60"
                            disabled={itemImageUploading || !allowItemEdit}
                          >
                            {itemImageUploading ? 'Mengunggah...' : 'Upload Gambar'}
                          </button>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg border bg-slate-50 text-[10px] text-slate-400">
                            {itemImagePreview ? (
                              <img src={itemImagePreview} alt="Preview Item" className="h-full w-full object-cover" loading="lazy" />
                            ) : (
                              <span>Belum ada</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            <div>Auto .webp, original &le; 200KB.</div>
                            <div>Thumbnail 150x150px &le; 30KB (dipakai di kanban).</div>
                            {!masterEditingItemCode && !(masterItems || []).some((item) => item.code === itemMasterForm.code) && (
                              <div className="text-amber-600">Simpan item dulu sebelum upload.</div>
                            )}
                            {itemImageError && <div className="text-rose-600">{itemImageError}</div>}
                          </div>
                        </div>
                        <input ref={itemImageInputRef} type="file" className="hidden" accept="image/*" onChange={handleItemImageUpload} />
                      </div>

                      <div className="rounded-lg border border-violet-200 bg-violet-50/30 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <div className="font-semibold text-slate-700">Packing Standard</div>
                          <button
                            type="button"
                            onClick={() => itemPackingStandardInputRef.current?.click()}
                            className="inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] disabled:opacity-60"
                            disabled={itemPackingStandardUploading || !allowItemEdit}
                          >
                            <FileUp size={12} />
                            {itemPackingStandardUploading ? 'Mengunggah...' : 'Upload PDF'}
                          </button>
                        </div>
                        <div className="mt-2 flex min-h-14 items-center gap-3">
                          <div className={`flex h-14 w-14 items-center justify-center rounded-lg border ${itemMasterForm.packingStandardPdfUrl ? 'border-violet-300 bg-white text-violet-700' : 'bg-slate-50 text-slate-400'}`}>
                            <PackageCheck size={25} />
                          </div>
                          <div className="min-w-0 text-[10px] text-slate-500">
                            <div>Format PDF, maksimum 15 MB.</div>
                            {itemMasterForm.packingStandardPdfUrl ? (
                              <a href={itemMasterForm.packingStandardPdfUrl} target="_blank" rel="noreferrer" className="mt-1 block truncate font-semibold text-violet-700 hover:underline">
                                Buka Packing Standard
                              </a>
                            ) : (
                              <div className="mt-1">Belum ada dokumen.</div>
                            )}
                            {!masterEditingItemCode && !(masterItems || []).some((item) => item.code === itemMasterForm.code) && (
                              <div className="text-amber-600">Simpan item dulu sebelum upload.</div>
                            )}
                            {itemPackingStandardError && <div className="text-rose-600">{itemPackingStandardError}</div>}
                          </div>
                        </div>
                        <input ref={itemPackingStandardInputRef} type="file" className="hidden" accept="application/pdf,.pdf" onChange={handleItemPackingStandardUpload} />
                      </div>
                    </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs mb-4">
                      <div className={`border rounded p-3 ${isItemSupplierEnabled ? 'border-teal-200 bg-teal-50/40' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <div>
                            <div className={`font-semibold ${isItemSupplierEnabled ? 'text-slate-700' : 'text-slate-400'}`}>Supplier</div>
                            {!isItemSupplierEnabled && (
                              <div className="mt-0.5 text-[10px] text-slate-500">
                                Supplier tidak diisi untuk FG/Subassy/Assy. Gunakan Production Source.
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (!isItemSupplierEnabled) return;
                              setItemMasterForm({ ...itemMasterForm, suppliers: [...(itemMasterForm.suppliers || []), { vendorId: '', sharePercent: '' }] });
                            }}
                            disabled={!isItemSupplierEnabled}
                            className="px-2 py-1 text-[10px] border rounded inline-flex items-center gap-1 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200 disabled:text-slate-400"
                            title={isItemSupplierEnabled ? 'Tambah Supplier' : 'Supplier dikunci untuk FG/Subassy/Assy'}
                          >
                            <Plus size={12} />
                            <span>Tambah Supplier</span>
                          </button>
                        </div>
                        <div className="space-y-2">
                          {(itemMasterForm.suppliers || []).length === 0 && (
                            <div className="text-[10px] text-slate-400">
                              {isItemSupplierEnabled ? 'Belum ada supplier.' : 'Supplier terkunci untuk kategori produksi.'}
                            </div>
                          )}
                          {(itemMasterForm.suppliers || []).map((row, idx) => (
                            <div key={`${row.vendorId}-${idx}`} className="grid grid-cols-[1fr_80px_24px] gap-2 items-center">
                              <SearchableSelectDropdown
                                value={row.vendorId}
                                options={masterVendors.map((vendor) => ({
                                  value: String(vendor.id || ''),
                                  label: `${vendor.id || ''}${vendor.name ? ` - ${vendor.name}` : ''}`,
                                }))}
                                disabled={!isItemSupplierEnabled}
                                onChange={(vendorId) => {
                                  const next = [...(itemMasterForm.suppliers || [])];
                                  next[idx] = { ...row, vendorId };
                                  setItemMasterForm({ ...itemMasterForm, suppliers: next });
                                }}
                                placeholder="Cari supplier"
                                searchPlaceholder="Ketik kode / nama supplier"
                                ariaLabel={`Supplier ${idx + 1}`}
                                controlClassName={getSearchableControlClass('relation')}
                              />
                              <input
                                type="number"
                                className={`${getItemCompactFieldClass('relation', 'text-right')} disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400`}
                                placeholder="Alokasi %"
                                aria-label={`Alokasi supplier ${idx + 1} (%)`}
                                value={row.sharePercent}
                                disabled={!isItemSupplierEnabled}
                                onChange={(e) => {
                                  const next = [...(itemMasterForm.suppliers || [])];
                                  next[idx] = { ...row, sharePercent: e.target.value };
                                  setItemMasterForm({ ...itemMasterForm, suppliers: next });
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...(itemMasterForm.suppliers || [])];
                                  next.splice(idx, 1);
                                  setItemMasterForm({ ...itemMasterForm, suppliers: next });
                                }}
                                disabled={!isItemSupplierEnabled}
                                className="text-red-500 disabled:cursor-not-allowed disabled:text-slate-300"
                                title="Hapus"
                              >
                                <XIcon size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className={`border rounded p-3 ${isItemCustomerEnabled ? 'border-teal-200 bg-teal-50/40' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <div className={`font-semibold ${isItemCustomerEnabled ? 'text-slate-700' : 'text-slate-400'}`}>Customers</div>
                          <button
                            type="button"
                            onClick={() => setItemMasterForm({ ...itemMasterForm, customers: [...(itemMasterForm.customers || []), { customerId: '', sharePercent: '' }] })}
                            disabled={!isItemCustomerEnabled}
                            className="px-2 py-1 text-[10px] border rounded inline-flex items-center gap-1 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-200 disabled:text-slate-400"
                            title={isItemCustomerEnabled ? 'Tambah Customer' : 'Customer hanya untuk FG dan Sub-Assy'}
                          >
                            <Plus size={12} />
                            <span>Tambah Customer</span>
                          </button>
                        </div>
                        <div className="space-y-2">
                          {(itemMasterForm.customers || []).length === 0 && (
                            <div className="text-[10px] text-slate-400">
                              {isItemCustomerEnabled ? 'Belum ada customer.' : 'Customer hanya diisi untuk FG dan Sub-Assy.'}
                            </div>
                          )}
                          {(itemMasterForm.customers || []).map((row, idx) => (
                            <div key={`${row.customerId}-${idx}`} className="grid grid-cols-[1fr_80px_24px] gap-2 items-center">
                              <SearchableSelectDropdown
                                value={row.customerId}
                                options={masterCustomers.map((customer) => ({
                                  value: String(customer.id || ''),
                                  label: `${customer.id || ''}${customer.name ? ` - ${customer.name}` : ''}`,
                                }))}
                                disabled={!isItemCustomerEnabled}
                                onChange={(customerId) => {
                                  const next = [...(itemMasterForm.customers || [])];
                                  next[idx] = { ...row, customerId };
                                  setItemMasterForm({ ...itemMasterForm, customers: next });
                                }}
                                placeholder="Cari customer"
                                searchPlaceholder="Ketik kode / nama customer"
                                ariaLabel={`Customer ${idx + 1}`}
                                controlClassName={getSearchableControlClass('relation')}
                              />
                              <input
                                type="number"
                                className={`${getItemCompactFieldClass('relation', 'text-right')} disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400`}
                                placeholder="Alokasi %"
                                aria-label={`Alokasi customer ${idx + 1} (%)`}
                                value={row.sharePercent}
                                disabled={!isItemCustomerEnabled}
                                onChange={(e) => {
                                  const next = [...(itemMasterForm.customers || [])];
                                  next[idx] = { ...row, sharePercent: e.target.value };
                                  setItemMasterForm({ ...itemMasterForm, customers: next });
                                }}
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...(itemMasterForm.customers || [])];
                                  next.splice(idx, 1);
                                  setItemMasterForm({ ...itemMasterForm, customers: next });
                                }}
                                disabled={!isItemCustomerEnabled}
                                className="text-red-500 disabled:cursor-not-allowed disabled:text-slate-300"
                                title="Hapus"
                              >
                                <XIcon size={14} />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="sticky bottom-0 -mx-4 -mb-4 mt-5 flex justify-end gap-2 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:-mb-5 sm:px-5">
                      <button type="button" onClick={closeItemEditor} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
                        <XIcon size={15} />
                        <span>Batal</span>
                      </button>
                      <button type="button" onClick={handleSaveItemMaster} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                    </div>
                      </div>
                    </section>
                  </div>
                )}
                <div className="overflow-x-auto">
                <table className="min-w-full text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="text-center p-2 w-10">
                        <input
                          type="checkbox"
                          checked={filteredMasterItems.length > 0 && filteredMasterItems.every((row) => selectedItemCodes.includes(row.code))}
                          disabled={!allowItemEdit}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedItemCodes(filteredMasterItems.map((row) => row.code));
                            } else {
                              setSelectedItemCodes([]);
                            }
                          }}
                        />
                      </th>
                      <th className="min-w-[112px] text-left p-2">UNIQ</th>
                      <th className="min-w-[104px] text-left p-2">Part No</th>
                      <th className="min-w-[132px] text-left p-2">Part Name</th>
                      <th className="text-left p-2">Category</th>
                      <th className="text-left p-2">Status</th>
                      <th className="min-w-[80px] text-left p-2">Unit</th>
                      <th className="min-w-[220px] text-left p-2">Material Spec</th>
                      <th className="text-left p-2">Type Pack</th>
                      <th className="text-left p-2">Location</th>
                      <th className="text-left p-2">SNP</th>
                      <th className="text-left p-2">Supplier</th>
                      <th className="text-left p-2">Customers</th>
                      <th className="min-w-[96px] text-left p-2">Model</th>
                      <th className="text-left p-2">Moving Status</th>
                      <th className="text-left p-2">Shelf Life (hari)</th>
                      <th className="text-left p-2">Actions</th>
                    </tr>
                    <tr className="bg-white text-[10px] text-slate-500">
                      <th className="p-1 text-left" colSpan={17}>
                        <label className="inline-flex items-center gap-2">
                          <input
                            type="checkbox"
                          checked={!!localItemFilters.duplicatesOnly}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, duplicatesOnly: e.target.checked })}
                          />
                          <span>Show Duplicates Only</span>
                        </label>
                      </th>
                    </tr>
                    <tr className="bg-white text-[10px] text-slate-500">
                      <th className="p-1" />
                      <th className="p-1">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          aria-label="Filter UNIQ"
                          placeholder="Filter UNIQ"
                          value={localItemFilters.code}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, code: e.target.value })}
                        />
                      </th>
                      <th className="p-1">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          placeholder="Filter Part No"
                          value={localItemFilters.partNo}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, partNo: e.target.value })}
                        />
                      </th>
                      <th className="p-1">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          placeholder="Filter Name"
                          value={localItemFilters.name}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, name: e.target.value })}
                        />
                      </th>
                      <th className="p-1">
                        <select
                          className="border rounded px-2 py-1 w-full"
                          value={localItemFilters.category}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, category: e.target.value })}
                        >
                          <option value="">All</option>
                          {masterCategories.length > 0 ? masterCategories.map((category) => (
                            <option key={category.code} value={category.code}>{category.code} - {category.name}</option>
                          )) : masterCategoryOptions.map((category) => (
                            <option key={category} value={category}>{category}</option>
                          ))}
                        </select>
                      </th>
                      <th className="p-1">
                        <select
                          className="border rounded px-2 py-1 w-full"
                          value={localItemFilters.status || ''}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, status: e.target.value })}
                        >
                          <option value="">All</option>
                          <option value="active">Active</option>
                          <option value="inactive">Non Aktif</option>
                        </select>
                      </th>
                      <th className="p-1">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          placeholder="Filter Unit"
                          value={localItemFilters.unit}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, unit: e.target.value })}
                        />
                      </th>
                      <th className="p-1">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          aria-label="Filter Material Spec"
                          placeholder="Filter Material Spec"
                          value={localItemFilters.materialSpec ?? ''}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, materialSpec: e.target.value })}
                        />
                      </th>
                      <th className="p-1">
                        <select
                          className="border rounded px-2 py-1 w-full"
                          value={localItemFilters.typePack}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, typePack: e.target.value })}
                        >
                          <option value="">All</option>
                          {masterPackings.map((packing) => (
                            <option key={packing.code} value={packing.code}>{packing.code} - {packing.name}</option>
                          ))}
                        </select>
                      </th>
                      <th className="p-1">
                        <select
                          className="border rounded px-2 py-1 w-full"
                          value={localItemFilters.location}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, location: e.target.value })}
                        >
                          <option value="">All</option>
                          {itemWarehouseOptions.map((warehouse) => (
                            <option key={warehouse.value} value={warehouse.value}>{warehouse.value}</option>
                          ))}
                        </select>
                      </th>
                      <th className="p-1" />
                      <th className="p-1">
                        <select
                          className="border rounded px-2 py-1 w-full"
                          value={localItemFilters.supplier}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, supplier: e.target.value })}
                        >
                          <option value="">All</option>
                          {masterVendors.map((vendor) => (
                            <option key={vendor.id} value={vendor.id}>{vendor.id}</option>
                          ))}
                        </select>
                      </th>
                      <th className="p-1">
                        <select
                          className="border rounded px-2 py-1 w-full"
                          value={localItemFilters.customer}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, customer: e.target.value })}
                        >
                          <option value="">All</option>
                          {masterCustomers.map((customer) => (
                            <option key={customer.id} value={customer.id}>{customer.id}</option>
                          ))}
                        </select>
                      </th>
                      <th className="p-1">
                        <input
                          className="border rounded px-2 py-1 w-full"
                          placeholder="Filter Model"
                          value={localItemFilters.model}
                          onChange={(e) => setLocalItemFilters({ ...localItemFilters, model: e.target.value })}
                        />
                      </th>
                      <th className="p-1" />
                      <th className="p-1" />
                      <th className="p-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {masterItemsPaginationMeta.rows.map((item) => {
                      const codeKey = normalizeDuplicateKey(item.code);
                      const partKey = normalizeDuplicateKey(item.part_no || item.partNo);
                      const isCodeDuplicate = itemDuplicateKeySets?.code?.has(codeKey);
                      const isPartDuplicate = itemDuplicateKeySets?.partNo?.has(partKey);
                      const movingStatusValue = String(item.moving_status || item.movingStatus || '').trim().toUpperCase();
                      const movingBadgeClass = movingStatusValue === 'FAST'
                        ? 'border-emerald-200 bg-emerald-100 text-emerald-700'
                        : movingStatusValue === 'SLOW'
                          ? 'border-amber-200 bg-amber-100 text-amber-700'
                          : movingStatusValue === 'DEAD'
                            ? 'border-slate-300 bg-slate-200 text-slate-700'
                            : movingStatusValue === 'SEASONAL'
                              ? 'border-orange-200 bg-orange-100 text-orange-700'
                              : 'border-slate-200 bg-slate-100 text-slate-500';
                      const movingLabel = movingStatusValue === 'FAST'
                        ? 'Fast Moving'
                        : movingStatusValue === 'SLOW'
                          ? 'Slow Moving'
                          : movingStatusValue === 'DEAD'
                            ? 'Dead Stock'
                            : movingStatusValue === 'SEASONAL'
                              ? 'Seasonal'
                              : '-';
                      const isProductionOutputItem = isProductionOutputItemCategory(item.type);
                      const activeStatusValue = normalizeItemActiveStatus(item.item_status || item.itemStatus);
                      const inactiveRemarksText = String(item.inactive_remarks || item.inactiveRemarks || '').trim();
                      return (
                        <tr key={item.code} className="border-t align-middle">
                          <td className="p-2 text-center align-middle">
                            <input
                              type="checkbox"
                              checked={selectedItemCodes.includes(item.code)}
                              disabled={!allowItemEdit}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedItemCodes((prev) => Array.from(new Set([...prev, item.code])));
                                } else {
                                  setSelectedItemCodes((prev) => prev.filter((code) => code !== item.code));
                                }
                              }}
                            />
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openItemIdentificationLabel(item)}
                                className="font-semibold text-indigo-700 underline decoration-dotted underline-offset-2 hover:text-indigo-900"
                                title={`Buka label item ${item.code}`}
                              >
                                {item.code}
                              </button>
                              {isCodeDuplicate && (
                                <Flag size={12} className="text-red-500" title="Duplicate Detected" />
                              )}
                            </div>
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1">
                              <span className="block whitespace-nowrap">{item.part_no || item.partNo || '-'}</span>
                              {isPartDuplicate && (
                                <Flag size={12} className="text-red-500" title="Duplicate Detected" />
                              )}
                            </div>
                          </td>
                          <td className="p-2 align-middle max-w-[240px] truncate">{item.name}</td>
                          <td className="p-2 align-middle whitespace-nowrap">{getItemCategoryCode(item.type)}</td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeStatusValue === 'inactive' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
                              {activeStatusValue === 'inactive' ? 'Non Aktif' : 'Active'}
                            </span>
                            {activeStatusValue === 'inactive' && inactiveRemarksText && (
                              <div className="mt-1 whitespace-nowrap text-[10px] leading-snug text-slate-500">
                                {inactiveRemarksText}
                              </div>
                            )}
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">{item.unit || '-'}</td>
                          <td className="p-2 align-middle min-w-[220px] max-w-[320px]">
                            <span className="block whitespace-normal leading-snug">{formatMaterialSpecification(item, masterCategories) || '-'}</span>
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">{getItemPackingCode(item.type_pack)}</td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            {item.location_id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const locationId = String(item.location_id || '').trim();
                                  const masterLocation = (masterLocations || []).find((row) => String(row.id || '').trim() === locationId);
                                  const warehouse = (masterWarehouses || []).find((row) => String(row.id || '').trim() === locationId);
                                  openLocationIdentificationLabel(masterLocation || {
                                    id: locationId,
                                    warehouse_id: warehouse?.id || locationId,
                                    line_description: 'Warehouse',
                                    category: item.type,
                                  }, item.type);
                                }}
                                className="font-semibold text-sky-700 underline decoration-dotted underline-offset-2 hover:text-sky-900"
                                title={`Buka label lokasi ${item.location_id}`}
                              >
                                {item.location_id}
                              </button>
                            ) : '-'}
                          </td>
                          <td className="p-2 text-right align-middle whitespace-nowrap">{item.pack_qty ?? '-'}</td>
                          <td className="p-2 align-middle">
                            {isProductionOutputItem ? (
                              <span className="inline-flex rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                                Production
                              </span>
                            ) : (
                              renderRelationCodeBadges(itemSupplierMap.get(item.code) || [], 'vendorId')
                            )}
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">{formatRelationList(itemCustomerMap.get(item.code) || [], 'customerId', 'customerId')}</td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            {getItemModelCodesOnly(item)}
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            <span className={`inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold ${movingBadgeClass}`}>
                              {movingLabel}
                            </span>
                          </td>
                          <td className="p-2 align-middle whitespace-nowrap">{item.shelf_life_days ?? (item.shelf_life_months ? Math.round(Number(item.shelf_life_months) * 30) : '-')}</td>
                          <td className="p-2 align-middle whitespace-nowrap">
                            {allowItemEdit ? (
                              <div className="flex items-center gap-2">
                                {item.packing_standard_pdf_url || item.packingStandardPdfUrl ? (
                                  <a
                                    href={item.packing_standard_pdf_url || item.packingStandardPdfUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="rounded p-2 text-violet-700 hover:bg-violet-50"
                                    title="Buka Packing Standard PDF"
                                    aria-label="Buka Packing Standard PDF"
                                  >
                                    <PackageCheck size={15} />
                                  </a>
                                ) : (
                                  <span className="cursor-not-allowed rounded p-2 text-slate-300" title="Packing Standard belum tersedia">
                                    <PackageCheck size={15} />
                                  </span>
                                )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const itemLineProductionValue = String(item.line_production || '').trim();
                                      const matchedItemProcess = (masterProcesses || []).find((process) => {
                                        const processCode = String(process.code || '').trim();
                                        const workCenter = String(process.work_center || process.workCenter || '').trim();
                                        return processCode === itemLineProductionValue || workCenter === itemLineProductionValue;
                                      }) || null;
                                      setItemMasterForm({
                                      code: item.code,
                                      name: item.name,
                                      partNo: item.part_no || item.partNo || '',
                                      type: item.type,
                                      unit: item.unit,
                                      typePack: item.type_pack || '',
                                      packQty: String(item.pack_qty ?? ''),
                                      orderLotSize: String(item.order_lot_size ?? ''),
                                      maxDeliveryPerRit: String(item.max_delivery_per_rit ?? ''),
                                      isSeasonal: !!(item.is_seasonal || item.isSeasonal),
                                      suppliers: itemSupplierMap.get(item.code) || [],
                                      customers: itemCustomerMap.get(item.code) || [],
                                       modelCodes: parseModelCodes(item.model || ''),
                                       weight: item.weight || '',
                                       materialGrade: item.material_grade || item.materialGrade || '',
                                       grade: item.grade || '',
                                       materialForm: item.material_form || item.materialForm || '',
                                       widthMm: String(item.width_mm ?? item.widthMm ?? ''),
                                       thicknessMm: String(item.thickness_mm ?? item.thicknessMm ?? ''),
                                       lengthMm: String(item.length_mm ?? item.lengthMm ?? ''),
                                       diameterMm: String(item.diameter_mm ?? item.diameterMm ?? ''),
                                       locationId: item.location_id || '',
                                       locationName: item.location_name || buildWarehouseLabel((masterWarehouses || []).find((warehouse) => String(warehouse.id || '').trim() === String(item.location_id || '').trim())) || '',
                                       lineProduction: matchedItemProcess?.work_center || itemLineProductionValue || '',
                                      itemStatus: normalizeItemActiveStatus(item.item_status || item.itemStatus),
                                      inactiveRemarks: item.inactive_remarks || item.inactiveRemarks || '',
                                       processRouting: Array.isArray(item.process_routing) && item.process_routing.length > 0
                                        ? item.process_routing.map((step, index) => ({
                                          processCode: String(step.code || step.processCode || '').trim(),
                                          processName: String(step.name || step.processName || '').trim(),
                                          workCenter: String(step.workCenter || step.work_center || '').trim(),
                                          processType: String(step.processType || step.process_type || '').trim(),
                                          appliesToLevel: String(step.appliesToLevel || step.applies_to_level || 'All').trim() || 'All',
                                          sequence: Number.parseInt(String(step.sequence ?? index + 1), 10) || index + 1,
                                          cycleTimeSeconds: String(step.standardTime ?? step.standard_time ?? ''),
                                        }))
                                        : Array.isArray(item.process_flow) && item.process_flow.length > 0
                                          ? item.process_flow.map((step, index) => {
                                            const processCode = String(step || '').trim();
                                            const matchedProcess = (masterProcesses || []).find((process) => String(process.code || '').trim() === processCode) || null;
                                            return {
                                              processCode,
                                              processName: matchedProcess?.name || processCode,
                                              workCenter: String(matchedProcess?.work_center || '').trim(),
                                              processType: String(matchedProcess?.process_type || '').trim(),
                                              appliesToLevel: String(matchedProcess?.applies_to_level || 'All').trim() || 'All',
                                              sequence: index + 1,
                                          cycleTimeSeconds: String(matchedProcess?.standard_time ?? item.cycle_time_seconds ?? ''),
                                            };
                                          })
                                          : (matchedItemProcess && (item.line_production || item.cycle_time_seconds))
                                            ? [{
                                              processCode: matchedItemProcess?.code || itemLineProductionValue,
                                              processName: matchedItemProcess?.name || itemLineProductionValue,
                                              workCenter: matchedItemProcess?.work_center || itemLineProductionValue,
                                              processType: '',
                                              appliesToLevel: 'All',
                                              sequence: 1,
                                              cycleTimeSeconds: String(item.cycle_time_seconds ?? ''),
                                            }]
                                            : [],
                                      leadTimeDays: String(item.lead_time_days ?? ''),
                                      cycleTimeSeconds: String(item.cycle_time_seconds ?? ''),
                                      imageUrl: item.image_url || '',
                                      imageThumbUrl: item.image_thumb_url || '',
                                      packingStandardPdfUrl: item.packing_standard_pdf_url || item.packingStandardPdfUrl || '',
                                      shelfLifeDays: String(item.shelf_life_days ?? (item.shelf_life_months ? Math.round(Number(item.shelf_life_months) * 30) : '')),
                                    });
                                    setItemModelEntry('');
                                    setItemImageError('');
                                    setItemImageUploading(false);
                                    setItemPackingStandardError('');
                                    setItemPackingStandardUploading(false);
                                    setMasterEditingItemCode(item.code);
                                    setMasterFormVisible((prev) => ({ ...prev, item: true }));
                                  }}
                                  className="p-2 rounded text-indigo-600 hover:bg-indigo-50"
                                  title="Edit"
                                  aria-label="Edit"
                                >
                                  <Edit size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMaster(`/api/master/items/${encodeURIComponent(item.code)}`)}
                                  className="p-2 rounded text-rose-600 hover:bg-rose-50"
                                  title="Hapus"
                                  aria-label="Hapus"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
                <div className="mt-3">
                  {renderPaginationControls('masterItems', masterItemsPaginationMeta)}
                </div>
              </div>
              )}

              {masterRefTab === 'packing' && (
              <div className="bg-white rounded-xl border p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-semibold">Packing</div>
                  <div className="flex items-center gap-2">
                    <input
                      className="border rounded px-3 py-1.5 text-xs"
                      placeholder="Cari packing..."
                      value={packingSearch}
                      onChange={(e) => setPackingSearch(e.target.value)}
                    />
                    <button
                      type="button"
                      disabled={!allowMasterEdit}
                      title={getMasterActionTitle(allowMasterEdit, 'Tambah Baru')}
                      onClick={() => {
                        if (!allowMasterEdit) return;
                        setPackingForm({ code: '', name: '' });
                        setEditingPackingCode(null);
                        setMasterFormVisible((prev) => ({ ...prev, packing: true }));
                      }}
                      className={getMasterActionClassName('px-3 py-1.5 rounded border text-xs inline-flex items-center gap-1', !allowMasterEdit)}
                    >
                      <Plus size={14} />
                      <span>Tambah Baru</span>
                    </button>
                  </div>
                </div>
                {masterFormVisible.packing && allowMasterEdit && (
                  <>
                    <form onSubmit={async (event) => { event.preventDefault(); await handleSavePacking(); }}>
                      <div className="mb-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2 lg:grid-cols-3">
                        <label className="grid gap-1">Kode
                          <input className="rounded border px-3 py-2" required readOnly={Boolean(editingPackingCode)} value={packingForm.code} onChange={(e) => setPackingForm({ ...packingForm, code: e.target.value })} />
                        </label>
                        <label className="grid gap-1">Nama
                          <input className="rounded border px-3 py-2" required value={packingForm.name} onChange={(e) => setPackingForm({ ...packingForm, name: e.target.value })} />
                        </label>
                        <label className="grid gap-1">Jenis wadah
                          <select className="rounded border px-3 py-2" value={packingForm.specifications?.type ?? ''} onChange={(e) => {
                            const type = e.target.value;
                            setPackingForm((previous) => ({
                              ...previous,
                              specifications: {
                                ...previous.specifications,
                                type,
                                boxesPerDolly: isDollyPackingType(type) ? previous.specifications?.boxesPerDolly : '',
                              },
                            }));
                          }}>
                            <option value="">Pilih jenis</option>
                            {Object.entries(packingTypeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                          </select>
                        </label>
                        {[...packingSizeFields, ...(isDollyPackingType(packingForm.specifications?.type) ? [['boxesPerDolly', 'Kapasitas box/dus per dolly']] : [])].map(([field, label]) => (
                          <label key={field} className="grid gap-1">{label}
                            <input
                              className="rounded border px-3 py-2"
                              type="number"
                              min={field === 'boxesPerDolly' ? 1 : 0}
                              step={field === 'boxesPerDolly' ? 1 : 'any'}
                              value={packingForm.specifications?.[field] ?? ''}
                              onChange={(e) => {
                                const value = e.target.value;
                                setPackingForm((previous) => ({ ...previous, specifications: { ...previous.specifications, [field]: value } }));
                              }}
                            />
                          </label>
                        ))}
                      </div>
                      <p className="mb-3 text-xs text-slate-600">Isi barang per box, dus, bundle, atau dolly yang memuat part langsung mengikuti Type Pack dan SNP / Pack Qty di Master Item.</p>
                    <div className="flex gap-2 mb-4 text-xs">
                      <button type="submit" className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1">
                        <Save size={14} />
                        <span>Simpan</span>
                      </button>
                      <button type="button" onClick={() => { resetMasterForms(); setMasterFormVisible((prev) => ({ ...prev, packing: false })); }} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                    </div>
                    </form>
                  </>
                )}
                <div className="overflow-x-auto">
                <table className="min-w-full whitespace-nowrap text-xs">
                  <thead className="bg-slate-100 text-slate-600">
                    <tr>
                      <th className="text-left p-2">Code</th>
                      <th className="text-left p-2">Name</th>
                      <th className="text-left p-2">Jenis</th>
                      <th className="text-left p-2">Ukuran luar (P × L × T)</th>
                      <th className="text-left p-2">Ukuran dalam (P × L × T)</th>
                      <th className="text-right p-2">Berat kosong</th>
                      <th className="text-right p-2">Batas muatan</th>
                      <th className="text-right p-2">Box/dus per dolly</th>
                      <th className="text-left p-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {packingPage.rows.map((packing) => (
                      <tr key={packing.code} className="border-t">
                        <td className="p-2">{packing.code}</td>
                        <td className="p-2">{packing.name}</td>
                        <td className="p-2">{packingTypeLabels[packing.specifications?.type] || '–'}</td>
                        <td className="p-2">{formatPackingSize(packing.specifications, 'outer')}</td>
                        <td className="p-2">{formatPackingSize(packing.specifications, 'inner')}</td>
                        <td className="p-2 text-right">{packing.specifications?.tareKg != null ? `${packing.specifications.tareKg} kg` : '–'}</td>
                        <td className="p-2 text-right">{packing.specifications?.maxLoadKg != null ? `${packing.specifications.maxLoadKg} kg` : '–'}</td>
                        <td className="p-2 text-right">{packing.specifications?.boxesPerDolly ?? '–'}</td>
                        <td className="p-2">
                          {allowMasterEdit ? (
                            <div className="flex gap-2">
                              <button
                                onClick={() => { setPackingForm({ code: packing.code, name: packing.name, specifications: packing.specifications }); setEditingPackingCode(packing.code); setMasterFormVisible((prev) => ({ ...prev, packing: true })); }}
                                className="inline-flex items-center gap-1 text-indigo-600 hover:text-indigo-700"
                                title="Edit"
                                aria-label="Edit"
                              >
                                <Edit size={14} />
                                <span>Edit</span>
                              </button>
                              <button
                                onClick={() => handleDeleteMaster(`/api/master/packings/${packing.code}`)}
                                className="inline-flex items-center gap-1 text-red-600 hover:text-red-700"
                                title="Hapus"
                                aria-label="Hapus"
                              >
                                <Trash2 size={14} />
                                <span>Hapus</span>
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
                {renderLocalPagination(packingPage)}
              </div>
              )}

              {masterRefTab === 'config' && (
              <div className="space-y-4">
                <div className="bg-white/90 rounded-xl border px-4">
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    {[
                      { key: 'format', label: 'Format & Prefix' },
                      { key: 'fifo', label: 'FIFO Method' },
                    ].map((tab) => (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => setConfigSubTab(tab.key)}
                        className={`relative py-3 text-sm transition ${
                          configSubTab === tab.key
                            ? 'text-slate-900 font-semibold'
                            : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        {tab.label}
                        {configSubTab === tab.key && (
                          <span className="absolute left-0 -bottom-[1px] h-[2px] w-full rounded-full bg-slate-900" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>

                {configSubTab === 'format' && (
                <div className="bg-white rounded-xl border p-4">
                  <div className="text-sm font-semibold mb-3">Format & Prefix</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs items-stretch">
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">DN Format</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('dnFormat')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.dnFormat} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">RN Format</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('rnFormat')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.rnFormat} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">SJ Subcon Format</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('sjSubFormat')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.sjSubFormat || ''} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">PRL Format</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('prlFormat')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.prlFormat || ''} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">DN Status Flow (comma)</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('dnStatusFlow')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.dnStatusFlow} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">QR Text Rule</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('qrTextRule')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.qrTextRule} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">QC Status (comma)</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('qcStatus')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.qcStatus} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Hold Location</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('holdLocation')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.holdLocation} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Kanban ID Format</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('kanbanIdFormat')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.kanbanIdFormat} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Request ID Format</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('requestIdFormat')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.requestIdFormat} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Kanban Request Supply Source</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('kanbanRequestSupplySource')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <select className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.kanbanRequestSupplySource || 'po_master'} disabled>
                        <option value="po_master">PO Master</option>
                        <option value="prl">PRL</option>
                      </select>
                      <div className="text-[11px] text-slate-500">
                        PO Master: request divalidasi ke sisa PO aktif bulan berjalan. PRL: request divalidasi ke sisa PRL bulan berjalan.
                      </div>
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Location Prefix - Warehouse</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('locationPrefixWarehouse')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.locationPrefixWarehouse || ''} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Location Prefix - Production Line</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('locationPrefixProduction')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.locationPrefixProduction || ''} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Location Prefix - Work Center</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('locationPrefixWorkCenter')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <input className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.locationPrefixWorkCenter || ''} readOnly />
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">Working Days (JSON)</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('workingDays')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <textarea
                        className="border rounded px-3 py-2 w-full bg-slate-50 text-xs"
                        rows={3}
                        value={masterConfig.workingDays}
                        readOnly
                      />
                      <div className="flex-1" />
                    </div>
                  </div>
                </div>
                )}

                {configSubTab === 'fifo' && (
                <div className="bg-white rounded-xl border p-4">
                  <div className="text-sm font-semibold mb-3">FIFO Method</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs items-stretch">
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">FIFO Raw Material</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('raw')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <select className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.raw} disabled>
                        {fifoMethodOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">FIFO Indirect Material</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('indirect')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <select className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.indirect} disabled>
                        {fifoMethodOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">FIFO Consumable</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('consumable')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <select className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.consumable} disabled>
                        {fifoMethodOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      <div className="flex-1" />
                    </div>
                    <div className="border rounded p-3 space-y-2 flex flex-col h-full">
                      <div className="flex items-center justify-between">
                        <div className="font-semibold text-slate-700">FIFO Subcon</div>
                        {allowMasterEdit && (
                          <button type="button" onClick={() => openConfigModal('subcon')} className="text-indigo-600" title="Edit"><Edit size={14} /></button>
                        )}
                      </div>
                      <select className="border rounded px-3 py-2 w-full bg-slate-50" value={masterConfig.subcon} disabled>
                        {fifoMethodOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                      <div className="flex-1" />
                    </div>
                  </div>
                </div>
                )}

                {configModalKey && activeConfigModal && (
                  <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
                    onClick={closeConfigModal}
                  >
                    <div
                      className="bg-white rounded-xl border shadow-xl w-full max-w-lg p-4"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="text-sm font-semibold text-slate-900">{activeConfigModal.label}</div>
                        <button type="button" onClick={closeConfigModal} className="text-slate-500 hover:text-slate-700">
                          <XIcon size={16} />
                        </button>
                      </div>
                      {activeConfigModal.type === 'text' && (
                        <input
                          className="border rounded px-3 py-2 w-full text-sm"
                          value={typeof configModalValue === 'string' ? configModalValue : ''}
                          onChange={(event) => setConfigModalValue(event.target.value)}
                        />
                      )}
                      {activeConfigModal.type === 'textarea' && (
                        <textarea
                          className="border rounded px-3 py-2 w-full text-sm font-mono"
                          rows={6}
                          value={typeof configModalValue === 'string' ? configModalValue : ''}
                          onChange={(event) => setConfigModalValue(event.target.value)}
                        />
                      )}
                      {activeConfigModal.type === 'select' && (
                        <select
                          className="border rounded px-3 py-2 w-full text-sm"
                          value={String(configModalValue || '')}
                          onChange={(event) => setConfigModalValue(event.target.value)}
                        >
                          {activeConfigModal.options.map((option) => (
                            <option key={option} value={option}>{option}</option>
                          ))}
                        </select>
                      )}
                      {activeConfigModal.type === 'tags' && (
                        <div className="border rounded px-2 py-2 w-full text-sm flex flex-wrap gap-2 items-center">
                          {(Array.isArray(configModalValue) ? configModalValue : []).map((value) => (
                            <span key={value} className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 px-2 py-1 rounded-full text-[11px]">
                              {value}
                              <button
                                type="button"
                                className="text-slate-500 hover:text-slate-700"
                                onClick={() => {
                                  const next = (Array.isArray(configModalValue) ? configModalValue : []).filter((item) => item !== value);
                                  setConfigModalValue(next);
                                }}
                              >
                                <XIcon size={12} />
                              </button>
                            </span>
                          ))}
                          <input
                            className="flex-1 min-w-[120px] outline-none py-1 text-sm"
                            placeholder="Ketik lalu Enter"
                            value={configModalDraft}
                            onChange={(event) => setConfigModalDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' || event.key === ',') {
                                event.preventDefault();
                                const trimmed = configModalDraft.trim();
                                if (!trimmed) return;
                                const current = Array.isArray(configModalValue) ? configModalValue : [];
                                if (!current.includes(trimmed)) {
                                  setConfigModalValue([...current, trimmed]);
                                }
                                setConfigModalDraft('');
                              } else if (event.key === 'Backspace' && !configModalDraft) {
                                const current = Array.isArray(configModalValue) ? configModalValue : [];
                                if (current.length > 0) {
                                  setConfigModalValue(current.slice(0, -1));
                                }
                              }
                            }}
                            onBlur={() => {
                              const trimmed = configModalDraft.trim();
                              if (!trimmed) return;
                              const current = Array.isArray(configModalValue) ? configModalValue : [];
                              if (!current.includes(trimmed)) {
                                setConfigModalValue([...current, trimmed]);
                              }
                              setConfigModalDraft('');
                            }}
                          />
                        </div>
                      )}
                      {activeConfigModal.helper && activeConfigModal.type === 'text' && (
                        <div className="flex flex-wrap gap-2 mt-3">
                          {activeConfigModal.helper.map((token) => (
                            <button
                              key={token}
                              type="button"
                              className="px-2 py-1 text-[10px] border rounded text-slate-600 hover:text-slate-800 hover:border-slate-300"
                              onClick={() => appendConfigToken(token)}
                            >
                              {token}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex justify-end gap-2 mt-4 text-xs">
                        <button type="button" onClick={closeConfigModal} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                          <XIcon size={14} />
                          <span>Batal</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!configModalKey) return;
                            if (configModalKey === 'qcStatus' || configModalKey === 'dnStatusFlow') {
                              await handleSaveConfig({
                                [configModalKey]: Array.isArray(configModalValue) ? configModalValue.join(',') : '',
                              });
                            } else {
                              await handleSaveConfig({
                                [configModalKey]: String(configModalValue ?? ''),
                              });
                            }
                            closeConfigModal();
                          }}
                          className="px-3 py-1.5 rounded bg-slate-900 text-white inline-flex items-center gap-1"
                        >
                          <Save size={14} />
                          <span>Simpan</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              )}

              {itemBulkOpen && allowItemEdit && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={() => setItemBulkOpen(false)}>
                  <div className="bg-white rounded-xl border shadow-xl w-full max-w-md p-4" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-sm font-semibold text-slate-900">Bulk Action</div>
                      <button type="button" onClick={() => setItemBulkOpen(false)} className="text-slate-500 hover:text-slate-700">
                        <XIcon size={16} />
                      </button>
                    </div>
                      <div className="space-y-3 text-xs">
                        <div>
                          <div className="font-semibold text-slate-600 mb-1">Update Category</div>
                          <select
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkCategory}
                            onChange={(e) => setItemBulkCategory(e.target.value)}
                          >
                            <option value="">Pilih Category</option>
                            {masterCategories.length > 0 ? masterCategories.map((category) => (
                              <option key={category.code} value={category.code}>{category.code} - {category.name}</option>
                            )) : masterCategoryOptions.map((category) => (
                              <option key={category} value={category}>{category}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-600 mb-1">Update Type Pack</div>
                          <select
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkTypePack}
                            onChange={(e) => setItemBulkTypePack(e.target.value)}
                          >
                            <option value="">Pilih Type Pack</option>
                            {masterPackings.map((packing) => (
                              <option key={packing.code} value={packing.code}>{packing.code} - {packing.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-600 mb-1">Update Supplier</div>
                          <select
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkSupplier}
                            onChange={(e) => setItemBulkSupplier(e.target.value)}
                          >
                            <option value="">Pilih Supplier</option>
                            {masterVendors.map((vendor) => (
                              <option key={vendor.id} value={vendor.id}>{vendor.id} - {vendor.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-600 mb-1">Update Customer</div>
                          <select
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkCustomer}
                            onChange={(e) => setItemBulkCustomer(e.target.value)}
                          >
                            <option value="">Pilih Customer</option>
                            {masterCustomers.map((customer) => (
                              <option key={customer.id} value={customer.id}>{customer.id} - {customer.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <div className="font-semibold text-slate-600 mb-1">Update Shelf Life (hari)</div>
                          <input
                            type="number"
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkShelfLife}
                            onChange={(e) => setItemBulkShelfLife(e.target.value)}
                          />
                        </div>
                        <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-3 space-y-2">
                          <div className="flex items-center gap-2 font-semibold text-slate-700">
                            <Route size={14} className="text-indigo-600" />
                            <span>Bulk Routing Process</span>
                          </div>
                          <select
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkRoutingTemplateCode}
                            onChange={(e) => setItemBulkRoutingTemplateCode(e.target.value)}
                          >
                            <option value="">Pilih template item routing</option>
                            {routingTemplateItems.map((item) => (
                              <option key={item.code} value={item.code}>
                                {item.code} - {item.name}
                              </option>
                            ))}
                          </select>
                          <select
                            className="border rounded px-3 py-2 w-full"
                            value={itemBulkRoutingMode}
                            onChange={(e) => setItemBulkRoutingMode(e.target.value)}
                          >
                            <option value="merge">Merge / Fill Empty Only</option>
                            <option value="replace">Replace Existing</option>
                          </select>
                          <div className="text-[11px] text-slate-500 leading-relaxed">
                            Template akan menyalin process_flow, process_routing, line, location, lead time, dan cycle time ke item terpilih.
                          </div>
                        </div>
                      </div>
                    <div className="flex justify-end gap-2 mt-4 text-xs">
                      <button type="button" onClick={() => setItemBulkOpen(false)} className="px-3 py-1.5 rounded border inline-flex items-center gap-1">
                        <XIcon size={14} />
                        <span>Batal</span>
                      </button>
                        <button
                          type="button"
                          disabled={itemBulkSaving}
                          onClick={async () => {
                            if (selectedItemCodes.length === 0) {
                              showToastMessage('Tidak ada item terpilih.');
                              return;
                            }
                            const updates = {};
                            if (itemBulkCategory) updates.type = itemBulkCategory;
                            if (itemBulkTypePack) updates.typePack = itemBulkTypePack;
                            if (itemBulkSupplier) updates.vendorId = itemBulkSupplier;
                            if (itemBulkCustomer) updates.customerId = itemBulkCustomer;
                            if (itemBulkShelfLife !== '') updates.shelfLifeDays = itemBulkShelfLife;
                            if (Object.keys(updates).length === 0) {
                              showToastMessage('Pilih minimal satu field untuk diupdate.');
                              return;
                            }
                            setItemBulkSaving(true);
                            try {
                              await apiFetch('/api/master/items/bulk-update', {
                                method: 'PUT',
                                body: JSON.stringify({ itemCodes: selectedItemCodes, updates }),
                              });
                              showToastMessage('Bulk update berhasil.');
                              setItemBulkOpen(false);
                              setItemBulkCategory('');
                              setItemBulkTypePack('');
                              setItemBulkSupplier('');
                              setItemBulkCustomer('');
                              setItemBulkShelfLife('');
                              setSelectedItemCodes([]);
                              await fetchMasterReferences();
                            } catch (error) {
                              showToastMessage(`Bulk update gagal: ${error.message || 'Unknown error'}`);
                            } finally {
                              setItemBulkSaving(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded bg-slate-900 text-white disabled:opacity-70 inline-flex items-center gap-1"
                        >
                          <Save size={14} />
                          <span>{itemBulkSaving ? 'Menyimpan...' : 'Simpan'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={itemBulkRoutingSaving}
                          onClick={async () => {
                            if (selectedItemCodes.length === 0) {
                              showToastMessage('Tidak ada item terpilih.');
                              return;
                            }
                            if (!itemBulkRoutingTemplateCode) {
                              showToastMessage('Pilih template routing terlebih dahulu.');
                              return;
                            }
                            setItemBulkRoutingSaving(true);
                            try {
                              await apiFetch('/api/master/items/bulk-routing', {
                                method: 'PUT',
                                body: JSON.stringify({
                                  itemCodes: selectedItemCodes,
                                  templateCode: itemBulkRoutingTemplateCode,
                                  mode: itemBulkRoutingMode,
                                }),
                              });
                              showToastMessage('Routing massal berhasil diperbarui.');
                              setItemBulkRoutingTemplateCode('');
                              setItemBulkRoutingMode('merge');
                              setItemBulkOpen(false);
                              setSelectedItemCodes([]);
                              await fetchMasterReferences();
                            } catch (error) {
                              showToastMessage(`Routing massal gagal: ${error.message || 'Unknown error'}`);
                            } finally {
                              setItemBulkRoutingSaving(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded bg-indigo-600 text-white disabled:opacity-70 inline-flex items-center gap-1"
                        >
                          <Route size={14} />
                          <span>{itemBulkRoutingSaving ? 'Memperbarui...' : 'Apply Routing'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
            </div>
            )}
      <IdentificationLabelModal
        label={identificationLabel}
        onClose={() => setIdentificationLabel(null)}
      />
    </>
  );
};

export default TabMasterRef;
