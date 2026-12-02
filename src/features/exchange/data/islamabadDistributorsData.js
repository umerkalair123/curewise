import { PAKISTAN_SYNTHETIC_MEDICINES } from "@/features/medicines/data/pakistanSyntheticMedicines.js";

/**
 * SYNTHETIC TEST DATA: three DSL-licensed Islamabad distributors and their
 * wholesale stock, generated deterministically from the Pakistani medicine
 * dataset. Used for the supplier catalogue, distributor offers and
 * demand/shortage analysis in sandbox and test runs.
 */
export const ISLAMABAD_TEST_DISTRIBUTORS = [
  {
    id: "sandbox-distributor-pk",
    distributorName: "Premier Pharma Distribution (I-9 Islamabad)",
    dslLicenseNumber: "DSL-ISB-44210",
    sector: "I-9 Industrial Area",
    city: "Islamabad",
    tradeDiscount: 0.82,
  },
  {
    id: "isb-dist-mnp",
    distributorName: "M&P Pharmaceutical Depot (Humak, Islamabad)",
    dslLicenseNumber: "DSL-ISB-10988",
    sector: "Humak",
    city: "Islamabad",
    tradeDiscount: 0.84,
  },
  {
    id: "isb-dist-capital",
    distributorName: "Capital Medisource Distributors (I-10, Islamabad)",
    dslLicenseNumber: "DSL-ISB-20577",
    sector: "I-10 Markaz",
    city: "Islamabad",
    tradeDiscount: 0.86,
  },
];

const SUPPLIER_CATEGORIES = [
  ["Pain Relief", /analgesic|nsaid|opioid|antipyretic/i],
  ["Antibiotics", /antibiotic|antibacterial/i],
  ["Gastro", /proton pump|antidiarr|rehydration|prokinetic|antacid/i],
  ["Vertigo & Nausea", /antivertigo|antiemetic/i],
  ["Respiratory", /bronchodilator|inhaled|leukotriene|respirat/i],
  ["Allergy", /antihistamine/i],
  ["Diabetes", /antidiabetic|insulin/i],
  ["Cardiovascular", /antihypertensive|beta blocker|antiplatelet|statin|calcium channel|lipid/i],
  ["Cold & Flu", /cold & flu/i],
  ["Mental Health & Sleep", /antidepressant|anxiolytic|hypnotic|sedative/i],
  ["Thyroid", /thyroid/i],
  ["Vitamins & Supplements", /vitamin|mineral|supplement/i],
  ["Skin & Topical", /topical|antifungal/i],
  ["Steroids", /corticosteroid|steroid/i],
];

export const SUPPLIER_CATEGORY_NAMES = ["All", ...SUPPLIER_CATEGORIES.map(([name]) => name), "Other"];

export function supplierCategoryFor(therapeuticClass = "") {
  const hit = SUPPLIER_CATEGORIES.find(([, pattern]) => pattern.test(therapeuticClass));
  return hit ? hit[0] : "Other";
}

function hash(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    value ^= text.charCodeAt(i);
    value = Math.imul(value, 16777619);
  }
  return value >>> 0;
}

/** Each product is carried by two of the three distributors; ~1 in 12 lines is out of stock. */
function buildCatalogue(distributor, index) {
  return PAKISTAN_SYNTHETIC_MEDICINES.filter((med) => hash(med.id) % 3 !== index).map((med) => {
    const seed = hash(`${distributor.id}:${med.id}`);
    return {
      id: `${distributor.id}:${med.id}`,
      medicineId: med.id,
      medicineName: med.name,
      genericName: med.genericName,
      strengthText: med.strengthText,
      formula: [med.genericName, med.strengthText].filter(Boolean).join(" "),
      dosageForm: med.dosageForm,
      manufacturerName: med.manufacturerName,
      therapeuticClass: med.therapeuticClass,
      category: supplierCategoryFor(med.therapeuticClass),
      prescriptionRequired: med.prescriptionRequired,
      controlled: Boolean(med.habitForming),
      retailPrice: med.price,
      wholesalePrice: Math.max(1, Math.round(med.price * distributor.tradeDiscount)),
      stockUnits: seed % 12 === 0 ? 0 : 20 + (seed % 240),
      distributorId: distributor.id,
      distributorName: distributor.distributorName,
      dslLicenseNumber: distributor.dslLicenseNumber,
    };
  });
}

const CATALOGUES = new Map(
  ISLAMABAD_TEST_DISTRIBUTORS.map((distributor, index) => [
    distributor.id,
    buildCatalogue(distributor, index),
  ]),
);

export function getDistributorCatalogue(distributorId) {
  return CATALOGUES.get(distributorId) || [];
}

/**
 * Pharmacy-facing supplier catalogue: one entry per product with every
 * distributor that lists it (wholesale price and whether it is in stock).
 */
export function getSupplierCatalogue() {
  const byProduct = new Map();
  for (const lines of CATALOGUES.values()) {
    for (const line of lines) {
      const entry = byProduct.get(line.medicineId) || {
        id: line.medicineId,
        name: line.medicineName,
        generic: line.formula,
        genericName: line.genericName,
        category: line.category,
        form: line.dosageForm,
        manufacturer: line.manufacturerName,
        prescriptionRequired: line.prescriptionRequired,
        controlled: line.controlled,
        offers: [],
      };
      entry.offers.push({
        distributorId: line.distributorId,
        distributorName: line.distributorName,
        dslLicenseNumber: line.dslLicenseNumber,
        wholesalePrice: line.wholesalePrice,
        inStock: line.stockUnits > 0,
      });
      byProduct.set(line.medicineId, entry);
    }
  }
  return [...byProduct.values()]
    .map((entry) => {
      const inStock = entry.offers.filter((o) => o.inStock);
      return {
        ...entry,
        price: inStock.length ? Math.min(...inStock.map((o) => o.wholesalePrice)) : null,
        availableFrom: inStock.length,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** "Generic strength" formulas a distributor currently has in stock. */
export function getDistributorStockFormulas(distributorId) {
  return [
    ...new Set(
      getDistributorCatalogue(distributorId)
        .filter((line) => line.stockUnits > 0)
        .map((line) => line.formula),
    ),
  ];
}
