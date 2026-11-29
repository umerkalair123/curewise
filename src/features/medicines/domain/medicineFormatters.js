import { normalizeMedicineName } from "./medicineNormalization.js";

export const DISPLAY_NOT_AVAILABLE = "Not available";
export const NOT_AVAILABLE = DISPLAY_NOT_AVAILABLE;

const preservedAbbreviations = new Set([
  "CV",
  "DS",
  "ER",
  "HCL",
  "IM",
  "IV",
  "MR",
  "OD",
  "ORS",
  "SR",
  "XR",
]);

const dosageWords = new Set([
  "ampoule",
  "capsule",
  "cream",
  "drops",
  "gel",
  "inhaler",
  "injection",
  "lotion",
  "ointment",
  "powder",
  "sachet",
  "solution",
  "spray",
  "suppository",
  "suspension",
  "syrup",
  "tablet",
]);

function cleanText(value) {
  return value === null || value === undefined
    ? ""
    : value.toString().replace(/\s+/g, " ").trim();
}

function isMissingText(value) {
  return ["na", "n/a", "not available", "unknown"].includes(
    cleanText(value).toLowerCase(),
  );
}

function normalizeUnit(unit) {
  const normalized = unit.toLowerCase();
  if (normalized === "iu") {
    return "IU";
  }
  if (normalized === "ml") {
    return "mL";
  }
  if (normalized === "l") {
    return "L";
  }
  if (normalized === "gm") {
    return "g";
  }
  return normalized;
}

function normalizeMeasurementSpacing(value) {
  return cleanText(value)
    .replace(
      /(\d+(?:\.\d+)?)\s*(mcg|mg|gm|g|kg|ml|l|iu|units?)(?=\b|\/)/gi,
      (_, amount, unit) => `${amount} ${normalizeUnit(unit)}`,
    )
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*\+\s*/g, " + ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatToken(token) {
  const upper = token.toUpperCase();
  if (preservedAbbreviations.has(upper)) {
    return upper;
  }

  if (/^(mcg|mg|g|kg|ml|l|iu|units?)$/i.test(token)) {
    return normalizeUnit(token);
  }

  return token
    .split("-")
    .map((part) => {
      if (!part || /^\d/.test(part)) {
        return part;
      }
      const partUpper = part.toUpperCase();
      if (preservedAbbreviations.has(partUpper)) {
        return partUpper;
      }
      return `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`;
    })
    .join("-");
}

function shouldApplyTitleCase(value) {
  const lettersOnly = value.replace(/[^a-z]/gi, "");
  return (
    lettersOnly &&
    (lettersOnly === lettersOnly.toUpperCase() ||
      lettersOnly === lettersOnly.toLowerCase())
  );
}

export function formatMedicineName(value) {
  const normalized = normalizeMeasurementSpacing(value);
  if (!normalized) {
    return DISPLAY_NOT_AVAILABLE;
  }

  return normalized
    .split(" ")
    .map((token) => (shouldApplyTitleCase(token) ? formatToken(token) : token))
    .join(" ");
}

export function formatStrength(value) {
  return normalizeMeasurementSpacing(value) || DISPLAY_NOT_AVAILABLE;
}

export function formatDosageForm(value) {
  const cleaned = cleanText(value);
  if (!cleaned) {
    return DISPLAY_NOT_AVAILABLE;
  }

  return cleaned
    .split(" ")
    .map((word) =>
      dosageWords.has(word.toLowerCase()) || shouldApplyTitleCase(word)
        ? formatToken(word)
        : word,
    )
    .join(" ");
}

export function formatClassification(value) {
  const cleaned = cleanText(value);
  if (!cleaned) {
    return DISPLAY_NOT_AVAILABLE;
  }
  return shouldApplyTitleCase(cleaned)
    ? cleaned.split(" ").map(formatToken).join(" ")
    : cleaned;
}

export function formatBoolean(value) {
  if (value === true) {
    return "Yes";
  }
  if (value === false) {
    return "No";
  }

  const normalized = cleanText(value).toLowerCase();
  if (["true", "yes", "y"].includes(normalized)) {
    return "Yes";
  }
  if (["false", "no", "n"].includes(normalized)) {
    return "No";
  }
  return DISPLAY_NOT_AVAILABLE;
}

export function normalizeDisplayArray(values = []) {
  if (!Array.isArray(values)) {
    return [];
  }

  const seen = new Set();
  return values
    .map(cleanText)
    .filter((value) => value && !isMissingText(value))
    .filter((value) => {
      const normalized = normalizeMedicineName(value);
      if (!normalized || seen.has(normalized)) {
        return false;
      }
      seen.add(normalized);
      return true;
    });
}

export function getFormattedMedicineName(medicine) {
  return formatMedicineName(getMedicineDisplayName(medicine));
}

export function getFormattedStrength(medicine) {
  return formatStrength(getMedicineStrength(medicine));
}

export function getFormattedDosageForm(medicine) {
  return formatDosageForm(medicine?.dosageForm);
}

export function getFormattedManufacturer(medicine) {
  const manufacturer = cleanText(getMedicineManufacturer(medicine));
  const isPlaceholder = /^curewise synthetic manufacturer(?:\s+\d+)?$/i.test(
    normalizeMedicineName(manufacturer),
  );
  return manufacturer && !isMissingText(manufacturer) && !isPlaceholder
    ? formatClassification(manufacturer)
    : DISPLAY_NOT_AVAILABLE;
}

export function getFormattedPrice(medicine) {
  return formatMedicinePrice(medicine) || DISPLAY_NOT_AVAILABLE;
}

export function getIngredientNames(medicine) {
  const ingredientNames = normalizeDisplayArray(
    (medicine?.ingredients || []).map((ingredient) =>
      typeof ingredient === "string" ? ingredient : ingredient?.name,
    ),
  );

  if (ingredientNames.length) {
    return ingredientNames;
  }

  return normalizeDisplayArray(medicine?.ingredientNames || []);
}

export function getFormattedActiveIngredients(medicine) {
  return normalizeDisplayArray(getActiveIngredients(medicine)).map(
    formatMedicineName,
  );
}

export function getFormattedGenericName(medicine) {
  const genericName = cleanText(medicine?.genericName);
  return genericName && !isMissingText(genericName)
    ? formatClassification(genericName)
    : DISPLAY_NOT_AVAILABLE;
}

export function getGenericOrIngredient(medicine) {
  const genericName = getFormattedGenericName(medicine);
  if (hasDisplayValue(genericName)) {
    return genericName;
  }

  const ingredients = getFormattedActiveIngredients(medicine);
  return ingredients.length ? ingredients.join(", ") : DISPLAY_NOT_AVAILABLE;
}

export function hasDisplayValue(value) {
  return Boolean(
    value && value !== DISPLAY_NOT_AVAILABLE && !isMissingText(value),
  );
}

export function getMedicineDisplayName(medicine) {
  const value = medicine?.brandName || medicine?.name || "";
  const cleaned = cleanText(value).replace(/^cw\s+test\s+/i, "");
  return (
    (medicine?.isSynthetic ? cleaned.replace(/\s+v\d+$/i, "") : cleaned) ||
    DISPLAY_NOT_AVAILABLE
  );
}

function getMedicineStrength(medicine) {
  return medicine?.strength || medicine?.strengthText || "";
}

function getMedicineManufacturer(medicine) {
  return medicine?.manufacturer || medicine?.manufacturerName || "";
}

function formatIngredient(ingredient) {
  if (typeof ingredient === "string") {
    return ingredient;
  }
  if (!ingredient?.name) {
    return "";
  }
  const amount =
    ingredient.amount === null || ingredient.amount === undefined
      ? ""
      : ingredient.amount;
  return [ingredient.name, amount, ingredient.unit].filter(Boolean).join(" ");
}

function getActiveIngredients(medicine) {
  return Array.isArray(medicine?.ingredients)
    ? medicine.ingredients.map(formatIngredient).filter(Boolean)
    : [];
}

function formatMedicinePrice(medicine) {
  if (medicine?.price === null || medicine?.price === undefined) {
    return "";
  }
  const amount = Number(medicine.price);
  const formattedAmount = Number.isFinite(amount)
    ? amount.toLocaleString(undefined, {
        maximumFractionDigits: 2,
        minimumFractionDigits: amount % 1 ? 1 : 0,
      })
    : medicine.price;
  return `${formattedAmount} ${medicine.priceCurrency || ""}`.trim();
}

export function getMarketLabel(medicine) {
  return medicine?.market || medicine?.priceCountry || "";
}
