import { FlaskConical, Info, Pill, Search, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { searchSyntheticPakistanMedicines } from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import Button from "@/shared/components/ui/Button.jsx";
import { brandKey, formulasMatch } from "../domain/formulaMatching.js";
import { PAKISTAN_SYNTHETIC_MEDICINES } from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import { getSupplierCatalogue } from "../data/islamabadDistributorsData.js";

const PRESETS = [
  "Ventolin Evohaler 100mcg",
  "Humulin 70/30",
  "Augmentin 625mg",
  "Risek 20mg",
];

/**
 * Shortage sourcing for a pharmacy: identify the active formula of a short medicine,
 * list DRAP-registered Pakistani brands with the same formula and strength, and
 * request either from DSL-licensed distributors. Stock is only ever sourced through
 * licensed distributors; pharmacy-to-pharmacy transfers are not offered.
 */
export default function CriticalShortageFinder({
  initialMedicine = "",
  initialFormula = "",
  onOpenDistributorRequest,
}) {
  const [queryText, setQueryText] = useState(
    initialMedicine || initialFormula || "",
  );

  useEffect(() => {
    if (initialMedicine || initialFormula) {
      setQueryText(initialMedicine || initialFormula);
    }
  }, [initialMedicine, initialFormula]);

  const { matched, formula, equivalents } = useMemo(() => {
    const text = queryText.trim();
    if (!text) return { matched: null, formula: "", equivalents: [] };
    const hit = searchSyntheticPakistanMedicines(text, 1)[0] || null;
    const resolved =
      initialFormula && !hit
        ? initialFormula
        : hit
          ? [hit.genericName, hit.strengthText].filter(Boolean).join(" ")
          : "";
    const list = resolved
      ? PAKISTAN_SYNTHETIC_MEDICINES.filter((m) =>
          formulasMatch(resolved, `${m.genericName} ${m.strengthText}`),
        )
      : [];
    return { matched: hit, formula: resolved, equivalents: list };
  }, [initialFormula, queryText]);

  const supplierByMedId = useMemo(
    () => new Map(getSupplierCatalogue().map((entry) => [entry.id, entry])),
    [],
  );

  const searchedBrand = brandKey(queryText);
  const requestFor = (medicineName, genericFormula, notes) =>
    onOpenDistributorRequest({
      medicineName,
      genericFormula,
      quantity: "30",
      urgency: "critical",
      notes,
    });

  return (
    <div className="space-y-5">
      <div className="app-card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h2 className="text-lg font-extrabold text-ink">
              Shortage sourcing
            </h2>
            <p className="mt-1 text-sm text-muted">
              Find the active formula of a medicine you are short of, see the
              registered Pakistani brands with the same formula and strength,
              and request any of them from DSL-licensed distributors.
            </p>
          </div>
          <Button
            icon={Truck}
            disabled={!queryText.trim() || !formula}
            onClick={() =>
              requestFor(
                matched?.name || queryText.trim(),
                formula,
                `[CRITICAL SHORTAGE — ISLAMABAD] Urgent supply needed for ${
                  matched?.name || queryText.trim()
                } (${formula}). Registered same-formula brands with Form 2A warranty accepted.`,
              )
            }
          >
            Request Distributor (Critical Demand)
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-muted" />
            <input
              className="app-input pl-10"
              aria-label="Short medicine or formula"
              placeholder="Out-of-stock brand or formula (e.g. Ventolin, Humulin 70/30)"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
            />
          </div>
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setQueryText(preset)}
              className="rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100"
            >
              {preset}
            </button>
          ))}
        </div>

        {queryText.trim() ? (
          formula ? (
            <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-extrabold text-emerald-900">
              <FlaskConical className="h-4 w-4 text-emerald-700" />
              Matched Active Generic Formula: {formula}
            </div>
          ) : (
            <p className="mt-4 flex items-center gap-2 text-xs text-amber-800">
              <Info className="h-4 w-4" />
              This medicine is not in the Pakistani medicine database. Enter its
              formula in a distributor request so distributors can match it.
            </p>
          )
        ) : null}
      </div>

      <section className="app-card p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <Pill className="h-5 w-5 text-brand-700" />
          <h3 className="text-base font-extrabold text-ink">
            Registered same-formula brands ({equivalents.length})
          </h3>
        </div>
        <p className="mt-1 text-xs text-muted">
          Same active ingredient and strength. Dispensing a different brand
          still needs the prescriber&apos;s or pharmacist&apos;s judgement.
        </p>

        {equivalents.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-slate-200 p-6 text-center text-xs text-muted">
            Type a Pakistani brand or active salt above to see registered
            formula equivalents.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {equivalents.map((med) => {
              const isSearched = brandKey(med.name) === searchedBrand;
              const supplierEntry = supplierByMedId.get(med.id);
              const inStockOffers = (supplierEntry?.offers || []).filter(
                (o) => o.inStock,
              );
              return (
                <div
                  key={med.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-extrabold text-ink">
                      {med.name}
                      {isSearched ? (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                          Searched brand
                        </span>
                      ) : null}
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-brand-700">
                      {med.genericName} {med.strengthText}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {med.manufacturerName} • {med.dosageForm} • MRP PKR{" "}
                      {med.price}
                    </p>
                    <p className="mt-1.5 text-xs font-semibold">
                      {inStockOffers.length ? (
                        <span className="text-emerald-800">
                          In stock at:{" "}
                          {inStockOffers
                            .map(
                              (o) =>
                                `${o.distributorName} (PKR ${o.wholesalePrice})`,
                            )
                            .join(" · ")}
                        </span>
                      ) : (
                        <span className="text-rose-700">
                          Currently out of stock at Islamabad distributors
                        </span>
                      )}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    icon={Truck}
                    onClick={() =>
                      requestFor(
                        med.name,
                        [med.genericName, med.strengthText]
                          .filter(Boolean)
                          .join(" "),
                        `[CRITICAL SHORTAGE — ISLAMABAD] Urgent supply of ${med.name} (${med.genericName} ${med.strengthText}) with Form 2A warranty.`,
                      )
                    }
                  >
                    Request this brand
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
