import { useCallback, useEffect, useRef, useState } from "react";
import { normalizeMedicineName } from "@/features/medicines/domain/medicineNormalization.js";
import { getMedicineSuggestions } from "@/features/medicines/services/medicineRepository.js";
import useDebouncedValue from "@/shared/hooks/useDebouncedValue.js";

export default function useMedicineSuggestions(query, activeSearchQuery = "") {
  const [suggestions, setSuggestions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const debouncedQuery = useDebouncedValue(query, 300);

  useEffect(() => {
    const normalized = debouncedQuery.trim();
    if (
      normalized.length < 2 ||
      normalizeMedicineName(normalized) ===
        normalizeMedicineName(activeSearchQuery)
    ) {
      requestId.current += 1;
      setSuggestions([]);
      setIsLoading(false);
      setError("");
      return undefined;
    }

    const currentRequestId = ++requestId.current;
    setIsLoading(true);
    setError("");
    getMedicineSuggestions(normalized)
      .then((records) => {
        if (currentRequestId === requestId.current) {
          setSuggestions(records);
        }
      })
      .catch(() => {
        if (currentRequestId === requestId.current) {
          setSuggestions([]);
          setError("Medicine suggestions could not be loaded.");
        }
      })
      .finally(() => {
        if (currentRequestId === requestId.current) {
          setIsLoading(false);
        }
      });

    return () => {
      requestId.current += 1;
    };
  }, [activeSearchQuery, debouncedQuery]);

  const clearSuggestions = useCallback(() => {
    requestId.current += 1;
    setSuggestions([]);
    setIsLoading(false);
    setError("");
  }, []);

  return { clearSuggestions, error, isLoading, suggestions };
}
