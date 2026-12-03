import { beforeEach, describe, expect, it, vi } from "vitest";

const { getMedicineByIdMock } = vi.hoisted(() => ({
  getMedicineByIdMock: vi.fn(),
}));

vi.mock("@/features/medicines/services/medicineRepository.js", () => ({
  getMedicineById: getMedicineByIdMock,
}));
vi.mock("@/features/medicines/services/medicineFirestore.js", () => ({
  mapMedicineDocument: vi.fn(),
  medicineSources: [],
  medicinesCollection: vi.fn(),
}));
vi.mock("firebase/firestore", () => ({
  getDocs: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
}));

import { getMedicineAlternatives } from "@/features/medicines/services/medicineAlternativeService.js";

const selected = {
  id: "PKM-0001",
  normalizedName: "panadol 500 mg tablet",
  strength: "500 mg",
  dosageForm: "Tablet",
  administrationRoute: "Oral",
  ingredients: [{ name: "Paracetamol", amount: 500, unit: "mg" }],
  alternativeMedicineIds: ["PKM-0002", "PKM-0003"],
};

describe("ID-based medicine alternatives", () => {
  beforeEach(() => {
    getMedicineByIdMock.mockReset();
  });

  it("shows only alternatives with the exact composition and route", async () => {
    getMedicineByIdMock.mockImplementation(async (id) => ({
      id,
      normalizedName: id === "PKM-0002" ? "disprol" : "wrong-dose",
      strength: "500 mg",
      dosageForm: "Tablet",
      administrationRoute: "Oral",
      ingredients: [
        {
          name: "Paracetamol",
          amount: id === "PKM-0002" ? 500 : 650,
          unit: "mg",
        },
      ],
    }));

    const alternatives = await getMedicineAlternatives(selected);

    expect(alternatives.map((medicine) => medicine.id)).toEqual(["PKM-0002"]);
    expect(alternatives[0].matchIndicators).toContain(
      "Same administration route",
    );
    expect(getMedicineByIdMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["hidden", "false", []],
    ["visible", "true", ["PKM-0002"]],
  ])(
    "deduplicates alternatives with the same medicine identity (synthetic %s)",
    async (_label, showSynthetic, expectedIds) => {
      // Pin the flag so the result never depends on a developer's local .env.
      vi.stubEnv("VITE_SHOW_SYNTHETIC_MEDICINES", showSynthetic);
      getMedicineByIdMock.mockImplementation(async (id) => ({
        id,
        normalizedName: `cw test diclofenac potassium 50 mg tablet ${
          id === "PKM-0002" ? "v006" : "v007"
        }`,
        isSynthetic: true,
        genericName: "Diclofenac Potassium",
        strength: "50 mg",
        dosageForm: "Tablet",
        administrationRoute: "Oral",
        manufacturer: "CureWise Synthetic Manufacturer 03",
        ingredients: [{ name: "Diclofenac Potassium", amount: 50, unit: "mg" }],
      }));

      try {
        // A different brand with the same composition, so the two synthetic
        // variants are genuine alternatives that must collapse into one.
        const alternatives = await getMedicineAlternatives({
          ...selected,
          normalizedName: "voltral 50 mg tablet",
          brandName: "Voltral",
          strength: "50 mg",
          ingredients: [{ name: "Diclofenac Potassium", amount: 50, unit: "mg" }],
          alternativeMedicineIds: ["PKM-0002", "PKM-0003"],
        });
        expect(alternatives.map((medicine) => medicine.id)).toEqual(expectedIds);
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );
});
