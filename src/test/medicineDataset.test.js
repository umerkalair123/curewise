import { describe, expect, it } from "vitest";
import {
  getBangladeshMedicineDocumentId,
  getMedicineDocumentId,
  getPakistanMedicineDocumentId,
  normalizeMedicineName,
  parseDosageForm,
  parseStrengthText,
} from "@/features/medicines/domain/medicineNormalization.js";
import {
  transformBangladeshMedicineRow,
  transformMedicineRow,
  transformPakistanMedicineRecord,
} from "@/features/medicines/domain/medicineTransformers.js";
import {
  formatBoolean,
  formatDosageForm,
  formatMedicineName,
  formatStrength,
  normalizeDisplayArray,
} from "@/features/medicines/domain/medicineFormatters.js";

describe("medicine display formatters", () => {
  it("normalizes medicine names, strengths and dosage forms", () => {
    expect(formatMedicineName("IBUFLAMAR 400MG TABLET")).toBe(
      "Ibuflamar 400 mg Tablet",
    );
    expect(formatMedicineName("Co-Diovan 80MG tablet")).toBe(
      "Co-Diovan 80 mg Tablet",
    );
    expect(formatStrength("125MG / 5ML")).toBe("125 mg/5 mL");
    expect(formatDosageForm("film coated TABLET")).toBe("Film Coated Tablet");
  });

  it("formats boolean values and removes duplicate or missing array entries", () => {
    expect(formatBoolean(true)).toBe("Yes");
    expect(formatBoolean("NO")).toBe("No");
    expect(formatBoolean("")).toBe("Not available");
    expect(
      normalizeDisplayArray(["Pain relief", " pain relief ", "NA", ""]),
    ).toEqual(["Pain relief"]);
  });
});

describe("medicine dataset helpers", () => {
  it("normalizes medicine names for prefix searching", () => {
    expect(normalizeMedicineName(" Dolo-650 (Tablet)! ")).toBe(
      "dolo-650 tablet",
    );
  });

  it("does not treat product numbers as strength", () => {
    expect(parseStrengthText("T-98 Tablet")).toBe("");
    expect(parseStrengthText("Product 21 Tablet")).toBe("");
    expect(parseStrengthText("Formula 7 Capsule")).toBe("");
  });

  it("extracts reliable strength patterns", () => {
    expect(parseStrengthText("brufen 400mg tablet")).toBe("400mg");
    expect(parseStrengthText("medicine 125 mg/5 ml suspension")).toBe(
      "125 mg/5 ml",
    );
    expect(parseStrengthText("drops 2%")).toBe("2%");
    expect(parseStrengthText("combo 500 mg + 65 mg tablet")).toBe(
      "500 mg + 65 mg",
    );
    expect(parseDosageForm("brufen 400mg tablet")).toBe("Tablet");
  });

  it("transforms numbered CSV columns into Firestore arrays", () => {
    const record = transformMedicineRow({
      id: "42",
      name: "calpol 500mg tablet",
      substitute0: "dolo 500mg tablet",
      substitute1: "dolo 500mg tablet",
      sideEffect0: "nausea",
      sideEffect1: "NA",
      use0: "fever",
      use1: "pain relief",
      "Chemical Class": "Aminophenol",
      "Habit Forming": "No",
      "Therapeutic Class": "Pain relief",
      "Action Class": "Analgesic",
    });

    expect(
      getMedicineDocumentId({ id: "42", name: "calpol 500mg tablet" }),
    ).toBe("dataset_42");
    expect(record).toMatchObject({
      datasetId: 42,
      name: "calpol 500mg tablet",
      normalizedName: "calpol 500mg tablet",
      strengthText: "500mg",
      dosageForm: "Tablet",
      substitutes: ["dolo 500mg tablet"],
      uses: ["fever", "pain relief"],
      sideEffects: ["nausea"],
      source: "medicine_dataset_csv",
    });
  });

  it("transforms Bangladesh price rows without merging markets", () => {
    const record = transformBangladeshMedicineRow(
      {
        medicine_name: "Panadol Extra",
        category_name: "Tablet",
        slug: "panadol-extra-tablet",
        generic_name: "Paracetamol + Caffeine",
        strength: "500 mg + 65 mg",
        manufacturer_name: "GSK",
        unit: "Piece",
        unit_size: "1",
        price: "2.5",
      },
      "BDT",
    );

    expect(
      getBangladeshMedicineDocumentId({ slug: "panadol-extra-tablet" }),
    ).toBe("bd_panadol-extra-tablet");
    expect(record).toMatchObject({
      name: "Panadol Extra",
      normalizedName: "panadol extra",
      genericName: "Paracetamol + Caffeine",
      normalizedGenericName: "paracetamol + caffeine",
      strengthText: "500 mg + 65 mg",
      dosageForm: "Tablet",
      manufacturerName: "GSK",
      price: 2.5,
      priceCurrency: "BDT",
      market: "Bangladesh",
      source: "bangladesh_medicine_price_dataset",
    });
  });

  it("preserves Pakistan medicine fields and builds multi-field search prefixes", () => {
    const sourceRecord = {
      id: "PKM-0001",
      brandName: "Panadol 500 mg Tablet",
      normalizedName: "panadol 500 mg tablet",
      genericName: "Paracetamol",
      manufacturer: "GSK Pakistan",
      strength: "500 mg",
      dosageForm: "Tablet",
      ingredients: [
        {
          name: "Paracetamol",
          amount: 500,
          unit: "mg",
          normalized_name: "paracetamol",
        },
      ],
      alternatives: ["Disprol 500 mg Tablet"],
      uses: ["Fever"],
      sideEffects: ["Nausea"],
      precautions: "Do not exceed the recommended dose.",
    };
    const record = transformPakistanMedicineRecord(sourceRecord);

    expect(getPakistanMedicineDocumentId(sourceRecord)).toBe("PKM-0001");
    expect(record).toMatchObject({
      ...sourceRecord,
      name: "Panadol 500 mg Tablet",
      normalizedBrandName: "panadol 500 mg tablet",
      normalizedGenericName: "paracetamol",
      ingredientNames: ["Paracetamol"],
      manufacturerName: "GSK Pakistan",
      strengthText: "500 mg",
      market: "Pakistan",
      source: "pakistan_medicines_complete_json",
    });
    expect(record.ingredients).toEqual(sourceRecord.ingredients);
    expect(record.alternatives).toEqual(sourceRecord.alternatives);
    expect(record.uses).toEqual(sourceRecord.uses);
    expect(record.sideEffects).toEqual(sourceRecord.sideEffects);
    expect(record.searchPrefixes).toEqual(
      expect.arrayContaining(["pan", "parac", "paracetamol"]),
    );
  });

  it("skips empty medicine names", () => {
    expect(transformMedicineRow({ id: "99", name: "   " })).toBeNull();
    expect(
      transformPakistanMedicineRecord({ id: "PKM-9999", brandName: " " }),
    ).toBeNull();
    expect(getMedicineDocumentId({ name: "" })).toBe("");
  });
});
