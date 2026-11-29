import { useCallback, useEffect, useRef, useState } from "react";
import { deduplicateMedicines } from "@/features/medicines/domain/medicineNormalization.js";
import { searchMedicinesPage } from "@/features/medicines/services/medicineRepository.js";

const publicErrorMessage =
  "Something went wrong while loading medicines. Please try again.";

export default function useMedicineSearch(initialStatus = "idle") {
  const [status, setStatus] = useState(initialStatus);
  const [medicine, setMedicine] = useState(null);
  const [medicines, setMedicines] = useState([]);
  const [error, setError] = useState("");
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const requestId = useRef(0);
  const activeTerm = useRef("");

  const reset = useCallback(() => {
    requestId.current += 1;
    setStatus("idle");
    setMedicine(null);
    setMedicines([]);
    setError("");
    setCursor(null);
    setHasMore(false);
    setIsLoadingMore(false);
    activeTerm.current = "";
  }, []);

  const search = useCallback(async (term) => {
    const normalizedTerm = term.trim();
    if (!normalizedTerm) {
      return;
    }

    const currentRequestId = ++requestId.current;
    activeTerm.current = normalizedTerm;
    setStatus("loading");
    setMedicine(null);
    setMedicines([]);
    setError("");
    setCursor(null);
    setHasMore(false);

    try {
      const page = await searchMedicinesPage(normalizedTerm);
      if (currentRequestId !== requestId.current) return;

      if (!page.medicines.length) {
        setStatus("no-results");
        return;
      }

      setMedicines(page.medicines);
      setMedicine(page.medicines[0]);
      setCursor(page.cursor);
      setHasMore(page.hasMore);
      setStatus("success");
    } catch (searchError) {
      if (currentRequestId !== requestId.current) return;
      if (import.meta.env.DEV) {
        console.error("Medicine search failed", searchError);
      }
      setError(publicErrorMessage);
      setStatus("error");
    }
  }, []);

  const loadMore = useCallback(async () => {
    if (!activeTerm.current || !cursor || !hasMore || isLoadingMore) return;
    const currentRequestId = ++requestId.current;
    setIsLoadingMore(true);
    try {
      const page = await searchMedicinesPage(activeTerm.current, { cursor });
      if (currentRequestId !== requestId.current) return;
      setMedicines((current) => {
        return deduplicateMedicines([...current, ...page.medicines]);
      });
      setCursor(page.cursor);
      setHasMore(page.hasMore);
    } catch (loadError) {
      if (currentRequestId !== requestId.current) return;
      if (import.meta.env.DEV) {
        console.error("Additional medicine results failed", loadError);
      }
      setError(publicErrorMessage);
    } finally {
      if (currentRequestId === requestId.current) setIsLoadingMore(false);
    }
  }, [cursor, hasMore, isLoadingMore]);

  useEffect(
    () => () => {
      requestId.current += 1;
    },
    [],
  );

  return {
    error,
    hasMore,
    isLoadingMore,
    loadMore,
    medicine,
    medicines,
    reset,
    search,
    status,
  };
}
