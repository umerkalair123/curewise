export type MedicineIngredient = {
  name?: unknown;
  amount?: unknown;
  unit?: unknown;
};

export type MedicineLike = {
  id?: unknown;
  brandName?: unknown;
  normalizedBrandName?: unknown;
  name?: unknown;
  normalizedName?: unknown;
  genericName?: unknown;
  normalizedGenericName?: unknown;
  strength?: unknown;
  strengthText?: unknown;
  normalizedStrength?: unknown;
  dosageForm?: unknown;
  administrationRoute?: unknown;
  ingredients?: unknown;
  ingredientNames?: unknown;
  ingredientMatchKey?: unknown;
  manufacturer?: unknown;
  manufacturerName?: unknown;
  recordType?: unknown;
  isSynthetic?: unknown;
  [key: string]: unknown;
};

const MISSING_VALUES = new Set(["", "na", "n/a", "not available", "unknown"]);
const SYNTHETIC_VARIANT_PATTERN = /^(?:cw\s+test\s+)?(.+?)\s+v\d+$/i;
const SYNTHETIC_MANUFACTURER_PATTERN =
  /^curewise\s+synthetic\s+manufacturer(?:\s+\d+)?$/i;

function asText(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

/** Normalizes punctuation, units, whitespace, and casing for identity comparisons. */
export function normalizeMedicineText(value: unknown): string {
  let text = asText(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2010-\u2015-]/g, " ")
    .replace(/\s*\/\s*/g, " /")
    .replace(/\s*\+\s*/g, " + ")
    .replace(/[()[\]{}.,:;!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  text = text
    .replace(/(\d+(?:\.\d+)?)\s+(mcg|mg|gm|g|kg|ml|l|iu|units?)\b/g, "$1$2")
    .replace(/\s+\/\s*/g, "/")
    .replace(/\s*\+\s*/g, "+")
    .replace(/\s+/g, " ")
    .trim();

  return text;
}

function normalizeIngredientPart(value: unknown): string {
  return normalizeMedicineText(value);
}

function getIngredients(medicine: MedicineLike): MedicineIngredient[] {
  if (Array.isArray(medicine?.ingredients)) {
    return medicine.ingredients.filter(
      (ingredient): ingredient is MedicineIngredient =>
        Boolean(ingredient) && typeof ingredient === "object",
    );
  }

  if (Array.isArray(medicine?.ingredientNames)) {
    return medicine.ingredientNames.map((name) => ({ name }));
  }

  return [];
}

function getBrandName(medicine: MedicineLike): string {
  const raw =
    medicine?.normalizedBrandName ||
    medicine?.brandName ||
    medicine?.normalizedName ||
    medicine?.name;
  const normalized = normalizeMedicineText(raw);
  const syntheticMatch = normalized.match(SYNTHETIC_VARIANT_PATTERN);
  return syntheticMatch
    ? syntheticMatch[1].replace(/^cw\s+test\s+/, "")
    : normalized.replace(/^cw\s+test\s+/, "");
}

function getIngredientSignature(medicine: MedicineLike): string[] {
  return getIngredients(medicine)
    .map((ingredient) => {
      const name = normalizeIngredientPart(ingredient.name);
      const amount = normalizeIngredientPart(ingredient.amount);
      const unit = normalizeIngredientPart(ingredient.unit);
      if (!name) return "";
      return [name, amount, unit].join(":");
    })
    .filter(Boolean)
    .sort();
}

function getStrength(medicine: MedicineLike): string {
  return normalizeMedicineText(
    medicine?.normalizedStrength ||
      medicine?.strengthText ||
      medicine?.strength,
  );
}

/** Returns the exact ingredient/strength/form/route identity used for matching. */
export function createMedicineCompositionKey(medicine: MedicineLike): string {
  const ingredients = getIngredientSignature(medicine);
  const strength = getStrength(medicine);
  const dosageForm = normalizeMedicineText(medicine?.dosageForm);
  const route = normalizeMedicineText(medicine?.administrationRoute);

  if (
    !ingredients.length &&
    !normalizeMedicineText(medicine?.ingredientMatchKey)
  ) {
    return "";
  }

  return [
    ingredients.length
      ? ingredients.join("+")
      : normalizeMedicineText(medicine?.ingredientMatchKey),
    strength,
    dosageForm,
    route,
  ].join("|");
}

/** Returns a stable visible-product key. Manufacturer is intentionally excluded. */
export function createMedicineDisplayKey(medicine: MedicineLike): string {
  const brand = getBrandName(medicine);
  const composition = createMedicineCompositionKey(medicine);
  const fallback = normalizeMedicineText(
    medicine?.normalizedName || medicine?.name,
  );
  return [brand || fallback, composition].join("|");
}

export function isSameMedicine(a: MedicineLike, b: MedicineLike): boolean {
  const left = createMedicineDisplayKey(a);
  const right = createMedicineDisplayKey(b);
  return Boolean(left && right && left === right);
}

export function isExactCompositionMatch(
  a: MedicineLike,
  b: MedicineLike,
): boolean {
  const left = createMedicineCompositionKey(a);
  const right = createMedicineCompositionKey(b);
  return Boolean(left && right && left === right);
}

function hasRealBrandName(medicine: MedicineLike): boolean {
  const brand = normalizeMedicineText(
    medicine?.brandName || medicine?.normalizedBrandName || medicine?.name,
  );
  return Boolean(
    brand && !brand.startsWith("cw test ") && !/\bv\d+$/i.test(brand),
  );
}

function hasValidManufacturer(medicine: MedicineLike): boolean {
  const manufacturer = normalizeMedicineText(
    medicine?.manufacturer || medicine?.manufacturerName,
  );
  return Boolean(
    manufacturer &&
    !MISSING_VALUES.has(manufacturer) &&
    !SYNTHETIC_MANUFACTURER_PATTERN.test(manufacturer),
  );
}

function completenessScore(medicine: MedicineLike): number {
  const arrayFields = ["ingredients", "uses", "sideEffects", "alternatives"];
  const scalarFields = [
    "brandName",
    "genericName",
    "manufacturer",
    "strength",
    "dosageForm",
    "administrationRoute",
    "precautions",
    "contraindications",
    "interactionWarning",
    "pregnancyWarning",
    "prescriptionRequired",
  ];
  return (
    arrayFields.reduce(
      (score, field) =>
        score +
        (Array.isArray(medicine[field]) && medicine[field].length ? 1 : 0),
      0,
    ) +
    scalarFields.reduce(
      (score, field) =>
        score + (normalizeMedicineText(medicine[field]) ? 1 : 0),
      0,
    )
  );
}

/** Returns true when candidate should replace current during duplicate resolution. */
export function compareMedicineQuality(
  candidate: MedicineLike,
  current: MedicineLike,
): number {
  const candidateRank = [
    candidate.isSynthetic === false ? 0 : 1,
    candidate.recordType === "development_seed" ? 0 : 1,
    hasRealBrandName(candidate) ? 0 : 1,
    hasValidManufacturer(candidate) ? 0 : 1,
    -completenessScore(candidate),
    normalizeMedicineText(candidate.id),
  ];
  const currentRank = [
    current.isSynthetic === false ? 0 : 1,
    current.recordType === "development_seed" ? 0 : 1,
    hasRealBrandName(current) ? 0 : 1,
    hasValidManufacturer(current) ? 0 : 1,
    -completenessScore(current),
    normalizeMedicineText(current.id),
  ];

  for (let index = 0; index < candidateRank.length; index += 1) {
    if (candidateRank[index] < currentRank[index]) return -1;
    if (candidateRank[index] > currentRank[index]) return 1;
  }
  return 0;
}

export function deduplicateMedicines<T extends MedicineLike>(
  medicines: T[],
): T[] {
  const unique = new Map<string, T>();
  medicines.forEach((medicine) => {
    const key =
      createMedicineDisplayKey(medicine) || `id:${asText(medicine.id)}`;
    const current = unique.get(key);
    if (!current || compareMedicineQuality(medicine, current) < 0) {
      unique.set(key, medicine);
    }
  });
  return [...unique.values()];
}
