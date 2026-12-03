import {
  doc,
  endAt,
  getDoc,
  getDocs,
  limit as firestoreLimit,
  orderBy,
  query,
  startAfter,
  startAt,
  where,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import {
  deduplicateMedicines,
  normalizeMedicineName,
  PAKISTAN_DATASET_SOURCE,
} from "../domain/medicineNormalization.js";
import {
  mapMedicineDocument,
  medicineSources,
  medicinesCollection,
  requireMedicineFirestore,
} from "./medicineFirestore.js";
import {
  getSyntheticPakistanMedicineById,
  PAKISTAN_SYNTHETIC_MEDICINES,
  searchSyntheticPakistanMedicines,
} from "../data/pakistanSyntheticMedicines.js";

const defaultSearchLimit = 20;
const defaultSuggestionLimit = 10;
const defaultPageLimit = 20;
const maximumPageLimit = 40;

export function isSyntheticPakistanDbMode() {
  if (import.meta.env.MODE === "test") {
    return false;
  }
  const flag = String(
    import.meta.env.VITE_USE_SYNTHETIC_PAKISTAN_DB ?? "true",
  ).toLowerCase();
  return flag !== "false";
}

export function shouldShowSyntheticMedicines() {
  return (
    String(import.meta.env.VITE_SHOW_SYNTHETIC_MEDICINES).toLowerCase() ===
    "true"
  );
}

export function isMedicinePubliclyVisible(medicine) {
  return shouldShowSyntheticMedicines() || medicine?.isSynthetic !== true;
}

function isBuildingIndexError(error) {
  const message =
    error instanceof Error
      ? error.message
      : error && typeof error === "object" && "message" in error
        ? String(error.message)
        : String(error);
  return (
    [9, "9", 400, "400"].includes(error?.code) &&
    /index.*build|requires an index/i.test(message)
  );
}

function buildPrefixQuery(normalizedQuery, resultLimit, source, field) {
  return query(
    medicinesCollection(),
    where("source", "==", source),
    orderBy(field),
    startAt(normalizedQuery),
    endAt(`${normalizedQuery}\uf8ff`),
    firestoreLimit(resultLimit),
  );
}

async function runSourcePrefixSearch(
  normalizedQuery,
  resultLimit,
  source,
  field = "normalizedName",
) {
  const snapshot = await getDocs(
    buildPrefixQuery(normalizedQuery, resultLimit, source, field),
  );
  return snapshot.docs
    .map(mapMedicineDocument)
    .filter(
      (medicine) =>
        medicine?.isActive !== false && isMedicinePubliclyVisible(medicine),
    );
}

function uniqueMedicineResults(results) {
  return deduplicateMedicines(results);
}

function sortMedicineResults(a, b, normalizedQuery) {
  const rank = (medicine) => {
    const fields = [
      medicine.normalizedName,
      medicine.normalizedBrandName,
      medicine.normalizedGenericName,
      medicine.normalizedTherapeuticClass,
      ...(medicine.normalizedIngredientNames || []),
    ].filter(Boolean);
    return fields.includes(normalizedQuery)
      ? 0
      : fields.some((field) => field.startsWith(normalizedQuery))
        ? 1
        : 2;
  };
  return (
    rank(a) - rank(b) ||
    a.normalizedName?.localeCompare(b.normalizedName || "") ||
    a.id.localeCompare(b.id)
  );
}

async function runBoundedTokenFallback(normalizedQuery, pageLimit, cursor) {
  const scanLimit = Math.min(Math.max(pageLimit * 5, 50), 200);
  let scanCursor = cursor;
  let hasMore = false;
  const matches = [];

  for (let scan = 0; scan < 5 && matches.length < pageLimit; scan += 1) {
    const constraints = [
      where("searchTokens", "array-contains", normalizedQuery),
      ...(scanCursor ? [startAfter(scanCursor)] : []),
      firestoreLimit(scanLimit),
    ];
    const snapshot = await getDocs(
      query(medicinesCollection(), ...constraints),
    );
    const visibleMatches = snapshot.docs
      .map(mapMedicineDocument)
      .filter(
        (medicine) =>
          medicine?.isActive === true && isMedicinePubliclyVisible(medicine),
      );
    matches.push(...visibleMatches);
    scanCursor = snapshot.docs.at(-1) || scanCursor;
    hasMore = snapshot.docs.length === scanLimit;
    if (!hasMore) break;
  }

  return {
    medicines: uniqueMedicineResults(matches)
      .sort((a, b) => sortMedicineResults(a, b, normalizedQuery))
      .slice(0, pageLimit),
    cursor: scanCursor,
    hasMore,
  };
}

function getSearchVariants(queryText) {
  const normalized = normalizeMedicineName(queryText);
  if (!normalized) {
    return [];
  }
  const variants = new Set([normalized]);
  variants.add(
    normalized.replace(/(\d)\s+(mcg|mg|gm|g|kg|ml|l|iu|units?)\b/g, "$1$2"),
  );
  const brandAndStrength = normalized.match(/^([a-z][a-z0-9+./-]*)\s+(\d+)/);
  if (brandAndStrength) {
    variants.add(`${brandAndStrength[1]} ${brandAndStrength[2]}`);
  }
  return [...variants].filter(Boolean);
}

/**
 * Searches normalized Firestore prefixes across all supported source types.
 * Records remain separate by document ID so similarly named market products
 * are never incorrectly merged.
 *
 * @param {string} queryText Brand, generic, or active-ingredient text.
 * @param {number} resultLimit Maximum records returned.
 * @returns {Promise<Array<object>>} Ranked, deduplicated medicine documents.
 */
export async function searchMedicines(
  queryText,
  resultLimit = defaultSearchLimit,
) {
  const page = await searchMedicinesPage(queryText, { resultLimit });
  return page.medicines;
}

/**
 * Runs the scalable Pakistan dataset search through one token query and keeps
 * the Firestore cursor for the next page. Legacy sources are queried only on
 * the first page so existing imported medicine data remains available.
 */
export async function searchMedicinesPage(
  queryText,
  { resultLimit = defaultPageLimit, cursor = null } = {},
) {
  const variants = getSearchVariants(queryText);
  if (!variants.length) {
    return { medicines: [], cursor: null, hasMore: false };
  }
  const pageLimit = Math.min(
    Math.max(Number(resultLimit) || defaultPageLimit, 1),
    maximumPageLimit,
  );

  if (isSyntheticPakistanDbMode()) {
    const startIdx = typeof cursor === "number" ? cursor : 0;
    const allMatches = searchSyntheticPakistanMedicines(queryText, 100);
    const slice = allMatches.slice(startIdx, startIdx + pageLimit);
    const nextIdx = startIdx + slice.length;
    return {
      medicines: slice,
      cursor: nextIdx < allMatches.length ? nextIdx : null,
      hasMore: nextIdx < allMatches.length,
    };
  }

  requireMedicineFirestore();
  const normalizedQuery = variants[0];
  const constraints = [
    where("isActive", "==", true),
    where("searchTokens", "array-contains", normalizedQuery),
    ...(shouldShowSyntheticMedicines()
      ? []
      : [where("isSynthetic", "==", false)]),
    orderBy("normalizedName"),
    ...(cursor ? [startAfter(cursor)] : []),
    firestoreLimit(pageLimit + 1),
  ];
  let snapshot;
  try {
    snapshot = await getDocs(query(medicinesCollection(), ...constraints));
  } catch (error) {
    if (!isBuildingIndexError(error)) throw error;
    return runBoundedTokenFallback(normalizedQuery, pageLimit, cursor);
  }
  const pageSnapshots = snapshot.docs.slice(0, pageLimit);
  const pakistanResults = pageSnapshots
    .map(mapMedicineDocument)
    .filter(isMedicinePubliclyVisible);

  let legacyResults = [];
  if (!cursor && pakistanResults.length < pageLimit) {
    const remaining = pageLimit - pakistanResults.length;
    const legacySources = medicineSources.filter(
      (source) => source !== PAKISTAN_DATASET_SOURCE,
    );
    const legacySearches = await Promise.allSettled(
      variants.flatMap((variant) =>
        legacySources.map((source) =>
          runSourcePrefixSearch(variant, remaining, source),
        ),
      ),
    );
    legacyResults = legacySearches
      .filter((result) => result.status === "fulfilled")
      .flatMap((result) => result.value)
      .filter(isMedicinePubliclyVisible);
  }

  const medicines = uniqueMedicineResults([
    ...pakistanResults,
    ...legacyResults,
  ])
    .sort((a, b) => sortMedicineResults(a, b, normalizedQuery))
    .slice(0, pageLimit);
  return {
    medicines,
    cursor: pageSnapshots.at(-1) || null,
    hasMore: snapshot.docs.length > pageLimit,
  };
}

export async function getMedicineById(id) {
  if (!id) {
    return null;
  }
  const syntheticHit = getSyntheticPakistanMedicineById(id);
  if (syntheticHit) {
    return syntheticHit;
  }
  if (isSyntheticPakistanDbMode()) {
    return null;
  }
  requireMedicineFirestore();
  const snapshot = await getDoc(doc(db, "medicines", id));
  if (!snapshot.exists()) return null;
  const medicine = mapMedicineDocument(snapshot);
  return isMedicinePubliclyVisible(medicine) ? medicine : null;
}

async function getMedicinesByNormalizedField(field, value, resultLimit = 20) {
  const normalized = normalizeMedicineName(value);
  if (!normalized) return [];
  const safeLimit = Math.min(Math.max(Number(resultLimit) || 20, 1), 40);
  if (isSyntheticPakistanDbMode()) {
    return PAKISTAN_SYNTHETIC_MEDICINES.filter(
      (m) => m[field] === normalized || m[field]?.includes(normalized),
    ).slice(0, safeLimit);
  }
  const snapshot = await getDocs(
    query(
      medicinesCollection(),
      where("isActive", "==", true),
      ...(shouldShowSyntheticMedicines()
        ? []
        : [where("isSynthetic", "==", false)]),
      where(field, "==", normalized),
      orderBy("normalizedName"),
      firestoreLimit(safeLimit),
    ),
  );
  return snapshot.docs
    .map(mapMedicineDocument)
    .filter(isMedicinePubliclyVisible);
}

export function getMedicinesByGenericName(genericName, resultLimit = 20) {
  return getMedicinesByNormalizedField(
    "normalizedGenericName",
    genericName,
    resultLimit,
  );
}

export function getMedicinesByTherapeuticClass(
  therapeuticClass,
  resultLimit = 20,
) {
  return getMedicinesByNormalizedField(
    "normalizedTherapeuticClass",
    therapeuticClass,
    resultLimit,
  );
}

export async function getMedicineSuggestions(queryText) {
  const normalized = normalizeMedicineName(queryText);
  if (normalized.length < 2) return [];
  const page = await searchMedicinesPage(normalized, {
    resultLimit: defaultSuggestionLimit,
  });
  return page.medicines;
}
