import { describe, expect, it } from "vitest";
import {
  buildPakistanMedicineSearchTokens,
  preparePakistanMedicineDocument,
  removeUndefinedValues,
  validatePakistanMedicine,
} from "../../scripts/data-import/pakistanMedicineImportUtils.ts";

const medicine = {
  id: "PKM-0001",
  brandName: "Panadol 500 mg Tablet",
  normalizedName: "panadol 500 mg tablet",
  genericName: "Paracetamol",
  manufacturer: "GSK Pakistan",
  strength: "500 mg",
  dosageForm: "Tablet",
  administrationRoute: "Oral",
  packSize: null,
  ingredients: [{ name: "Paracetamol", amount: 500, unit: "mg" }],
  uses: ["Fever"],
  sideEffects: ["Nausea"],
  alternatives: ["Disprol 500 mg Tablet"],
  alternativeMedicineIds: ["PKM-0002"],
  precautions: "Use as directed.",
  contraindications: "Allergy.",
  interactionWarning: "Check duplicate products.",
  pregnancyWarning: "Ask a clinician.",
  prescriptionRequired: "No / Pharmacist",
  therapeuticClass: "Pain & Fever",
  habitForming: "No",
  ingredientMatchKey: "paracetamol:500:mg",
  matchGroupId: "PAK-AN-001",
  alternativeMatchType: "exact_composition",
  alternativeMatchScore: 100,
  requiresPharmacistConfirmation: true,
  searchTokens: ["panadol"],
  availableCities: [],
  stockStatus: "unknown",
  pricePkr: null,
  recordType: "development_seed",
  isSynthetic: false,
  notForClinicalUse: true,
  isActive: true,
  sourceTemplateId: "PKM-0001",
  datasetSequence: 1,
  dataQuality: "development_seed_not_for_clinical_substitution",
  pakistanMarketStatus: "Verify in DRAP",
  dataSource: "Development source",
  drapRegistryUrl: "https://example.com/drap",
  clinicalSourceUrl: "https://example.com/clinical",
  lastReviewedAt: "2026-07-14",
};

describe("Pakistan 10K medicine import preparation", () => {
  it("validates important medicine fields", () => {
    expect(validatePakistanMedicine(medicine)).toBe(true);
    expect(validatePakistanMedicine({ ...medicine, brandName: "" })).toBe(
      false,
    );
  });

  it("preserves null, false and zero while removing only undefined", () => {
    expect(
      removeUndefinedValues({
        nullValue: null,
        falseValue: false,
        zeroValue: 0,
        missing: undefined,
        nested: { missing: undefined, value: 0 },
      }),
    ).toEqual({
      nullValue: null,
      falseValue: false,
      zeroValue: 0,
      nested: { value: 0 },
    });
  });

  it("generates Firestore search tokens across medicine fields", () => {
    const tokens = buildPakistanMedicineSearchTokens(medicine);
    expect(tokens).toEqual(
      expect.arrayContaining([
        "pan",
        "panadol 500",
        "paracetamol",
        "pain fever",
      ]),
    );
  });

  it("preserves nested source fields and adds normalized query fields", () => {
    const document = preparePakistanMedicineDocument(medicine);
    expect(document).toMatchObject({
      id: "PKM-0001",
      ingredients: medicine.ingredients,
      uses: medicine.uses,
      sideEffects: medicine.sideEffects,
      alternativeMedicineIds: ["PKM-0002"],
      normalizedBrandName: "panadol 500 mg tablet",
      normalizedGenericName: "paracetamol",
      normalizedTherapeuticClass: "pain fever",
      isSynthetic: false,
      pricePkr: null,
      source: "pakistan_medicines_complete_json",
    });
  });
});
