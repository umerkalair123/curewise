import { brandKey, matchCatalogueItem } from "./formulaMatching.js";

/**
 * TEST RECALL NOTICES (synthetic). In production these must come from DRAP's
 * published drug recall / batch withdrawal alerts; none of these are real
 * notices and the batch numbers match the sandbox test catalogues.
 */
export const TEST_RECALL_NOTICES = [
  {
    id: "rcl-test-001",
    medicineName: "Calamox 625mg Tablet",
    genericName: "Amoxicillin + Clavulanic Acid",
    batchNos: ["CLM-118"],
    recallClass: "Class II",
    reason: "Out-of-specification dissolution result (test notice).",
    action: "Stop dispensing the listed batch, quarantine it and return it through your distributor.",
    issuedOn: "2026-11-20",
  },
  {
    id: "rcl-test-002",
    medicineName: "Humulin 70/30 100IU/ml Vial",
    genericName: "Human Insulin Isophane 70% + Regular 30%",
    batchNos: ["HUM-19"],
    recallClass: "Class I",
    reason: "Cold-chain temperature excursion reported during distribution (test notice).",
    action: "Remove the batch from sale immediately and arrange replacement stock.",
    issuedOn: "2026-11-28",
  },
  {
    id: "rcl-test-003",
    medicineName: "Rigix 10mg Tablet",
    genericName: "Cetirizine",
    batchNos: ["RGX-500"],
    recallClass: "Class III",
    reason: "Labelling error on the outer carton (test notice).",
    action: "Check batch numbers; return affected packs at the next distributor visit.",
    issuedOn: "2026-11-15",
  },
  {
    id: "rcl-test-004",
    medicineName: "Risek 20mg Capsule",
    genericName: "Omeprazole",
    batchNos: ["RSK-999"],
    recallClass: "Class II",
    reason: "Capsule shell defect found in stability testing (test notice).",
    action: "Stop dispensing the listed batch and return it through your distributor.",
    issuedOn: "2026-11-25",
  },
];

const RECALL_CLASS_RANK = { "Class I": 0, "Class II": 1, "Class III": 2 };

function sameProduct(notice, medicineName) {
  return (
    matchCatalogueItem({ medicineName }, { medicineName: notice.medicineName }) ===
    "brand"
  );
}

/**
 * For each catalogue item of a recalled product:
 *   "affected"     – its batch is listed (or the notice covers every batch)
 *   "check_batch"  – the catalogue has no batch number for it
 *   "not_affected" – a different batch
 */
export function matchRecallsToCatalogue(items, notices = TEST_RECALL_NOTICES) {
  const results = [];
  notices.forEach((notice) => {
    const batches = new Set((notice.batchNos || []).map((b) => b.trim().toUpperCase()));
    (items || []).forEach((item) => {
      if (!sameProduct(notice, item.medicineName)) return;
      const batch = String(item.batchNo || "").trim().toUpperCase();
      let status = "not_affected";
      if (!batches.size || batches.has(batch)) status = "affected";
      else if (!batch) status = "check_batch";
      results.push({ notice, item, status });
    });
  });
  return results.sort(
    (a, b) =>
      ["affected", "check_batch", "not_affected"].indexOf(a.status) -
        ["affected", "check_batch", "not_affected"].indexOf(b.status) ||
      (RECALL_CLASS_RANK[a.notice.recallClass] ?? 3) -
        (RECALL_CLASS_RANK[b.notice.recallClass] ?? 3),
  );
}

/** Recall notices for medicines a patient recorded (brand-level; they check the batch). */
export function recallsForMedicines(medicineNames, notices = TEST_RECALL_NOTICES) {
  const names = (medicineNames || []).filter(Boolean);
  return notices
    .map((notice) => ({
      notice,
      matches: names.filter(
        (name) =>
          brandKey(name) === brandKey(notice.medicineName) && sameProduct(notice, name),
      ),
    }))
    .filter((entry) => entry.matches.length);
}
