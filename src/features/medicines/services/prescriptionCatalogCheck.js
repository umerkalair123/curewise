import {
  DISPLAY_NOT_AVAILABLE,
  getFormattedMedicineName,
  getGenericOrIngredient,
} from "../domain/medicineFormatters.js";
import { normalizeMedicineName } from "../domain/medicineNormalization.js";
import { getMedicineSuggestions } from "./medicineRepository.js";

const FORM_PREFIX =
  /^(?:tab|tabs|tablet|t|cap|caps|capsule|c|syp|syr|syrup|susp|inj|injection|drops?|gtt|oint|cream|inh|sach)\.?\s+/;

/** The brand / generic word a catalogue search should start from ("Tab. Vertin 16mg" -> "vertin"). */
export function catalogSearchToken(name) {
  const words = normalizeMedicineName(name).replace(FORM_PREFIX, "").split(" ");
  return words[0] || "";
}

/**
 * Cross-checks a medicine name read from a prescription against the CureWise
 * medicine database. Returns {status: found|not_found|unavailable|skipped, matches}.
 */
export async function checkMedicineInCatalog(name) {
  const token = catalogSearchToken(name);
  if (token.length < 3) return { status: "skipped", matches: [] };
  try {
    const results = await getMedicineSuggestions(token);
    const matches = [];
    const seen = new Set();
    for (const medicine of results) {
      const display = getFormattedMedicineName(medicine);
      const rawFormula = getGenericOrIngredient(medicine);
      const formula = rawFormula === DISPLAY_NOT_AVAILABLE ? "" : rawFormula;
      const key = normalizeMedicineName(display);
      const related =
        key.startsWith(token) ||
        normalizeMedicineName(formula).startsWith(token);
      if (!related || seen.has(key)) continue;
      seen.add(key);
      matches.push({ name: display, formula });
      if (matches.length >= 3) break;
    }
    return { status: matches.length ? "found" : "not_found", matches };
  } catch {
    return { status: "unavailable", matches: [] };
  }
}
