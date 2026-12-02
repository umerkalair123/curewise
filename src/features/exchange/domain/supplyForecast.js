import {
  activeIngredients,
  formulaStrengths,
  formulasMatch,
  resolveFormula,
} from "./formulaMatching.js";

/**
 * Distributor supply intelligence: a transparent statistical model (no patient
 * or pharmacy-level stock data) that combines
 *   - open pharmacy requests, weighted by urgency,
 *   - the recent request trend (last 7 days vs. the 23 days before),
 *   - anonymous patient demand (already k-anonymised upstream),
 *   - the distributor's own stock,
 * into a shortage-risk score and a 30-day demand forecast per active formula.
 */

const URGENCY_WEIGHT = { critical: 25, urgent: 12, normal: 6 };
const DAY = 86400000;

function ingredientKey(formula) {
  return [...activeIngredients(formula)].sort().join(" + ");
}

function timeOf(request) {
  const value = request.createdAt?.toMillis
    ? request.createdAt.toMillis()
    : Date.parse(request.createdAtIso || request.createdAt || "");
  return Number.isFinite(value) ? value : null;
}

function quantityOf(request) {
  const value = Number.parseInt(String(request.quantity ?? "").trim(), 10);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function titleCase(text) {
  return text.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

export function riskLevel(score) {
  if (score >= 60) return "high";
  if (score >= 30) return "medium";
  return "low";
}

export function analyzeSupply({
  requests = [],
  demand = [],
  stock = [],
  now = new Date(),
}) {
  const groups = new Map();
  const groupFor = (formula, fallbackName) => {
    const key = ingredientKey(formula);
    if (!key) return null;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        formula: formula || fallbackName,
        brands: new Set(),
        openRequests: 0,
        critical: 0,
        urgent: 0,
        requestedUnits: 0,
        recentUnits: 0,
        priorUnits: 0,
        patientDemand: 0,
        patientDemandLastWeek: 0,
        myStock: 0,
        stockLines: 0,
        controlled: false,
        prescriptionOnly: false,
        cities: new Set(),
      });
    }
    const group = groups.get(key);
    // Prefer the most specific label (one that states a strength).
    if (formulaStrengths(formula).size > formulaStrengths(group.formula).size) {
      group.formula = formula;
    }
    return group;
  };

  const nowMs = now.getTime();
  requests.forEach((request) => {
    const formula =
      request.genericFormula || resolveFormula(request.medicineName, "");
    const group = groupFor(formula, request.medicineName);
    if (!group) return;
    const units = quantityOf(request);
    const at = timeOf(request);
    if (request.medicineName) group.brands.add(request.medicineName);
    if (request.city) group.cities.add(request.city);
    if (request.status === "open" || !request.status) {
      group.openRequests += 1;
      group.requestedUnits += units;
      if (request.urgency === "critical") group.critical += 1;
      else if (request.urgency === "urgent") group.urgent += 1;
    }
    if (at !== null) {
      if (nowMs - at <= 7 * DAY) group.recentUnits += units;
      else if (nowMs - at <= 30 * DAY) group.priorUnits += units;
    }
  });

  demand.forEach((entry) => {
    const formula = resolveFormula(entry.medicineName, entry.genericFormula);
    const group = groupFor(formula, entry.medicineName);
    if (!group) return;
    group.patientDemand += entry.count || 0;
    group.patientDemandLastWeek += entry.lastWeek || 0;
    if (entry.medicineName) group.brands.add(entry.medicineName);
  });

  const groupList = [...groups.values()];
  stock.forEach((line) => {
    const group = groupList.find((g) => formulasMatch(g.formula, line.formula));
    if (!group) return;
    group.myStock += Number(line.stockUnits) || 0;
    group.stockLines += 1;
    if (line.controlled) group.controlled = true;
    if (line.prescriptionRequired === "Rx") group.prescriptionOnly = true;
  });

  const rows = groupList.map((group) => {
    // Trend: daily rate in the last week vs. the 23 days before it, bounded.
    const recentRate = group.recentUnits / 7;
    const priorRate = group.priorUnits / 23;
    let trend = 1;
    if (priorRate > 0) trend = Math.min(2, Math.max(0.5, recentRate / priorRate));
    else if (recentRate > 0) trend = 1.5;
    const baseUnits = Math.max(group.requestedUnits, group.recentUnits + group.priorUnits);
    const forecast30 = Math.round(baseUnits * trend + group.patientDemand);
    const coverage = forecast30 > 0 ? group.myStock / forecast30 : null;

    let score =
      group.critical * URGENCY_WEIGHT.critical +
      group.urgent * URGENCY_WEIGHT.urgent +
      Math.max(0, group.openRequests - group.critical - group.urgent) *
        URGENCY_WEIGHT.normal +
      Math.min(group.patientDemand * 4, 30);
    if (forecast30 > 0 && (coverage ?? 0) < 1) score += 20;
    if (trend > 1.2) score += 10;
    score = Math.min(100, Math.round(score));

    const compliance = [];
    if (group.controlled) {
      compliance.push(
        "Controlled medicine: supply only against documented orders from licensed pharmacies and keep controlled-drug records. Forecasts are not a reason to push stock.",
      );
    } else if (group.prescriptionOnly) {
      compliance.push("Prescription-only: supply licensed pharmacies only, never patients directly.");
    }

    return {
      key: group.key,
      label: titleCase(group.formula),
      brands: [...group.brands].slice(0, 4),
      openRequests: group.openRequests,
      critical: group.critical,
      urgent: group.urgent,
      requestedUnits: group.requestedUnits,
      patientDemand: group.patientDemand,
      patientDemandLastWeek: group.patientDemandLastWeek,
      trend: Number(trend.toFixed(2)),
      forecast30,
      myStock: group.myStock,
      stocked: group.stockLines > 0,
      coverage: coverage === null ? null : Number(coverage.toFixed(2)),
      coverageDays:
        forecast30 > 0 ? Math.floor((group.myStock / forecast30) * 30) : null,
      controlled: group.controlled,
      score,
      risk: riskLevel(score),
      compliance,
    };
  });

  rows.sort((a, b) => b.score - a.score || b.forecast30 - a.forecast30);
  return {
    rows,
    totals: {
      openRequests: rows.reduce((sum, row) => sum + row.openRequests, 0),
      critical: rows.reduce((sum, row) => sum + row.critical, 0),
      highRisk: rows.filter((row) => row.risk === "high").length,
      patientDemand: rows.reduce((sum, row) => sum + row.patientDemand, 0),
      uncovered: rows.filter((row) => row.forecast30 > 0 && (row.coverage ?? 0) < 1).length,
    },
  };
}

/** Plain-language summary used when the AI summary service is unavailable. */
export function ruleBasedSummary(analysis) {
  const top = analysis.rows.filter((row) => row.risk !== "low").slice(0, 3);
  if (!top.length) {
    return {
      headline: "No formula currently shows elevated shortage risk.",
      bullets: ["Keep fulfilling open pharmacy requests in order of urgency."],
      source: "rule-based",
    };
  }
  return {
    headline: `${analysis.totals.highRisk} formula${
      analysis.totals.highRisk === 1 ? "" : "s"
    } at high shortage risk; ${analysis.totals.critical} critical pharmacy request${
      analysis.totals.critical === 1 ? "" : "s"
    } open.`,
    bullets: top.map((row) => {
      const cover =
        row.coverageDays === null
          ? "no forecast demand"
          : row.stocked
            ? `your stock covers about ${row.coverageDays} days`
            : "you do not stock it";
      return `${row.label}: forecast ${row.forecast30} units in 30 days, ${cover}${
        row.critical ? `, ${row.critical} critical request(s)` : ""
      }.`;
    }),
    source: "rule-based",
  };
}
