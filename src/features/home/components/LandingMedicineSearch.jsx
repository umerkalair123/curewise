import { Pill, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getMedicineDisplayName } from "@/features/medicines/domain/medicineFormatters.js";
import useMedicineSuggestions from "@/features/medicines/hooks/useMedicineSuggestions.js";
import Button from "@/shared/components/ui/Button.jsx";

export default function LandingMedicineSearch() {
  const [query, setQuery] = useState("");
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const { error, isLoading, suggestions } = useMedicineSuggestions(query);
  const navigate = useNavigate();

  const submitSearch = (searchTerm = query) => {
    const normalized = searchTerm.trim();
    if (normalized) {
      navigate(`/search-medicine?q=${encodeURIComponent(normalized)}`);
    }
  };

  const handleKeyDown = (event) => {
    if (!suggestions.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveSuggestionIndex((current) =>
        current < 0 ? 0 : (current + 1) % suggestions.length,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveSuggestionIndex(
        (current) => (current - 1 + suggestions.length) % suggestions.length,
      );
    } else if (event.key === "Enter" && activeSuggestionIndex >= 0) {
      event.preventDefault();
      navigate(`/medicine/${suggestions[activeSuggestionIndex].id}`);
    }
  };

  return (
    <form
      className="relative mt-8 max-w-2xl rounded-3xl border border-slate-200 bg-white p-3 shadow-soft"
      onSubmit={(event) => {
        event.preventDefault();
        submitSearch();
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row">
        <label className="sr-only" htmlFor="home-search">
          Search medicine
        </label>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input
            autoComplete="off"
            className="app-input pl-12"
            id="home-search"
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveSuggestionIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search by brand, generic name or ingredient"
            value={query}
          />
        </div>
        <Button disabled={!query.trim()} type="submit">
          Search
        </Button>
      </div>
      {query.trim().length >= 2 &&
      (suggestions.length || isLoading || error) ? (
        <div className="absolute left-3 right-3 top-[calc(100%-6px)] z-10 rounded-2xl border border-slate-200 bg-white p-2 shadow-soft">
          {isLoading ? (
            <p className="px-3 py-2 text-sm font-semibold text-muted">
              Searching medicines...
            </p>
          ) : null}
          {error ? (
            <p className="px-3 py-2 text-sm font-semibold text-rose-700">
              {error}
            </p>
          ) : null}
          {!isLoading && !error
            ? suggestions.map((medicine, index) => (
                <button
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left font-semibold text-ink hover:bg-brand-50 ${
                    activeSuggestionIndex === index ? "bg-brand-50" : ""
                  }`}
                  key={medicine.id}
                  onClick={() => navigate(`/medicine/${medicine.id}`)}
                  type="button"
                >
                  <Pill className="h-4 w-4 shrink-0 text-brand-700" />
                  <span className="break-words">
                    {getMedicineDisplayName(medicine)}
                    <span className="ml-2 text-sm font-normal text-muted">
                      {medicine.dosageForm || "Medicine"}
                    </span>
                  </span>
                </button>
              ))
            : null}
        </div>
      ) : null}
    </form>
  );
}
