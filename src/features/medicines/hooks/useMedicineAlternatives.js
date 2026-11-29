import { useEffect, useRef, useState } from "react";
import {
  deduplicateMedicines,
  isSameMedicine,
} from "@/features/medicines/domain/medicineNormalization.js";
import { getMedicineAlternatives } from "@/features/medicines/services/medicineAlternativeService.js";

export default function useMedicineAlternatives(medicine) {
  const [alternatives, setAlternatives] = useState([]);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");
  const requestId = useRef(0);

  useEffect(() => {
    if (!medicine) {
      requestId.current += 1;
      setAlternatives([]);
      setStatus("idle");
      setError("");
      return undefined;
    }

    const currentRequestId = ++requestId.current;
    setStatus("loading");
    setError("");

    getMedicineAlternatives(medicine)
      .then((records) => {
        if (currentRequestId !== requestId.current) return;

        const uniqueAlternatives = deduplicateMedicines(
          records.filter(
            (record) =>
              record?.id !== medicine?.id && !isSameMedicine(record, medicine),
          ),
        ).slice(0, 5);

        setAlternatives(uniqueAlternatives);
        setStatus("success");
      })
      .catch((alternativeError) => {
        if (currentRequestId !== requestId.current) return;
        if (import.meta.env.DEV) {
          console.error("Medicine alternatives failed", alternativeError);
        }
        setAlternatives([]);
        setError("Please try again.");
        setStatus("error");
      });

    return () => {
      requestId.current += 1;
    };
  }, [medicine]);

  return { alternatives, error, status };
}
