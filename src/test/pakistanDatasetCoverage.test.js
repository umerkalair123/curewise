import { describe, expect, it } from "vitest";
import {
  PAKISTAN_SYNTHETIC_MEDICINES,
  findSimilarFormulaPakistanMedicines,
  getSyntheticPakistanMedicineById,
  searchSyntheticPakistanMedicines,
} from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import { formulasMatch } from "@/features/exchange/domain/formulaMatching.js";

describe("extended synthetic Pakistani medicine dataset", () => {
  it("covers the main therapeutic areas with unique, complete records", () => {
    expect(PAKISTAN_SYNTHETIC_MEDICINES.length).toBeGreaterThanOrEqual(110);
    const ids = PAKISTAN_SYNTHETIC_MEDICINES.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    const names = PAKISTAN_SYNTHETIC_MEDICINES.map((m) => m.name.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
    for (const med of PAKISTAN_SYNTHETIC_MEDICINES) {
      expect(med.genericName).toBeTruthy();
      expect(med.price).toBeGreaterThan(0);
      expect(med.uses.length).toBeGreaterThan(0);
      expect(med.isSynthetic).toBe(true);
    }
    const generics = new Set(PAKISTAN_SYNTHETIC_MEDICINES.map((m) => m.genericName));
    expect(generics.size).toBeGreaterThanOrEqual(55);
  });

  it("finds the medicines from a typical Islamabad vertigo prescription", () => {
    for (const query of ["Vertin 16", "Domperidone", "Zolfresh", "Rosuvas 10", "Pantra-D"]) {
      expect(searchSyntheticPakistanMedicines(query, 1).length, query).toBe(1);
    }
    expect(searchSyntheticPakistanMedicines("Vertin 16", 1)[0].genericName).toBe("Betahistine");
  });

  it("links every brand to all same-formula, same-strength, same-form alternatives", () => {
    const vertin = getSyntheticPakistanMedicineById("pksyn-vertin-16");
    expect(vertin.alternativeMedicineIds.sort()).toEqual(
      ["pksyn-betaserc-16", "pksyn-vertigon-16"].sort(),
    );
    // Different strength or dosage form is never an automatic alternative.
    expect(vertin.alternativeMedicineIds).not.toContain("pksyn-vertin-8");
    const amoxil = getSyntheticPakistanMedicineById("pksyn-amoxil-500");
    expect(amoxil.alternativeMedicineIds).not.toContain("pksyn-amoxil-250-susp");
    expect(amoxil.alternativeMedicineIds.some((id) => id.includes("augmentin"))).toBe(false);

    for (const med of PAKISTAN_SYNTHETIC_MEDICINES) {
      for (const altId of med.alternativeMedicineIds) {
        const alt = getSyntheticPakistanMedicineById(altId);
        expect(alt, `${med.id} -> ${altId}`).toBeTruthy();
        expect(
          formulasMatch(
            `${med.genericName} ${med.strengthText}`,
            `${alt.genericName} ${alt.strengthText}`,
          ),
          `${med.name} vs ${alt.name}`,
        ).toBe(true);
      }
    }
  });

  it("groups similar-formula brands for shortage sourcing", () => {
    const esomeprazole = findSimilarFormulaPakistanMedicines("Nexum 40mg").map((m) => m.brandName);
    expect(esomeprazole).toEqual(expect.arrayContaining(["Nexum", "Esso", "Nexium"]));
    expect(esomeprazole).not.toContain("Risek"); // omeprazole is a different molecule
  });
});
