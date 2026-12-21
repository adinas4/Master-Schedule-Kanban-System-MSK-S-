export const isMaterialSpecificationCategory = (value, categories) => {
  const raw = String(value || '').trim();
  const matched = (categories || []).find((category) => (
    String(category.code || '').trim().toLowerCase() === raw.toLowerCase()
    || String(category.name || '').trim().toLowerCase() === raw.toLowerCase()
  ));
  return [raw, matched?.code, matched?.name].some((candidate) => {
    const compact = String(candidate || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '');
    return ['rm', 'raw', 'rawmaterial', 'indirect', 'indirectmaterial', 'im', 'ssp', 'issp', 'suppliedsupplypart', 'indirectssp', 'customersuppliedmaterial'].includes(compact);
  });
};

export const normalizeMaterialForm = (value) => {
  const normalized = String(value || '').trim().toLowerCase();
  return ['plate', 'coil', 'pipe', 'wire'].includes(normalized) ? normalized : '';
};

export const formatMaterialSpecification = (item, categories) => {
  if (!isMaterialSpecificationCategory(item?.type, categories)) return '';
  const materialForm = item?.material_form || item?.materialForm;
  const form = normalizeMaterialForm(materialForm);
  const dimensions = [];
  const width = item?.width_mm ?? item?.widthMm;
  const thickness = item?.thickness_mm ?? item?.thicknessMm;
  const length = item?.length_mm ?? item?.lengthMm;
  const diameter = item?.diameter_mm ?? item?.diameterMm;
  if (['plate', 'coil'].includes(form) && width != null && width !== '') dimensions.push(`W${width}`);
  if (['plate', 'coil', 'pipe'].includes(form) && thickness != null && thickness !== '') dimensions.push(`t${thickness}`);
  if (['pipe', 'wire'].includes(form) && length != null && length !== '') dimensions.push(`L${length}`);
  if (['pipe', 'wire'].includes(form) && diameter != null && diameter !== '') dimensions.push(`Ø${diameter}`);
  return [
    materialForm,
    item?.grade,
    dimensions.length ? `${dimensions.join(' × ')} mm` : '',
  ].map((part) => String(part || '').trim()).filter(Boolean).join(' · ');
};
