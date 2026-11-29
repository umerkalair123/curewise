import {
  BANGLADESH_DATASET_SOURCE,
  buildMedicineSearchPrefixes,
  cleanUniqueArray,
  cleanValue,
  createMedicineCompositionKey,
  createMedicineDisplayKey,
  MEDICINE_DATASET_SOURCE,
  normalizeGenericName,
  normalizeMedicineName,
  normalizeStrength,
  PAKISTAN_DATASET_SOURCE,
  parseDosageForm,
  parseStrengthText,
} from "./medicineNormalization.js";

function arrayFromNumberedColumns(row, prefix, count) {
  return cleanUniqueArray(
    Array.from({ length: count }, (_, index) => row[`${prefix}${index}`]),
  );
}

function parsePrice(value) {
  const cleaned = cleanValue(value).replace(/,/g, "");
  if (!cleaned) {
    return null;
  }
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Transforms one main CSV row without fabricating unavailable medical fields. */
export function transformMedicineRow(row) {
  const name = cleanValue(row.name);
  if (!name) {
    return null;
  }
  const datasetId = cleanValue(row.id);
  const strengthText = parseStrengthText(name) || null;

  return {
    datasetId: datasetId ? Number(datasetId) || datasetId : null,
    name,
    normalizedName: normalizeMedicineName(name),
    strengthText,
    normalizedStrength: strengthText ? normalizeStrength(strengthText) : null,
    dosageForm: parseDosageForm(name) || null,
    substitutes: arrayFromNumberedColumns(row, "substitute", 5),
    uses: arrayFromNumberedColumns(row, "use", 5),
    sideEffects: arrayFromNumberedColumns(row, "sideEffect", 42),
    chemicalClass: cleanValue(row["Chemical Class"]) || null,
    habitForming: cleanValue(row["Habit Forming"]) || null,
    therapeuticClass: cleanValue(row["Therapeutic Class"]) || null,
    actionClass: cleanValue(row["Action Class"]) || null,
    source: MEDICINE_DATASET_SOURCE,
    compositionKey: createMedicineCompositionKey({
      name,
      normalizedName: normalizeMedicineName(name),
      strengthText,
      dosageForm: parseDosageForm(name) || null,
    }),
    canonicalProductKey: createMedicineDisplayKey({
      name,
      normalizedName: normalizeMedicineName(name),
      strengthText,
      dosageForm: parseDosageForm(name) || null,
    }),
  };
}

/** Maps Bangladesh price rows while preserving their independent market record. */
export function transformBangladeshMedicineRow(row, currency = "BDT") {
  const name = cleanValue(row.medicine_name);
  if (!name) {
    return null;
  }
  const genericName = cleanValue(row.generic_name) || null;
  const strengthText =
    parseStrengthText(row.strength) || parseStrengthText(row.slug) || null;

  return {
    name,
    normalizedName: normalizeMedicineName(name),
    genericName,
    normalizedGenericName: genericName
      ? normalizeGenericName(genericName)
      : null,
    strengthText,
    normalizedStrength: strengthText ? normalizeStrength(strengthText) : null,
    dosageForm:
      parseDosageForm(row.category_name, row.medicine_name, row.slug) || null,
    categoryName: cleanValue(row.category_name) || null,
    manufacturerName: cleanValue(row.manufacturer_name) || null,
    unit: cleanValue(row.unit) || null,
    unitSize: cleanValue(row.unit_size) || null,
    price: parsePrice(row.price),
    priceCountry: "Bangladesh",
    priceCurrency: currency,
    market: "Bangladesh",
    source: BANGLADESH_DATASET_SOURCE,
    sourceSlug: cleanValue(row.slug) || null,
    compositionKey: createMedicineCompositionKey({
      name,
      normalizedName: normalizeMedicineName(name),
      genericName,
      normalizedGenericName: genericName
        ? normalizeGenericName(genericName)
        : null,
      strengthText,
      dosageForm:
        parseDosageForm(row.category_name, row.medicine_name, row.slug) || null,
    }),
    canonicalProductKey: createMedicineDisplayKey({
      name,
      normalizedName: normalizeMedicineName(name),
      genericName,
      normalizedGenericName: genericName
        ? normalizeGenericName(genericName)
        : null,
      strengthText,
      dosageForm:
        parseDosageForm(row.category_name, row.medicine_name, row.slug) || null,
    }),
  };
}

/** Preserves the nested Pakistan source record and adds normalized search fields. */
export function transformPakistanMedicineRecord(record) {
  const id = cleanValue(record?.id);
  const brandName = cleanValue(record?.brandName);
  if (!id || !brandName) {
    return null;
  }
  const normalizedName =
    cleanValue(record.normalizedName) || normalizeMedicineName(brandName);
  const genericName = cleanValue(record.genericName) || null;
  const ingredientNames = Array.isArray(record.ingredients)
    ? record.ingredients
        .map((ingredient) => cleanValue(ingredient?.name))
        .filter(Boolean)
    : [];
  const therapeuticClass = cleanValue(record.therapeuticClass) || null;
  const generatedSearchTokens = buildMedicineSearchPrefixes([
    brandName,
    normalizedName,
    genericName,
    therapeuticClass,
    ...ingredientNames,
  ]);

  return {
    ...record,
    name: brandName,
    normalizedName,
    normalizedBrandName: normalizeMedicineName(brandName),
    normalizedGenericName: genericName
      ? normalizeGenericName(genericName)
      : null,
    normalizedTherapeuticClass: therapeuticClass
      ? normalizeMedicineName(therapeuticClass)
      : null,
    ingredientNames,
    normalizedIngredientNames: ingredientNames.map(normalizeMedicineName),
    searchPrefixes: generatedSearchTokens,
    searchTokens: cleanUniqueArray([
      ...(Array.isArray(record.searchTokens) ? record.searchTokens : []),
      ...generatedSearchTokens,
    ]),
    manufacturerName: cleanValue(record.manufacturer) || null,
    strengthText: cleanValue(record.strength) || null,
    compositionKey: createMedicineCompositionKey(record),
    canonicalProductKey: createMedicineDisplayKey(record),
    market: "Pakistan",
    source: PAKISTAN_DATASET_SOURCE,
  };
}
