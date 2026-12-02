import { normalizeMedicineName } from "@/features/medicines/domain/medicineNormalization.js";
import { createEncryptedVault } from "./encryptedVault.js";
import { sha256Hex } from "./userMedicineHistoryService.js";

/**
 * Private, encrypted history of scanned prescriptions and medicine searches.
 *
 * Prescription scans keep every medicine that was read, what the patient confirmed,
 * and which follow-up actions they took (searched, asked AI, consulted a pharmacy,
 * saved to profile), so a patient can always see which medicines they already
 * looked into. Search history records every medicine search with its source.
 */
const prescriptionVault = createEncryptedVault({
  subcollection: "prescriptionHistory",
  storagePrefix: "rx_history",
  maxLocalRecords: 30,
});

const searchVault = createEncryptedVault({
  subcollection: "searchHistory",
  storagePrefix: "search_history",
  maxLocalRecords: 100,
});

export const MEDICINE_ACTION_LABELS = {
  search: "Searched",
  ai_chat: "Asked AI",
  consult: "Pharmacy consult",
  saved: "Saved to profile",
};

export const SEARCH_SOURCE_LABELS = {
  search: "Search page",
  prescription: "Prescription",
  history: "History",
};

export function canKeepPrivateHistory(user, role) {
  return Boolean(user?.uid) && (role || "user") === "user";
}

export function createScanId() {
  const random =
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `rx-${random}`;
}

const MEDICINE_FIELDS = [
  "key",
  "number",
  "name",
  "original",
  "rawText",
  "strength",
  "genericFormula",
  "dosageForm",
  "frequency",
  "duration",
  "translatedLine",
  "whatItIsFor",
  "whyPrescribed",
  "generalPrecautions",
  "confidence",
  "reviewed",
  "candidate",
  "learnedCorrection",
];

/** Text-only copy of a medicine for history (crops stay out to keep records small). */
export function toHistoryMedicine(medicine) {
  const stored = {};
  for (const field of MEDICINE_FIELDS) {
    const value = medicine[field];
    if (value !== undefined && value !== null && value !== "") {
      stored[field] = value;
    }
  }
  stored.alternatives = (medicine.alternatives || []).slice(0, 3);
  stored.actions = { ...(medicine.actions || {}) };
  return stored;
}

export function savePrescriptionScan(user, scan) {
  const medicines = (scan.medicines || [])
    .filter((m) => String(m.name || m.original || "").trim())
    .slice(0, 25)
    .map(toHistoryMedicine);
  return prescriptionVault.save(user, scan.id, {
    id: scan.id,
    createdAtIso: scan.createdAtIso || new Date().toISOString(),
    summary: String(scan.summary || "").slice(0, 800),
    thumbnail: scan.thumbnail || null,
    model: scan.model || "",
    medicines,
  });
}

export const getPrescriptionHistory = (user) => prescriptionVault.list(user);
export const getPrescriptionScan = (user, id) =>
  prescriptionVault.get(user, id);
export const deletePrescriptionScan = (user, id) =>
  prescriptionVault.remove(user, id);

/** Marks a follow-up action on one medicine of a saved scan (used from history views). */
export async function markScanMedicineAction(
  user,
  scanId,
  medicineKey,
  action,
) {
  const scan = await prescriptionVault.get(user, scanId);
  if (!scan) return null;
  const at = new Date().toISOString();
  return prescriptionVault.save(user, scanId, {
    ...scan,
    medicines: (scan.medicines || []).map((m) =>
      m.key === medicineKey
        ? { ...m, actions: { ...(m.actions || {}), [action]: at } }
        : m,
    ),
  });
}

export function scanProgress(scan) {
  const medicines = (scan?.medicines || []).filter(
    (m) => m.candidate !== false && String(m.name || "").trim(),
  );
  return {
    total: medicines.length,
    searched: medicines.filter((m) => m.actions?.search).length,
    followedUp: medicines.filter((m) => Object.keys(m.actions || {}).length)
      .length,
  };
}

export async function recordMedicineSearch(
  user,
  { term, source = "search", scanId = null },
) {
  const clean = String(term || "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 120);
  const normalizedTerm = normalizeMedicineName(clean);
  if (!user?.uid || normalizedTerm.length < 2) return null;
  const id = (await sha256Hex(`${user.uid}:search:${normalizedTerm}`)).slice(
    0,
    28,
  );
  const existing = await searchVault.get(user, id);
  const nowIso = new Date().toISOString();
  const safeSource = SEARCH_SOURCE_LABELS[source] ? source : "search";
  return searchVault.save(user, id, {
    term: clean,
    normalizedTerm,
    count: (existing?.count || 0) + 1,
    sources: Array.from(
      new Set([safeSource, ...(existing?.sources || [])]),
    ).slice(0, 4),
    lastSource: safeSource,
    scanIds: scanId
      ? Array.from(new Set([scanId, ...(existing?.scanIds || [])])).slice(0, 5)
      : existing?.scanIds || [],
    firstSearchedAtIso: existing?.firstSearchedAtIso || nowIso,
    lastSearchedAtIso: nowIso,
  });
}

export const getSearchHistory = (user) => searchVault.list(user);
export const deleteSearchEntry = (user, id) => searchVault.remove(user, id);
export const clearSearchHistory = (user) => searchVault.clear(user);

/**
 * Small JPEG preview of the prescription (or its annotated scan) for the history list.
 * Returns null where the browser cannot decode images (e.g. tests).
 */
export async function createImageThumbnail(
  source,
  maxSide = 360,
  quality = 0.7,
) {
  if (
    !source ||
    typeof globalThis.createImageBitmap !== "function" ||
    typeof document === "undefined"
  ) {
    return null;
  }
  try {
    const blob =
      typeof source === "string" ? await (await fetch(source)).blob() : source;
    const bitmap = await createImageBitmap(blob);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return canvas.toDataURL("image/jpeg", quality);
  } catch {
    return null;
  }
}
