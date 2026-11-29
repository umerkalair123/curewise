import { collection } from "firebase/firestore";
import { hasFirebaseConfig } from "@/config/firebaseApp.js";
import { db } from "@/config/firebaseFirestore.js";
import {
  BANGLADESH_DATASET_SOURCE,
  MEDICINE_DATASET_SOURCE,
  PAKISTAN_DATASET_SOURCE,
} from "../domain/medicineNormalization.js";

export const medicineSources = [
  MEDICINE_DATASET_SOURCE,
  BANGLADESH_DATASET_SOURCE,
  PAKISTAN_DATASET_SOURCE,
];

export function requireMedicineFirestore() {
  if (!hasFirebaseConfig || !db) {
    throw new Error("Medicine information is not configured.");
  }
}

export function medicinesCollection() {
  requireMedicineFirestore();
  return collection(db, "medicines");
}

export function mapMedicineDocument(snapshot) {
  return { id: snapshot.id, ...snapshot.data() };
}
