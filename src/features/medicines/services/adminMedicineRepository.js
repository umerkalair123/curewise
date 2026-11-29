import {
  endAt,
  getDocs,
  limit as firestoreLimit,
  orderBy,
  query,
  startAfter,
  startAt,
  where,
} from "firebase/firestore";
import {
  deduplicateMedicines,
  normalizeMedicineName,
} from "../domain/medicineNormalization.js";
import {
  mapMedicineDocument,
  medicinesCollection,
} from "./medicineFirestore.js";

/** Reads and paginates medicines for the read-only admin catalogue. */
export async function getAdminMedicines({
  search = "",
  pageSize = 25,
  cursor = null,
  source = "",
  market = "",
} = {}) {
  const normalizedSearch = normalizeMedicineName(search);
  const constraints = [];
  if (source) constraints.push(where("source", "==", source));
  if (market) constraints.push(where("market", "==", market));
  constraints.push(orderBy("normalizedName"));
  if (normalizedSearch) {
    constraints.push(
      cursor ? startAfter(cursor) : startAt(normalizedSearch),
      endAt(`${normalizedSearch}\uf8ff`),
    );
  } else if (cursor) {
    constraints.push(startAfter(cursor));
  }
  constraints.push(firestoreLimit(pageSize));
  const snapshot = await getDocs(query(medicinesCollection(), ...constraints));
  return {
    medicines: deduplicateMedicines(snapshot.docs.map(mapMedicineDocument)),
    nextCursor: snapshot.docs.at(-1) || null,
    hasMore: snapshot.docs.length === pageSize,
  };
}
