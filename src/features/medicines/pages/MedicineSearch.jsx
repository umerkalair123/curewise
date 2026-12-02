import {
  Bot,
  CheckCircle2,
  Clock,
  History,
  Lock,
  MessageSquare,
  Pill,
  Search,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useOptionalAuth } from "@/features/auth/context/AuthContext.jsx";
import AlternativesSection from "@/features/medicines/components/AlternativesSection.jsx";
import MedicalDisclaimer from "@/features/medicines/components/MedicalDisclaimer.jsx";
import MedicineAvailabilityPanel from "@/features/medicines/components/MedicineAvailabilityPanel.jsx";
import MedicineCard from "@/features/medicines/components/MedicineCard.jsx";
import MedicineDetailsDialog from "@/features/medicines/components/MedicineDetailsDialog.jsx";
import {
  DISPLAY_NOT_AVAILABLE,
  getFormattedDosageForm,
  getFormattedMedicineName,
  getGenericOrIngredient,
} from "@/features/medicines/domain/medicineFormatters.js";
import { normalizeMedicineName } from "@/features/medicines/domain/medicineNormalization.js";
import useMedicineAlternatives from "@/features/medicines/hooks/useMedicineAlternatives.js";
import useMedicineSearch from "@/features/medicines/hooks/useMedicineSearch.js";
import useMedicineSuggestions from "@/features/medicines/hooks/useMedicineSuggestions.js";
import {
  canKeepPrivateHistory,
  getSearchHistory,
  recordMedicineSearch,
} from "@/features/patient/services/prescriptionHistoryService.js";
import { saveEncryptedMedicineRecord } from "@/features/patient/services/userMedicineHistoryService.js";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SearchInput from "@/shared/components/ui/SearchInput.jsx";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";

export default function MedicineSearch() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const { showToast } = useOptionalToast();
  const currentUser = auth?.currentUser || null;
  const role = auth?.role || auth?.userProfile?.role || "user";

  const urlQuery = searchParams.get("q") || "";
  const searchSource = searchParams.get("from") || "search";
  const sourceScanId = searchParams.get("scan");
  const keepHistory = canKeepPrivateHistory(currentUser, role);
  const recordedSearchRef = useRef("");
  const [recentSearches, setRecentSearches] = useState([]);
  const initialQuery = urlQuery;
  const [query, setQuery] = useState(initialQuery);
  const [detailsMedicine, setDetailsMedicine] = useState(null);
  const [detailsIsAlternative, setDetailsIsAlternative] = useState(false);
  const {
    error: searchError,
    medicine: selectedMedicine,
    medicines,
    hasMore,
    isLoadingMore,
    loadMore,
    reset: resetSearch,
    search: runSearch,
    status,
  } = useMedicineSearch(initialQuery.trim() ? "loading" : "idle");
  const {
    alternatives,
    error: alternativesError,
    status: alternativesStatus,
  } = useMedicineAlternatives(selectedMedicine);
  const {
    clearSuggestions,
    isLoading: isLoadingSuggestions,
    suggestions,
  } = useMedicineSuggestions(query, urlQuery);

  useEffect(() => {
    setQuery(urlQuery);

    if (!urlQuery.trim()) {
      resetSearch();
      clearSuggestions();
      return;
    }

    runSearch(urlQuery);
  }, [clearSuggestions, resetSearch, runSearch, urlQuery]);

  // Private, encrypted search history (which medicines were searched and from where).
  useEffect(() => {
    const term = urlQuery.trim();
    if (!keepHistory || !term) return;
    const key = `${term.toLowerCase()}|${searchSource}`;
    if (recordedSearchRef.current === key) return;
    recordedSearchRef.current = key;
    recordMedicineSearch(currentUser, {
      term,
      source: searchSource,
      scanId: sourceScanId,
    }).catch(() => {});
  }, [currentUser, keepHistory, searchSource, sourceScanId, urlQuery]);

  useEffect(() => {
    if (!keepHistory || urlQuery.trim()) return undefined;
    let active = true;
    getSearchHistory(currentUser)
      .then((list) => {
        if (active) setRecentSearches(list.slice(0, 8));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser, keepHistory, urlQuery]);

  const submitSearch = () => {
    const term = query.trim();
    if (!term) {
      clearSearch();
      return;
    }

    if (normalizeMedicineName(term) === normalizeMedicineName(urlQuery)) {
      runSearch(term);
    } else {
      navigate(`/search-medicine?q=${encodeURIComponent(term)}`);
    }
    clearSuggestions();
  };

  const clearSearch = () => {
    setQuery("");
    clearSuggestions();
    resetSearch();
    navigate("/search-medicine", { replace: true });
  };

  const selectSuggestion = (medicine) => {
    clearSuggestions();
    navigate(
      `/search-medicine?q=${encodeURIComponent(getFormattedMedicineName(medicine))}`,
    );
  };

  const openDetails = (medicine, isAlternative) => {
    setDetailsMedicine(medicine);
    setDetailsIsAlternative(isAlternative);
  };

  const handleSaveMedicineDeclaration = async (medicine, declaration) => {
    if (!currentUser?.uid) {
      showToast("Sign in to save encrypted medicine records.", "error");
      return;
    }
    const medName = getFormattedMedicineName(medicine);
    const rawFormula = getGenericOrIngredient(medicine);
    const formula = rawFormula === DISPLAY_NOT_AVAILABLE ? "" : rawFormula;
    const rawForm = getFormattedDosageForm(medicine);
    const dosageForm = rawForm === DISPLAY_NOT_AVAILABLE ? "Tablet" : rawForm;

    try {
      await saveEncryptedMedicineRecord(currentUser, {
        medicineName: medName,
        brandName: medName,
        genericFormula: formula,
        dosageForm,
        declaration,
        source: "search",
      });
      const statusText =
        declaration === "taking"
          ? "Being Taken"
          : declaration === "in_progress"
            ? "Still in Progress"
            : "Just Searching";
      showToast(
        `Recorded "${medName}" as ${statusText} in your encrypted profile history.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not save encrypted record.", "error");
    }
  };

  const alternativeIds = new Set(alternatives.map((medicine) => medicine.id));
  const otherMatches = medicines
    .slice(1)
    .filter((medicine) => !alternativeIds.has(medicine.id));

  const selectedName = selectedMedicine
    ? getFormattedMedicineName(selectedMedicine)
    : "";
  const selectedRawFormula = selectedMedicine
    ? getGenericOrIngredient(selectedMedicine)
    : "";
  const selectedFormula =
    selectedRawFormula === DISPLAY_NOT_AVAILABLE ? "" : selectedRawFormula;
  const selectedStrength = selectedMedicine
    ? String(selectedMedicine.strengthText || selectedMedicine.strength || "")
    : "";
  const availabilityFormula = [
    selectedFormula,
    selectedStrength && !selectedFormula.includes(selectedStrength)
      ? selectedStrength
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <>
      <PageHeader
        description="Search by brand, generic name, or active formula to review medicine awareness, record brands you are taking in your encrypted history, or opt for a Pharmacist Consultation."
        title="Medicine & Formula Search"
      />

      <div className="app-card p-5 sm:p-6">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
          <SearchInput
            onChange={(value) => {
              setQuery(value);
              if (!value.trim()) {
                clearSearch();
              }
            }}
            onClear={clearSearch}
            onSubmit={submitSearch}
            placeholder="Search by brand, generic name or active ingredient"
            value={query}
          />
          <Button
            disabled={!query.trim()}
            isLoading={status === "loading"}
            onClick={submitSearch}
          >
            Search
          </Button>
        </div>

        {query.trim().length >= 2 &&
        (suggestions.length || isLoadingSuggestions) ? (
          <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
            {isLoadingSuggestions ? (
              <p className="px-3 py-2 text-sm font-semibold text-muted">
                Searching medicines...
              </p>
            ) : null}
            {!isLoadingSuggestions
              ? suggestions.map((medicine) => (
                  <button
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left font-semibold text-ink transition hover:bg-brand-50 focus:outline-none focus:ring-2 focus:ring-brand-500"
                    key={medicine.id}
                    onClick={() => selectSuggestion(medicine)}
                    type="button"
                  >
                    <Pill className="h-4 w-4 shrink-0 text-brand-700" />
                    <span className="break-words">
                      {getFormattedMedicineName(medicine)}
                    </span>
                  </button>
                ))
              : null}
          </div>
        ) : null}
      </div>

      <MedicalDisclaimer className="mt-6" />

      <div className="mt-8">
        {status === "idle" ? (
          <EmptyState
            icon={Search}
            message="Enter a medicine name to begin."
            title="Search for a medicine"
          />
        ) : null}

        {status === "idle" && recentSearches.length ? (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-muted">
              <History className="h-4 w-4" />
              Your recent searches
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {recentSearches.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() =>
                    navigate(
                      `/search-medicine?q=${encodeURIComponent(entry.term)}&from=history`,
                    )
                  }
                  className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800 hover:bg-brand-100"
                >
                  {entry.term}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {status === "loading" ? <LoadingSkeleton count={3} /> : null}

        {status === "error" ? (
          <ErrorMessage
            message={searchError}
            title="Medicine search unavailable"
          >
            <Button className="mt-3" onClick={() => runSearch(query)}>
              Try again
            </Button>
          </ErrorMessage>
        ) : null}

        {status === "no-results" ? (
          <EmptyState
            icon={Search}
            message="Try a different brand, generic name, ingredient, or therapeutic category."
            title="No medicines found."
          />
        ) : null}

        {status === "success" && selectedMedicine ? (
          <div className="grid gap-10">
            <section aria-labelledby="selected-medicine-heading">
              <h2
                className="mb-5 text-2xl font-extrabold text-ink"
                id="selected-medicine-heading"
              >
                Selected Medicine
              </h2>
              <MedicineCard
                medicine={selectedMedicine}
                onViewDetails={(medicine) => openDetails(medicine, false)}
                variant="selected"
              />

              {role !== "distributor" ? (
                <MedicineAvailabilityPanel
                  medicineName={selectedMedicine.name || selectedName}
                  genericFormula={availabilityFormula}
                  currentUser={currentUser}
                  userProfile={auth?.userProfile}
                  canConsult={role === "user"}
                />
              ) : null}

              {/* User Connection & Encrypted History Bar */}
              {role !== "distributor" && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
                  <div className="text-xs text-ink">
                    <span className="font-extrabold">Next Steps:</span> Ask
                    CureWise AI, opt for a Pharmacist Consultation, or record
                    this brand privately (AES-256-GCM + SHA-256) in your
                    history.
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/pharmacy-consultation?medicine=${encodeURIComponent(
                            selectedName,
                          )}&formula=${encodeURIComponent(selectedFormula)}`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
                    >
                      <MessageSquare className="h-3.5 w-3.5" />
                      Opt for Pharmacy Consultation
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        navigate(
                          `/ai-assistant?medicine=${encodeURIComponent(
                            selectedName,
                          )}&formula=${encodeURIComponent(selectedFormula)}`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-white px-3.5 py-2 text-xs font-bold text-brand-800 hover:bg-brand-100"
                    >
                      <Bot className="h-3.5 w-3.5" />
                      Ask AI Assistant
                    </button>
                    {role === "user" && currentUser?.uid ? (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveMedicineDeclaration(
                              selectedMedicine,
                              "taking",
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Record: Being Taken
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveMedicineDeclaration(
                              selectedMedicine,
                              "in_progress",
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-900 hover:bg-sky-100"
                        >
                          <Clock className="h-3.5 w-3.5" />
                          Still in Progress
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveMedicineDeclaration(
                              selectedMedicine,
                              "searching",
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          Just Searching
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              )}
            </section>

            <AlternativesSection
              alternatives={alternatives}
              error={alternativesError}
              onViewDetails={(medicine) => openDetails(medicine, true)}
              status={alternativesStatus}
            />

            {otherMatches.length ? (
              <section aria-labelledby="other-search-results-heading">
                <h2
                  className="mb-5 text-2xl font-extrabold text-ink"
                  id="other-search-results-heading"
                >
                  Other Matching Medicines
                </h2>
                <div className="grid items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {otherMatches.map((medicine) => (
                    <MedicineCard
                      key={medicine.id}
                      medicine={medicine}
                      onViewDetails={(record) => openDetails(record, false)}
                      variant="result"
                    />
                  ))}
                </div>
              </section>
            ) : null}

            {hasMore ? (
              <div className="flex justify-center">
                <Button isLoading={isLoadingMore} onClick={loadMore}>
                  Load More
                </Button>
              </div>
            ) : null}
            {searchError ? (
              <ErrorMessage
                message={searchError}
                title="More medicines could not be loaded"
              />
            ) : null}
          </div>
        ) : null}
      </div>

      <MedicineDetailsDialog
        isAlternative={detailsIsAlternative}
        isOpen={Boolean(detailsMedicine)}
        medicine={detailsMedicine}
        onClose={() => setDetailsMedicine(null)}
      />
    </>
  );
}
