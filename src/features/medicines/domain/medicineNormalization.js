export const MEDICINE_DATASET_SOURCE = "medicine_dataset_csv";
export const BANGLADESH_DATASET_SOURCE = "bangladesh_medicine_price_dataset";
export const PAKISTAN_DATASET_SOURCE = "pakistan_medicines_complete_json";
export {
  compareMedicineQuality,
  createMedicineCompositionKey,
  createMedicineDisplayKey,
  deduplicateMedicines,
  isExactCompositionMatch,
  isSameMedicine,
  normalizeMedicineText,
} from "../../../utils/medicineIdentity.ts";
import { createMedicineDisplayKey } from "../../../utils/medicineIdentity.ts";

const dosageForms = [
  "chewable tablet",
  "oral suspension",
  "soft gelatin capsule",
  "tablet",
  "capsule",
  "syrup",
  "suspension",
  "injection",
  "cream",
  "ointment",
  "gel",
  "drops",
  "drop",
  "spray",
  "infusion",
  "sachet",
  "solution",
  "powder",
  "lotion",
  "inhaler",
];

const dosageFormLabels = {
  "chewable tablet": "Chewable tablet",
  drop: "Drops",
  drops: "Drops",
  "oral suspension": "Oral suspension",
  "soft gelatin capsule": "Soft gelatin capsule",
};

/**
 * Produces the lowercase, whitespace-stable value stored for prefix searches.
 * Punctuation used in strengths and combination medicines is preserved.
 */
export function normalizeMedicineName(value = "") {
  return value
    .toString()
    .toLowerCase()
    .replace(/[()[\]{}]/g, " ")
    .replace(/[^a-z0-9%./+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeGenericName(value = "") {
  return normalizeMedicineName(value)
    .replace(/\s*\+\s*/g, " + ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Groups records by medicine identity, regardless of source or manufacturer. */
export function getMedicineIdentityKey(medicine) {
  return createMedicineDisplayKey(medicine);
}

/** Builds prefix tokens used for Pakistan brand, generic, and ingredient search. */
export function buildMedicineSearchPrefixes(values = [], minimumLength = 2) {
  const prefixes = new Set();

  values.filter(Boolean).forEach((value) => {
    const normalized = normalizeMedicineName(value);
    const searchableValues = [normalized, ...normalized.split(" ")].filter(
      (candidate) => candidate.length >= minimumLength,
    );

    searchableValues.forEach((candidate) => {
      for (
        let length = minimumLength;
        length <= candidate.length;
        length += 1
      ) {
        prefixes.add(candidate.slice(0, length));
      }
    });
  });

  return [...prefixes].sort();
}

export function normalizeStrength(value = "") {
  return parseStrengthText(value)
    .toLowerCase()
    .replace(/\s+/g, "")
    .replace(/gm/g, "g")
    .trim();
}

/** Parses dosage form only when a known form is explicitly present. */
export function parseDosageForm(...values) {
  const normalized = normalizeMedicineName(values.filter(Boolean).join(" "));
  const found = dosageForms.find((form) =>
    new RegExp(`(^|\\s)${form.replace(/\s+/g, "\\s+")}(\\s|$)`, "i").test(
      normalized,
    ),
  );

  return found
    ? dosageFormLabels[found] || found.charAt(0).toUpperCase() + found.slice(1)
    : "";
}

/** Parses explicit medicine-strength patterns without treating product IDs as doses. */
export function parseStrengthText(value = "") {
  const text = value.toString();
  const unit = "(?:mg|mcg|g|gm|kg|ml|l|iu|units?)";
  const number = "\\d+(?:\\.\\d+)?";
  const strengthPart = `${number}\\s*${unit}`;
  const patterns = [
    new RegExp(`\\b${strengthPart}\\s*\\/\\s*${number}\\s*${unit}\\b`, "i"),
    new RegExp(`\\b${strengthPart}\\s*\\/\\s*${unit}\\b`, "i"),
    new RegExp(`\\b${strengthPart}(?:\\s*\\+\\s*${strengthPart})+\\b`, "i"),
    new RegExp(`\\b${number}\\s*%(?=\\s|$)`, "i"),
    new RegExp(`\\b${strengthPart}\\b`, "i"),
  ];
  const match = patterns.map((pattern) => text.match(pattern)).find(Boolean);
  return match ? match[0].replace(/\s+/g, " ").trim() : "";
}

export function cleanValue(value) {
  const cleaned = value?.toString().trim();
  return !cleaned || cleaned.toLowerCase() === "na" ? "" : cleaned;
}

export function cleanUniqueArray(values) {
  const seen = new Set();
  return values
    .map(cleanValue)
    .filter(Boolean)
    .filter((value) => {
      const normalized = normalizeMedicineName(value);
      if (!normalized || seen.has(normalized)) {
        return false;
      }
      seen.add(normalized);
      return true;
    });
}

/** Stable IDs make repeated merge imports idempotent and prevent duplicates. */
export function getMedicineDocumentId(row) {
  const datasetId = cleanValue(row.id);
  if (datasetId) {
    return `dataset_${datasetId}`;
  }
  const normalizedName = normalizeMedicineName(row.name);
  return normalizedName
    ? `name_${normalizedName.replace(/[^a-z0-9]+/g, "_")}`
    : "";
}

export function getBangladeshMedicineDocumentId(row) {
  const slug = cleanValue(row.slug);
  if (slug) {
    return `bd_${slug.replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
  }
  const normalizedName = normalizeMedicineName(row.medicine_name);
  return normalizedName
    ? `bd_${normalizedName.replace(/[^a-z0-9]+/g, "_")}`
    : "";
}

export function getPakistanMedicineDocumentId(record) {
  return cleanValue(record?.id);
}
