import { describe, expect, it } from "vitest";
import {
  matchRecallsToCatalogue,
  recallsForMedicines,
} from "@/features/exchange/domain/recalls.js";
import {
  analyzeSupply,
  ruleBasedSummary,
} from "@/features/exchange/domain/supplyForecast.js";

describe("Distributor Supply Intelligence & Recall Matching", () => {
  it("computes shortage risk, 30-day demand forecast, and controlled-drug compliance notes", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const analysis = analyzeSupply({
      now,
      requests: [
        {
          id: "r1",
          medicineName: "Ventolin Evohaler 100mcg Inhaler",
          genericFormula: "Salbutamol 100mcg",
          quantity: "30",
          urgency: "critical",
          status: "open",
          createdAtIso: "2026-12-01T10:00:00Z",
        },
        {
          id: "r2",
          medicineName: "Alprazolam 0.5mg",
          genericFormula: "Alprazolam 0.5mg",
          quantity: "10",
          urgency: "normal",
          status: "open",
          createdAtIso: "2026-11-30T10:00:00Z",
        },
      ],
      demand: [
        {
          medicineName: "Ventolin Evohaler 100mcg Inhaler",
          genericFormula: "Salbutamol 100mcg",
          count: 6,
          lastWeek: 4,
        },
      ],
      stock: [
        {
          formula: "Salbutamol 100mcg",
          stockUnits: 12,
          controlled: false,
          prescriptionRequired: "Rx",
        },
        {
          formula: "Alprazolam 0.5mg",
          stockUnits: 40,
          controlled: true,
          prescriptionRequired: "Rx",
        },
      ],
    });

    expect(analysis.totals.critical).toBe(1);
    expect(analysis.totals.highRisk).toBe(1);
    const salbutamol = analysis.rows.find((r) =>
      r.label.toLowerCase().includes("salbutamol"),
    );
    expect(salbutamol.risk).toBe("high");
    expect(salbutamol.forecast30).toBeGreaterThan(30);

    const alprazolam = analysis.rows.find((r) =>
      r.label.toLowerCase().includes("alprazolam"),
    );
    expect(alprazolam.controlled).toBe(true);
    expect(alprazolam.compliance[0]).toMatch(/Controlled medicine/i);

    const summary = ruleBasedSummary(analysis);
    expect(summary.headline).toMatch(/high shortage risk/i);
    expect(summary.bullets.length).toBeGreaterThan(0);
  });

  it("matches batch recalls for pharmacy catalogues and brand-level recalls for patient records", () => {
    const catalogueMatches = matchRecallsToCatalogue([
      { medicineName: "Calamox 625mg Tablet", batchNo: "CLM-118" },
      { medicineName: "Risek 20mg Capsule", batchNo: "" },
      { medicineName: "Panadol 500mg Tablet", batchNo: "PND-441" },
    ]);

    expect(catalogueMatches).toHaveLength(2);
    expect(catalogueMatches[0].status).toBe("affected");
    expect(catalogueMatches[1].status).toBe("check_batch");

    const patientAlerts = recallsForMedicines([
      "Calamox 625mg Tablet",
      "Panadol 500mg Tablet",
    ]);
    expect(patientAlerts).toHaveLength(1);
    expect(patientAlerts[0].notice.id).toBe("rcl-test-001");
  });
});
