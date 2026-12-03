import {
  AlertTriangle,
  ArrowRightLeft,
  Bell,
  CheckCircle2,
  Clock,
  Loader2,
  MapPin,
  MessageSquare,
  Store,
} from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getMedicineAvailability,
  requestMedicineAvailabilityUpdate,
} from "@/features/patient/services/pharmacyConsultationService.js";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";

function PharmacyRow({ pharmacy, onConsult }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
          <Store className="h-4 w-4 shrink-0 text-brand-700" />
          <span className="truncate">{pharmacy.pharmacyName}</span>
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" />
            {[pharmacy.sector, pharmacy.city].filter(Boolean).join(", ")}
          </span>
          {pharmacy.hours ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              {pharmacy.hours}
            </span>
          ) : null}
        </p>
      </div>
      {onConsult && pharmacy.pharmacyId ? (
        <button
          type="button"
          onClick={() => onConsult(pharmacy)}
          className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-800 hover:bg-brand-100"
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Ask this pharmacy
        </button>
      ) : null}
    </li>
  );
}

/**
 * "Where can I get it?" for the selected medicine: verified pharmacies that stock
 * this brand and, if it is unavailable, pharmacies that stock a same-formula
 * alternative. Stock counts and prices stay private to pharmacies.
 */
export default function MedicineAvailabilityPanel({
  medicineName,
  genericFormula,
  currentUser,
  userProfile,
  canConsult,
}) {
  const navigate = useNavigate();
  const { showToast } = useOptionalToast();
  const [state, setState] = useState({ status: "loading", data: null });
  const [subscribing, setSubscribing] = useState(false);
  const city = userProfile?.city || "Islamabad";
  const uid = currentUser?.uid || null;
  const isSandbox = Boolean(currentUser?.isSandbox);

  useEffect(() => {
    let active = true;
    setState({ status: "loading", data: null });
    getMedicineAvailability({
      currentUser: uid ? { uid, isSandbox } : null,
      medicineName,
      genericFormula,
      city,
    })
      .then((data) => {
        if (active) setState({ status: "ready", data });
      })
      .catch(() => {
        if (active) setState({ status: "error", data: null });
      });
    return () => {
      active = false;
    };
  }, [city, genericFormula, isSandbox, medicineName, uid]);

  const consult = (pharmacy, name = medicineName, formula = genericFormula) =>
    navigate(
      `/pharmacy-consultation?medicine=${encodeURIComponent(name)}&formula=${encodeURIComponent(
        formula || "",
      )}&pharmacy=${encodeURIComponent(pharmacy.pharmacyId)}`,
    );

  const subscribe = async () => {
    if (!currentUser?.uid) {
      showToast("Sign in to get availability alerts.", "error");
      return;
    }
    setSubscribing(true);
    try {
      await requestMedicineAvailabilityUpdate({
        currentUser,
        userProfile,
        medicineName,
        genericFormula,
      });
      showToast(
        `We'll alert you when a pharmacy lists ${medicineName}. Alerts are re-checked each time you open Pharmacy Consultation.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not set up the alert.", "error");
    } finally {
      setSubscribing(false);
    }
  };

  const data = state.data;
  const available = data?.brandPharmacies?.length > 0;
  const alternatives = data?.alternatives || [];

  return (
    <section
      aria-labelledby="medicine-availability-heading"
      className="mt-4 rounded-2xl border border-slate-200 bg-white/80 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="medicine-availability-heading"
          className="flex items-center gap-2 text-base font-extrabold text-ink"
        >
          <MapPin className="h-5 w-5 text-brand-700" />
          Where to get it in Pakistan
        </h3>
        {data ? (
          <span className="text-xs text-muted">
            Checked {data.networkSize} verified pharmacies (Islamabad network)
          </span>
        ) : null}
      </div>

      {state.status === "loading" ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking pharmacies…
        </p>
      ) : null}

      {state.status === "error" ? (
        <p className="mt-3 text-sm text-rose-700">
          Pharmacy availability could not be checked right now.
        </p>
      ) : null}

      {state.status === "ready" ? (
        <>
          {available ? (
            <div className="mt-3">
              <p className="flex items-center gap-1.5 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-4 w-4" />
                Available at {data.brandPharmacies.length} pharmac
                {data.brandPharmacies.length === 1 ? "y" : "ies"}
              </p>
              <ul className="mt-2 grid gap-2 md:grid-cols-2">
                {data.brandPharmacies.map((pharmacy) => (
                  <PharmacyRow
                    key={pharmacy.pharmacyId || pharmacy.pharmacyName}
                    pharmacy={pharmacy}
                    onConsult={canConsult ? (p) => consult(p) : null}
                  />
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              {medicineName} is not in stock at any network pharmacy right now.
            </p>
          )}

          {alternatives.length ? (
            <div className="mt-4">
              <p className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <ArrowRightLeft className="h-4 w-4 text-brand-700" />
                {available
                  ? "Same-formula alternatives also in stock"
                  : "Alternatives with the same formula you can find instead"}
              </p>
              <p className="mt-0.5 text-xs text-muted">
                Same active ingredient and strength. Ask your doctor or
                pharmacist before switching brands.
              </p>
              <div className="mt-2 grid gap-3">
                {alternatives.map((alt) => (
                  <div
                    key={alt.medicineName}
                    className="rounded-xl border border-brand-100 bg-brand-50/40 p-3"
                  >
                    <p className="text-sm font-extrabold text-ink">
                      {alt.medicineName}
                      {alt.genericName ? (
                        <span className="ml-2 text-xs font-semibold text-brand-700">
                          {alt.genericName}
                        </span>
                      ) : null}
                    </p>
                    <ul className="mt-2 grid gap-2 md:grid-cols-2">
                      {alt.pharmacies.map((pharmacy) => (
                        <PharmacyRow
                          key={pharmacy.pharmacyId || pharmacy.pharmacyName}
                          pharmacy={pharmacy}
                          onConsult={
                            canConsult
                              ? (p) =>
                                  consult(p, alt.medicineName, alt.genericName)
                              : null
                          }
                        />
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : !available ? (
            <p className="mt-3 text-sm text-muted">
              No network pharmacy lists a same-formula alternative either.
            </p>
          ) : null}

          {!available && canConsult ? (
            <button
              type="button"
              onClick={subscribe}
              disabled={subscribing}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            >
              <Bell className="h-3.5 w-3.5" />
              Alert me when {medicineName} is available
            </button>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
