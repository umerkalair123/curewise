import {
  AlertTriangle,
  BrainCircuit,
  Info,
  Loader2,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { getDemandInsights } from "@/shared/services/demandSignalService.js";
import { getDistributorCatalogue } from "../data/islamabadDistributorsData.js";
import { analyzeSupply, ruleBasedSummary } from "../domain/supplyForecast.js";
import { fetchSupplySummary } from "../services/supplyInsightsService.js";

const RISK_STYLE = {
  high: "bg-rose-100 text-rose-900",
  medium: "bg-amber-100 text-amber-900",
  low: "bg-emerald-100 text-emerald-900",
};

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className={`rounded-2xl border p-3.5 ${tone}`}>
      <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
    </div>
  );
}

/**
 * Distributor-only overview of open pharmacy requests, anonymous patient demand
 * and own stock: shortage risk, a 30-day forecast per formula, compliance flags,
 * and an optional AI-written briefing of the aggregate figures.
 */
export default function SupplyIntelligencePanel({ requests, distributor }) {
  const [demand, setDemand] = useState({ items: [], includesDemo: false });
  const [summary, setSummary] = useState(null);
  const [summaryState, setSummaryState] = useState("idle");
  const [summaryError, setSummaryError] = useState("");
  const controllerRef = useRef(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const viewerUid = distributor?.uid || null;
  const viewerSandbox = Boolean(distributor?.isSandbox);
  useEffect(() => {
    let active = true;
    getDemandInsights({
      city: distributor?.city || "Islamabad",
      viewer: viewerUid ? { uid: viewerUid, isSandbox: viewerSandbox } : null,
    })
      .then((result) => {
        if (active) setDemand(result);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [distributor?.city, viewerSandbox, viewerUid]);

  const analysis = useMemo(
    () =>
      analyzeSupply({
        requests,
        demand: demand.items,
        stock: getDistributorCatalogue(viewerUid),
      }),
    [demand.items, requests, viewerUid],
  );

  const generate = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setSummaryState("loading");
    setSummaryError("");
    try {
      const result = await fetchSupplySummary(analysis.rows, controller.signal);
      setSummary(result);
    } catch (err) {
      if (err?.name === "AbortError") return;
      setSummary(ruleBasedSummary(analysis));
      setSummaryError(err?.message || "AI summary unavailable.");
    }
    setSummaryState("done");
  };

  const rows = analysis.rows.slice(0, 10);

  return (
    <section
      aria-labelledby="supply-intelligence-heading"
      className="app-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-3xl">
          <h2
            id="supply-intelligence-heading"
            className="flex items-center gap-2 text-lg font-extrabold text-ink"
          >
            <BrainCircuit className="h-5 w-5 text-brand-700" aria-hidden="true" />
            Supply intelligence: shortage risk & 30-day demand
          </h2>
          <p className="mt-1 text-sm text-muted">
            Combines open pharmacy requests (weighted by urgency), the recent
            request trend, anonymous patient demand and your own stock. No
            patient identities or pharmacy stock levels are used.
          </p>
        </div>
        <Button
          icon={summaryState === "loading" ? Loader2 : BrainCircuit}
          isLoading={summaryState === "loading"}
          disabled={!analysis.rows.length || summaryState === "loading"}
          onClick={generate}
        >
          {summary ? "Refresh AI briefing" : "Generate AI briefing"}
        </Button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat icon={AlertTriangle} label="Critical requests" value={analysis.totals.critical} tone="border-rose-200 bg-rose-50 text-rose-900" />
        <Stat icon={TrendingUp} label="High-risk formulas" value={analysis.totals.highRisk} tone="border-amber-200 bg-amber-50 text-amber-900" />
        <Stat icon={Users} label="Patient demand (30 days)" value={analysis.totals.patientDemand} tone="border-sky-200 bg-sky-50 text-sky-900" />
        <Stat icon={ShieldCheck} label="Forecast not covered by your stock" value={analysis.totals.uncovered} tone="border-slate-200 bg-slate-50 text-slate-800" />
      </div>

      <div aria-live="polite" className="mt-4">
        {summary ? (
          <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-ink">
            <p className="font-extrabold">{summary.headline}</p>
            {summary.bullets?.length ? (
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {summary.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            ) : null}
            <p className="mt-2 text-[11px] text-muted">
              {summary.source === "gemini"
                ? "Written by Gemini from the aggregate figures below. Check before acting."
                : `Statistical summary shown because the AI briefing failed: ${summaryError}`}
            </p>
          </div>
        ) : null}
      </div>

      {rows.length ? (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-slate-200">
          <table className="w-full min-w-[760px] border-collapse text-left text-sm">
            <caption className="sr-only">
              Shortage risk and 30-day demand forecast per active formula
            </caption>
            <thead className="bg-brand-50 text-xs font-bold uppercase text-muted">
              <tr>
                <th scope="col" className="px-3 py-2.5">Formula</th>
                <th scope="col" className="px-3 py-2.5">Risk</th>
                <th scope="col" className="px-3 py-2.5">Open requests</th>
                <th scope="col" className="px-3 py-2.5">Patient demand</th>
                <th scope="col" className="px-3 py-2.5">30-day forecast</th>
                <th scope="col" className="px-3 py-2.5">Your stock</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key} className="border-t border-slate-200 align-top">
                  <th scope="row" className="px-3 py-2.5 font-bold text-ink">
                    {row.label}
                    {row.brands.length ? (
                      <span className="block text-xs font-normal text-muted">
                        {row.brands.join(", ")}
                      </span>
                    ) : null}
                    {row.compliance.map((note) => (
                      <span key={note} className="mt-1 flex items-start gap-1 text-[11px] font-semibold text-amber-900">
                        <Info className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                        {note}
                      </span>
                    ))}
                  </th>
                  <td className="px-3 py-2.5">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold capitalize ${RISK_STYLE[row.risk]}`}>
                      {row.risk} ({row.score})
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-ink">
                    {row.openRequests}
                    {row.critical || row.urgent ? (
                      <span className="block text-xs text-muted">
                        {[row.critical ? `${row.critical} critical` : "", row.urgent ? `${row.urgent} urgent` : ""]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-ink">
                    {row.patientDemand}
                    {row.patientDemandLastWeek ? (
                      <span className="block text-xs text-muted">
                        {row.patientDemandLastWeek} this week
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2.5 text-ink">
                    {row.forecast30} units
                    <span className="block text-xs text-muted">
                      trend ×{row.trend}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-ink">
                    {row.stocked ? (
                      <>
                        {row.myStock} units
                        {row.coverageDays !== null ? (
                          <span
                            className={`block text-xs ${
                              row.coverage < 1 ? "font-bold text-rose-800" : "text-muted"
                            }`}
                          >
                            ~{row.coverageDays} days of cover
                          </span>
                        ) : null}
                      </>
                    ) : (
                      <span className="text-muted">Not stocked</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-sm text-muted">
          No open requests or patient demand to analyse yet.
        </p>
      )}

      <p className="mt-3 text-[11px] leading-5 text-muted">
        Forecast = requested units adjusted by the 7-day trend (×0.5–×2) plus
        anonymous patient alerts; medicines asked for by fewer than 2 patients
        are hidden.
        {demand.includesDemo ? " Includes demo demand data (sandbox)." : ""}{" "}
        Supply licensed pharmacies only, against their orders, with Form 2A
        warranty and batch/expiry checks.
      </p>
    </section>
  );
}
