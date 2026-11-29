import { beforeEach, describe, expect, it, vi } from "vitest";

const firestoreMocks = vi.hoisted(() => ({
  endAt: vi.fn((value) => ({ type: "endAt", value })),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  limit: vi.fn((value) => ({ type: "limit", value })),
  orderBy: vi.fn((field) => ({ type: "orderBy", field })),
  query: vi.fn((...constraints) => ({ constraints })),
  startAfter: vi.fn((value) => ({ type: "startAfter", value })),
  startAt: vi.fn((value) => ({ type: "startAt", value })),
  where: vi.fn((...values) => ({ type: "where", values })),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(() => ({ name: "medicines" })),
  doc: vi.fn(),
  endAt: firestoreMocks.endAt,
  getDoc: firestoreMocks.getDoc,
  getDocs: firestoreMocks.getDocs,
  limit: firestoreMocks.limit,
  orderBy: firestoreMocks.orderBy,
  query: firestoreMocks.query,
  startAfter: firestoreMocks.startAfter,
  startAt: firestoreMocks.startAt,
  where: firestoreMocks.where,
}));
vi.mock("@/config/firebaseApp.js", () => ({ hasFirebaseConfig: true }));
vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));

import {
  isMedicinePubliclyVisible,
  shouldShowSyntheticMedicines,
  searchMedicinesPage,
} from "@/features/medicines/services/medicineRepository.js";

function snapshot(id, data = {}) {
  return { id, data: () => ({ normalizedName: id, ...data }) };
}

describe("paginated Firestore medicine search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses bounded token search and returns a document cursor", async () => {
    const documents = Array.from({ length: 21 }, (_, index) =>
      snapshot(`brufen-${String(index).padStart(2, "0")}`, {
        isActive: true,
        isSynthetic: false,
      }),
    );
    firestoreMocks.getDocs.mockResolvedValueOnce({ docs: documents });

    const page = await searchMedicinesPage("Brufen", { resultLimit: 20 });

    expect(page.medicines).toHaveLength(20);
    expect(page.hasMore).toBe(true);
    expect(page.cursor.id).toBe("brufen-19");
    expect(firestoreMocks.where).toHaveBeenCalledWith(
      "searchTokens",
      "array-contains",
      "brufen",
    );
    if (shouldShowSyntheticMedicines()) {
      expect(firestoreMocks.where).not.toHaveBeenCalledWith(
        "isSynthetic",
        "==",
        false,
      );
    } else {
      expect(firestoreMocks.where).toHaveBeenCalledWith(
        "isSynthetic",
        "==",
        false,
      );
    }
    expect(firestoreMocks.limit).toHaveBeenCalledWith(21);
  });

  it("continues after the prior Firestore document", async () => {
    const cursor = snapshot("brufen-19");
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [snapshot("brufen-20", { isSynthetic: false })],
    });

    const page = await searchMedicinesPage("Brufen", { cursor });

    expect(firestoreMocks.startAfter).toHaveBeenCalledWith(cursor);
    expect(page.medicines.map((medicine) => medicine.id)).toEqual([
      "brufen-20",
    ]);
    expect(page.hasMore).toBe(false);
  });

  it("collapses synthetic V variants into one search result", async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [
        snapshot("v004", {
          normalizedName: "cw test diclofenac potassium 50 mg tablet v004",
          normalizedGenericName: "diclofenac potassium",
          strength: "50 mg",
          dosageForm: "Tablet",
          administrationRoute: "Oral",
          manufacturer: "CureWise Synthetic Manufacturer 05",
          isActive: true,
          isSynthetic: true,
        }),
        snapshot("v005", {
          normalizedName: "cw test diclofenac potassium 50 mg tablet v005",
          normalizedGenericName: "diclofenac potassium",
          strength: "50 mg",
          dosageForm: "Tablet",
          administrationRoute: "Oral",
          manufacturer: "CureWise Synthetic Manufacturer 06",
          isActive: true,
          isSynthetic: true,
        }),
      ],
    });

    const page = await searchMedicinesPage("Diclofenac", { resultLimit: 20 });

    expect(page.medicines.map((medicine) => medicine.id)).toEqual(
      shouldShowSyntheticMedicines() ? ["v004"] : [],
    );
  });

  it("collapses matching formula records across sources and manufacturers", async () => {
    firestoreMocks.getDocs.mockResolvedValueOnce({
      docs: [
        snapshot("panadol-gsk", {
          normalizedName: "panadol 500 mg tablet",
          normalizedGenericName: "paracetamol",
          strength: "500 mg",
          dosageForm: "Tablet",
          administrationRoute: "Oral",
          ingredients: [{ name: "Paracetamol", amount: 500, unit: "mg" }],
          manufacturer: "GSK Pakistan",
          source: "pakistan_medicines_complete_json",
          isActive: true,
          isSynthetic: false,
        }),
        snapshot("panadol-other", {
          normalizedName: "panadol 500 mg tablet",
          normalizedGenericName: "paracetamol",
          strength: "500 mg",
          dosageForm: "Tablet",
          administrationRoute: "Oral",
          ingredients: [{ name: "Paracetamol", amount: 500, unit: "mg" }],
          manufacturer: "Other Manufacturer",
          source: "medicine_dataset_csv",
          isActive: true,
          isSynthetic: false,
        }),
      ],
    });

    const page = await searchMedicinesPage("Panadol", { resultLimit: 20 });

    expect(page.medicines.map((medicine) => medicine.id)).toEqual([
      "panadol-gsk",
    ]);
  });

  it("respects the configured synthetic medicine visibility mode", () => {
    expect(isMedicinePubliclyVisible({ isSynthetic: true })).toBe(
      shouldShowSyntheticMedicines(),
    );
    expect(isMedicinePubliclyVisible({ isSynthetic: false })).toBe(true);
  });

  it("uses a bounded token fallback while a composite index is building", async () => {
    firestoreMocks.getDocs
      .mockRejectedValueOnce({
        code: 9,
        message: "The query requires an index that is currently building.",
      })
      .mockResolvedValueOnce({
        docs: [
          snapshot("brufen-fallback", {
            isActive: true,
            isSynthetic: false,
            normalizedName: "brufen 400 mg tablet",
          }),
        ],
      });

    const page = await searchMedicinesPage("Brufen", { resultLimit: 20 });

    expect(page.medicines.map((medicine) => medicine.id)).toEqual([
      "brufen-fallback",
    ]);
    expect(firestoreMocks.getDocs).toHaveBeenCalledTimes(2);
    expect(firestoreMocks.limit).toHaveBeenLastCalledWith(100);
  });
});
