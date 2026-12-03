import { PAKISTAN_SYNTHETIC_MEDICINES } from "@/features/medicines/data/pakistanSyntheticMedicines.js";

/**
 * SYNTHETIC TEST DATA + PERSISTENT DISTRIBUTOR STOCK STORE:
 * Three DSL-licensed Islamabad distributors and their wholesale stock,
 * seeded deterministically from the Pakistani medicine dataset and editable
 * by distributors via localStorage so additions/updates immediately reflect
 * in Supplier Catalogue, Pharmacy Availability, Offer Quick-Fill & AI Insights.
 */
const DISTRIBUTOR_OVERRIDES_KEY = "curewise_distributor_stock_overrides_v1";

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
      sector: distributor.sector,
    };
  });
}

const BASE_CATALOGUES = new Map(
  ISLAMABAD_TEST_DISTRIBUTORS.map((distributor, index) => [
    distributor.id,
    buildCatalogue(distributor, index),
  ]),
);

function readOverrides() {
  try {
    const raw = globalThis.localStorage?.getItem(DISTRIBUTOR_OVERRIDES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    /* ignore storage errors */
  }
  return {};
}

function writeOverrides(overrides) {
  try {
    globalThis.localStorage?.setItem(
      DISTRIBUTOR_OVERRIDES_KEY,
      JSON.stringify(overrides),
    );
  } catch {
    /* ignore storage errors */
  }
}

function slugifyMedicineId(name, formula = "") {
  const slug = `${name}-${formula}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return `custom-${slug || Date.now()}`;
}

function resolveDistributorMeta(distributorOrId) {
  if (distributorOrId && typeof distributorOrId === "object") {
    const found = ISLAMABAD_TEST_DISTRIBUTORS.find(
      (d) => d.id === (distributorOrId.uid || distributorOrId.id),
    );
    return {
      id: distributorOrId.uid || distributorOrId.id || "custom-distributor",
      distributorName:
        distributorOrId.distributorName ||
        found?.distributorName ||
        distributorOrId.fullName ||
        "Islamabad Distributor",
      dslLicenseNumber:
        distributorOrId.dslLicenseNumber ||
        found?.dslLicenseNumber ||
        "DSL-ISB",
      sector: distributorOrId.sector || found?.sector || distributorOrId.city || "Islamabad",
    };
  }
  const found = ISLAMABAD_TEST_DISTRIBUTORS.find((d) => d.id === distributorOrId);
  return (
    found || {
      id: distributorOrId || "unknown-distributor",
      distributorName: "Islamabad Distributor",
      dslLicenseNumber: "DSL-ISB",
      sector: "Islamabad",
    }
  );
}

/**
 * Returns the effective stock lines for a distributor (base seed + persisted additions/updates/removals).
 */
export function getDistributorCatalogue(distributorId) {
  if (!distributorId) return [];
  const base = BASE_CATALOGUES.get(distributorId) || [];
  const overrides = readOverrides()[distributorId] || {};
  const removed = new Set(overrides.removed || []);
  const updates = overrides.updates || {};
  const added = Array.isArray(overrides.added) ? overrides.added : [];

  const mergedBase = base
    .filter((line) => !removed.has(line.medicineId))
    .map((line) =>
      updates[line.medicineId] ? { ...line, ...updates[line.medicineId] } : line,
    );

  const seenIds = new Set(mergedBase.map((l) => l.medicineId));
  const extraLines = added
    .filter((line) => !removed.has(line.medicineId) && !seenIds.has(line.medicineId))
    .map((line) =>
      updates[line.medicineId] ? { ...line, ...updates[line.medicineId] } : line,
    );

  return [...extraLines, ...mergedBase];
}

/**
 * Adds a new medicine (from formulary or custom entry) to a distributor's wholesale stock.
 */
export function addDistributorMedicine(distributor, item) {
  const meta = resolveDistributorMeta(distributor);
  const medicineName = String(item.medicineName || "").trim();
  if (!medicineName) {
    throw new Error("Medicine name is required.");
  }
  const genericName = String(item.genericName || "").trim();
  const strengthText = String(item.strengthText || "").trim();
  const formula =
    String(item.formula || "").trim() ||
    [genericName, strengthText].filter(Boolean).join(" ") ||
    medicineName;
  const existingFormularyHit = !item.medicineId
    ? PAKISTAN_SYNTHETIC_MEDICINES.find(
        (m) => m.name.toLowerCase() === medicineName.toLowerCase(),
      )
    : null;
  const medicineId =
    item.medicineId ||
    existingFormularyHit?.id ||
    slugifyMedicineId(medicineName, formula);
  const wholesalePrice = Math.max(1, Math.round(Number(item.wholesalePrice) || 100));
  const stockUnits = Math.max(0, Math.floor(Number(item.stockUnits) || 0));

  const newLine = {
    id: `${meta.id}:${medicineId}`,
    medicineId,
    medicineName,
    genericName: genericName || formula,
    strengthText,
    formula,
    dosageForm: String(item.dosageForm || "Tablet").trim() || "Tablet",
    manufacturerName: String(item.manufacturerName || "Registered Manufacturer").trim(),
    therapeuticClass: String(item.therapeuticClass || item.category || "General").trim(),
    category: item.category && item.category !== "All"
      ? item.category
      : supplierCategoryFor(item.therapeuticClass || ""),
    prescriptionRequired: item.prescriptionRequired || "Rx",
    controlled: Boolean(item.controlled),
    retailPrice: item.retailPrice ? Number(item.retailPrice) : Math.round(wholesalePrice * 1.18),
    wholesalePrice,
    stockUnits,
    distributorId: meta.id,
    distributorName: meta.distributorName,
    dslLicenseNumber: meta.dslLicenseNumber,
    sector: meta.sector,
    isCustomAdded: true,
  };

  const allOverrides = readOverrides();
  const entry = allOverrides[meta.id] || { added: [], updates: {}, removed: [] };
  entry.meta = meta;
  entry.removed = (entry.removed || []).filter((id) => id !== medicineId);

  const baseExists = (BASE_CATALOGUES.get(meta.id) || []).some(
    (l) => l.medicineId === medicineId,
  );
  if (baseExists) {
    entry.updates = {
      ...(entry.updates || {}),
      [medicineId]: {
        wholesalePrice,
        stockUnits,
      },
    };
  } else {
    const filteredAdded = (entry.added || []).filter(
      (l) => l.medicineId !== medicineId,
    );
    entry.added = [newLine, ...filteredAdded];
  }

  allOverrides[meta.id] = entry;
  writeOverrides(allOverrides);
  return newLine;
}

/**
 * Updates stock units or wholesale price for a medicine in a distributor's catalogue.
 */
export function updateDistributorStockLine(distributorId, medicineId, patch) {
  if (!distributorId || !medicineId) return;
  const allOverrides = readOverrides();
  const entry = allOverrides[distributorId] || { added: [], updates: {}, removed: [] };
  const prevPatch = entry.updates?.[medicineId] || {};
  const nextPatch = { ...prevPatch };
  if (patch.stockUnits !== undefined) {
    nextPatch.stockUnits = Math.max(0, Math.floor(Number(patch.stockUnits) || 0));
  }
  if (patch.wholesalePrice !== undefined) {
    nextPatch.wholesalePrice = Math.max(1, Math.round(Number(patch.wholesalePrice) || 1));
  }
  entry.updates = { ...(entry.updates || {}), [medicineId]: nextPatch };
  allOverrides[distributorId] = entry;
  writeOverrides(allOverrides);
}

/**
 * Removes a medicine from a distributor's stock listing.
 */
export function removeDistributorStockLine(distributorId, medicineId) {
  if (!distributorId || !medicineId) return;
  const allOverrides = readOverrides();
  const entry = allOverrides[distributorId] || { added: [], updates: {}, removed: [] };
  entry.added = (entry.added || []).filter((l) => l.medicineId !== medicineId);
  entry.removed = [...new Set([...(entry.removed || []), medicineId])];
  allOverrides[distributorId] = entry;
  writeOverrides(allOverrides);
}

/**
 * Bulk-imports parsed CSV items into a distributor's wholesale stock.
 */
export function importDistributorStockCSV(distributor, parsedItems = []) {
  let count = 0;
  parsedItems.forEach((row) => {
    if (!row?.medicineName) return;
    addDistributorMedicine(distributor, {
      medicineName: row.medicineName,
      genericName: row.genericName || "",
      dosageForm: row.form || "Tablet",
      stockUnits: Number(row.quantity) || 0,
      wholesalePrice: row.price ? Number(row.price) : 120,
      category: "Other",
    });
    count += 1;
  });
  return count;
}

/**
 * Returns all distributors (the 3 Islamabad seed distributors + any custom distributor with overrides)
 * along with product counts and in-stock counts for the Pharmacy directory.
 */
export function getDistributorsWithStockStats() {
  const overrides = readOverrides();
  const list = [...ISLAMABAD_TEST_DISTRIBUTORS];
  const knownIds = new Set(list.map((d) => d.id));

  Object.entries(overrides).forEach(([distId, data]) => {
    if (!knownIds.has(distId) && data?.meta) {
      list.push(data.meta);
      knownIds.add(distId);
    }
  });

  return list.map((dist) => {
    const lines = getDistributorCatalogue(dist.id);
    const inStockCount = lines.filter((l) => l.stockUnits > 0).length;
    return {
      ...dist,
      totalProducts: lines.length,
      inStockCount,
    };
  });
}

/**
 * Pharmacy-facing supplier catalogue: one entry per product with every
 * distributor that lists it (wholesale price, stockUnits, and whether it is in stock).
 */
export function getSupplierCatalogue() {
  const distributors = getDistributorsWithStockStats();
  const byProduct = new Map();

  for (const dist of distributors) {
    const lines = getDistributorCatalogue(dist.id);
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
        sector: line.sector || dist.sector || "Islamabad",
        wholesalePrice: line.wholesalePrice,
        stockUnits: line.stockUnits,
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
