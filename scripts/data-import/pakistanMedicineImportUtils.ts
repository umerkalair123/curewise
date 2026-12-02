import type { PakistanMedicine } from "../../src/types/pakistanMedicine.js";
import {
  createMedicineCompositionKey,
  createMedicineDisplayKey,
} from "../../src/utils/medicineIdentity.js";

export const PAKISTAN_MEDICINE_SOURCE = "pakistan_medicines_complete_json";

export function normalizeSearchText(value: unknown): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[()[\]{}]/g, " ")
    .replace(/[^a-z0-9%./+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function validatePakistanMedicine(
  medicine: unknown,
): medicine is PakistanMedicine {
  if (!medicine || typeof medicine !== "object") return false;
  const record = medicine as Partial<PakistanMedicine>;
  return Boolean(
    typeof record.id === "string" &&
    record.id.trim() &&
    typeof record.brandName === "string" &&
    record.brandName.trim() &&
    typeof record.normalizedName === "string" &&
    record.normalizedName.trim() &&
    typeof record.genericName === "string" &&
    Array.isArray(record.ingredients) &&
    record.ingredients.every(
      (ingredient) =>
        ingredient &&
        typeof ingredient.name === "string" &&
        ingredient.name.trim() &&
        typeof ingredient.amount === "number" &&
        Number.isFinite(ingredient.amount) &&
        typeof ingredient.unit === "string" &&
        ingredient.unit.trim(),
    ) &&
    Array.isArray(record.uses) &&
    Array.isArray(record.sideEffects) &&
    Array.isArray(record.alternatives) &&
    Array.isArray(record.alternativeMedicineIds) &&
    typeof record.isSynthetic === "boolean" &&
    typeof record.isActive === "boolean" &&
    typeof record.datasetSequence === "number",
  );
}

function addSearchValue(tokens: Set<string>, value: unknown): void {
  const normalized = normalizeSearchText(value);
  if (!normalized) return;

  const candidates = new Set([normalized, ...normalized.split(" ")]);
  for (const candidate of candidates) {
    if (candidate.length < 2) continue;
    tokens.add(candidate);
    for (let length = 2; length <= candidate.length; length += 1) {
      tokens.add(candidate.slice(0, length));
    }
  }
}

export function buildPakistanMedicineSearchTokens(
  medicine: PakistanMedicine,
): string[] {
  const tokens = new Set<string>();
  medicine.searchTokens.forEach((value) => addSearchValue(tokens, value));
  [
    medicine.brandName,
    medicine.normalizedName,
    medicine.genericName,
    medicine.therapeuticClass,
    ...medicine.ingredients.map((ingredient) => ingredient.name),
  ].forEach((value) => addSearchValue(tokens, value));
  return [...tokens].sort();
}

export function removeUndefinedValues<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => removeUndefinedValues(item)) as T;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, removeUndefinedValues(item)]),
    ) as T;
  }
  return value;
}

export function preparePakistanMedicineDocument(
  medicine: PakistanMedicine,
): Record<string, unknown> {
  const ingredientNames = medicine.ingredients.map(({ name }) => name);
  return removeUndefinedValues({
    ...medicine,
    name: medicine.brandName.trim(),
    normalizedName:
      normalizeSearchText(medicine.normalizedName) ||
      normalizeSearchText(medicine.brandName),
    normalizedBrandName: normalizeSearchText(medicine.brandName),
    normalizedGenericName: normalizeSearchText(medicine.genericName),
    normalizedTherapeuticClass: normalizeSearchText(medicine.therapeuticClass),
    normalizedIngredientNames: ingredientNames.map(normalizeSearchText),
    ingredientNames,
    searchTokens: buildPakistanMedicineSearchTokens(medicine),
    manufacturerName: medicine.manufacturer,
    strengthText: medicine.strength,
    compositionKey: createMedicineCompositionKey(medicine),
    canonicalProductKey: createMedicineDisplayKey(medicine),
    market: "Pakistan",
    source: PAKISTAN_MEDICINE_SOURCE,
  });
}
