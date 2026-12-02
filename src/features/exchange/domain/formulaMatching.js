import { searchSyntheticPakistanMedicines } from "@/features/medicines/data/pakistanSyntheticMedicines.js";

/**
 * Pure helpers that decide when two medicines are interchangeable for stock,
 * shortage and distributor purposes. Shared by distributor offers, the critical
 * shortage finder, patient availability updates and pharmacist consultations so
 * every feature applies the same (conservative) rule:
 *
 *   same active ingredients (as a set)  AND  same strength when both sides state one.
 *
 * "Amoxicillin" therefore never matches "Amoxicillin + Clavulanic Acid", and
 * "Salbutamol 100mcg" never matches "Salbutamol 200mcg".
 */

const UNIT_ALIASES = { µg: "mcg", ug: "mcg", gm: "g", iu: "iu" };
const STRENGTH_PATTERN = /(\d+(?:\.\d+)?)\s*(mg|mcg|µg|ug|gm|g|ml|iu|%)/gi;

// Salt suffixes, units and dosage-form words are not active-ingredient identity.
const NON_INGREDIENT_WORDS = new Set([
  "mg",
  "ml",
  "mcg",
  "gm",
  "g",
  "iu",
  "usp",
  "bp",
  "ip",
  "acid",
  "hcl",
  "hydrochloride",
  "sodium",
  "potassium",
  "hydrate",
  "trihydrate",
  "and",
  "with",
  "tablet",
  "tablets",
  "tab",
  "capsule",
  "capsules",
  "cap",
  "syrup",
  "suspension",
  "injection",
  "inhaler",
  "cream",
  "vial",
]);

export function normalizeGenericFormula(formula = "") {
  return String(formula)
    .toLowerCase()
    .replace(/[^a-z0-9\s+/]/g, " ")
    .replace(/[+/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** {"100mcg"} for "Salbutamol 100 mcg"; empty when no strength is written. */
export function formulaStrengths(formula = "") {
  const strengths = new Set();
  for (const match of String(formula).matchAll(STRENGTH_PATTERN)) {
    const unit = match[2].toLowerCase();
    strengths.add(`${Number(match[1])}${UNIT_ALIASES[unit] || unit}`);
  }
  return strengths;
}

/** Active-ingredient words, e.g. {"amoxicillin","clavulanic"}. */
export function activeIngredients(formula = "") {
  return new Set(
    normalizeGenericFormula(formula)
      .split(" ")
      .filter(
        (token) =>
          token.length >= 3 &&
          !/^\d/.test(token) &&
          !NON_INGREDIENT_WORDS.has(token),
      ),
  );
}

function sameSet(a, b) {
  return a.size === b.size && [...a].every((value) => b.has(value));
}

/**
 * Strengths agree when either side omits them, or one side's strengths are all
 * stated by the other (insulin "70% + 30%" vs "70% + 30% 100IU/ml").
 */
function compatibleStrengths(a, b) {
  if (!a.size || !b.size) return true;
  return (
    [...a].every((value) => b.has(value)) ||
    [...b].every((value) => a.has(value))
  );
}

export function formulasMatch(requestFormula = "", offeredFormula = "") {
  const left = activeIngredients(requestFormula);
  const right = activeIngredients(offeredFormula);
  if (!left.size || !right.size || !sameSet(left, right)) return false;
  return compatibleStrengths(
    formulaStrengths(requestFormula),
    formulaStrengths(offeredFormula),
  );
}

/** "ventolin" for "Ventolin Evohaler 100mcg Inhaler", "co amoxiclav" for "Co-Amoxiclav 625mg". */
export function brandKey(medicineName = "") {
  const words = normalizeGenericFormula(medicineName)
    .split(" ")
    .filter((word) => word && !/^\d/.test(word));
  if (!words.length) return "";
  return words[0].length >= 3 ? words[0] : words.slice(0, 2).join(" ");
}

/**
 * The generic formula to compare against: the one given, otherwise the formula
 * (with strength) of the best match in the Pakistani medicine database.
 */
export function resolveFormula(medicineName = "", genericFormula = "") {
  if (String(genericFormula).trim()) return String(genericFormula).trim();
  const key = brandKey(medicineName);
  if (!key) return "";
  const hit = searchSyntheticPakistanMedicines(medicineName, 1)[0];
  if (!hit || brandKey(hit.name) !== key) return "";
  return [hit.genericName, hit.strengthText].filter(Boolean).join(" ");
}

/** True when stock expired before the current month ("2027-06" or "2027-06-30"). */
export function isExpiredStock(expiryDate, now = new Date()) {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(expiryDate || ""));
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const lastValidDay = match[3]
    ? new Date(year, month, Number(match[3]), 23, 59, 59)
    : new Date(year, month + 1, 0, 23, 59, 59);
  return lastValidDay < now;
}

export function isAvailableStock(item, now = new Date()) {
  return (
    Number(item?.quantity ?? 0) > 0 && !isExpiredStock(item?.expiryDate, now)
  );
}

/**
 * "brand" when the catalogue item is the same brand (and strength, if both state one),
 * "formula" when it is a different brand with the same active formula, otherwise null.
 */
export function matchCatalogueItem(
  item,
  { medicineName = "", genericFormula = "" },
) {
  const wantedBrand = brandKey(medicineName);
  const itemBrand = brandKey(item?.medicineName);
  if (wantedBrand && itemBrand === wantedBrand) {
    if (
      compatibleStrengths(
        formulaStrengths(medicineName),
        formulaStrengths(item.medicineName),
      )
    ) {
      return "brand";
    }
  }
  const formula = resolveFormula(medicineName, genericFormula);
  if (formula && item?.genericName) {
    const itemFormula = formulaStrengths(item.genericName).size
      ? item.genericName
      : `${item.genericName} ${[...formulaStrengths(item.medicineName)].join(" ")}`;
    if (formulasMatch(formula, itemFormula)) return "formula";
  }
  return null;
}
