import { Pill, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import AlternativesSection from "@/features/medicines/components/AlternativesSection.jsx";
import MedicineCard from "@/features/medicines/components/MedicineCard.jsx";
import MedicalDisclaimer from "@/features/medicines/components/MedicalDisclaimer.jsx";
import MedicineDetailsDialog from "@/features/medicines/components/MedicineDetailsDialog.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SearchInput from "@/shared/components/ui/SearchInput.jsx";
import useMedicineAlternatives from "@/features/medicines/hooks/useMedicineAlternatives.js";
import useMedicineSearch from "@/features/medicines/hooks/useMedicineSearch.js";
import useMedicineSuggestions from "@/features/medicines/hooks/useMedicineSuggestions.js";
import { getFormattedMedicineName } from "@/features/medicines/domain/medicineFormatters.js";
import { normalizeMedicineName } from "@/features/medicines/domain/medicineNormalization.js";

export default function MedicineSearch() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlQuery = searchParams.get("q") || "";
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

  const alternativeIds = new Set(alternatives.map((medicine) => medicine.id));
  const otherMatches = medicines
    .slice(1)
    .filter((medicine) => !alternativeIds.has(medicine.id));

  return (
    <>
      <PageHeader
        description="Search by brand, generic name, or active ingredient to review medicine information and possible alternatives."
        title="Medicine Search"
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
