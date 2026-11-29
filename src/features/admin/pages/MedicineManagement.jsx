import { Pill, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import DataTable from "@/shared/components/ui/DataTable.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import SearchInput from "@/shared/components/ui/SearchInput.jsx";
import useDebouncedValue from "@/shared/hooks/useDebouncedValue.js";
import { getAdminMedicines } from "@/features/medicines/services/adminMedicineRepository.js";
import {
  formatClassification,
  getFormattedDosageForm,
  getFormattedGenericName,
  getFormattedManufacturer,
  getFormattedMedicineName,
  getFormattedPrice,
  getFormattedStrength,
  getMarketLabel,
  NOT_AVAILABLE,
} from "@/features/medicines/domain/medicineFormatters.js";
import { deduplicateMedicines } from "@/features/medicines/domain/medicineNormalization.js";

const publicErrorMessage =
  "We could not load the medicine information. Please try again.";

const columns = [
  {
    key: "name",
    label: "Medicine",
    render: (medicine) => getFormattedMedicineName(medicine),
  },
  {
    key: "genericName",
    label: "Generic",
    render: (medicine) => getFormattedGenericName(medicine),
  },
  {
    key: "strengthText",
    label: "Strength",
    render: (medicine) => getFormattedStrength(medicine),
  },
  {
    key: "dosageForm",
    label: "Form",
    render: (medicine) => getFormattedDosageForm(medicine),
  },
  {
    key: "manufacturerName",
    label: "Manufacturer",
    render: (medicine) => getFormattedManufacturer(medicine),
  },
  {
    key: "therapeuticClass",
    label: "Therapeutic class",
    render: (medicine) => formatClassification(medicine.therapeuticClass),
  },
  {
    key: "price",
    label: "Price",
    render: (medicine) => getFormattedPrice(medicine),
  },
  {
    key: "market",
    label: "Market",
    render: (medicine) => getMarketLabel(medicine) || NOT_AVAILABLE,
  },
  {
    key: "actions",
    label: "Actions",
    render: (medicine) => (
      <Button
        as={Link}
        to={`/admin/medicines/${medicine.id}`}
        variant="secondary"
      >
        Details
      </Button>
    ),
  },
];

export default function MedicineManagement() {
  const [search, setSearch] = useState("");
  const [marketFilter, setMarketFilter] = useState("");
  const [status, setStatus] = useState("loading");
  const [medicines, setMedicines] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    let ignore = false;

    setStatus("loading");
    setError("");

    getAdminMedicines({
      search: debouncedSearch,
      pageSize: 25,
      market: marketFilter,
    })
      .then((result) => {
        if (!ignore) {
          setMedicines(result.medicines);
          setNextCursor(result.nextCursor);
          setHasMore(result.hasMore);
          setStatus("success");
        }
      })
      .catch((caughtError) => {
        if (!ignore) {
          setMedicines([]);
          setNextCursor(null);
          setHasMore(false);
          if (import.meta.env.DEV) {
            console.error("Medicine management failed", caughtError);
          }
          setError(publicErrorMessage);
          setStatus("error");
        }
      });

    return () => {
      ignore = true;
    };
  }, [debouncedSearch, marketFilter]);

  const loadMore = async () => {
    if (!nextCursor || isLoadingMore) {
      return;
    }

    setIsLoadingMore(true);
    setError("");

    try {
      const result = await getAdminMedicines({
        search: debouncedSearch,
        pageSize: 25,
        cursor: nextCursor,
        market: marketFilter,
      });
      setMedicines((current) =>
        deduplicateMedicines([...current, ...result.medicines]),
      );
      setNextCursor(result.nextCursor);
      setHasMore(result.hasMore);
    } catch (caughtError) {
      if (import.meta.env.DEV) {
        console.error("Loading more medicines failed", caughtError);
      }
      setError(publicErrorMessage);
    } finally {
      setIsLoadingMore(false);
    }
  };

  return (
    <>
      <PageHeader
        actions={
          <Button disabled icon={Pill} variant="secondary">
            Read-only catalogue
          </Button>
        }
        description="Review medicine information available in the CureWise catalogue."
        title="Medicine Management"
      />
      <SafetyNotice>
        Medicine management is read-only in the current implementation. Add,
        edit, delete and approval workflows are not active yet.
      </SafetyNotice>

      <div className="mt-6 app-card p-5">
        <SearchInput
          label="Search medicines"
          onChange={setSearch}
          onClear={() => setSearch("")}
          placeholder="Search medicines by name"
          value={search}
        />
        <div className="mt-4 grid gap-4 md:max-w-md">
          <label className="grid gap-2 text-sm font-bold text-muted">
            Market
            <select
              className="app-input"
              onChange={(event) => setMarketFilter(event.target.value)}
              value={marketFilter}
            >
              <option value="">All markets</option>
              <option value="Bangladesh">Bangladesh</option>
              <option value="Pakistan">Pakistan</option>
            </select>
          </label>
        </div>
      </div>

      <div className="mt-6">
        {status === "loading" ? <LoadingSkeleton count={6} /> : null}

        {status === "error" ? (
          <ErrorMessage
            message={error}
            title="Medicine information could not be loaded"
          />
        ) : null}

        {status === "success" && medicines.length ? (
          <>
            <DataTable
              columns={columns}
              emptyMessage="No medicines were found."
              rows={medicines}
            />
            {error ? (
              <div className="mt-4">
                <ErrorMessage
                  message={error}
                  title="More medicines could not be loaded"
                />
              </div>
            ) : null}
            {hasMore ? (
              <div className="mt-5 flex justify-center">
                <Button
                  isLoading={isLoadingMore}
                  onClick={loadMore}
                  variant="secondary"
                >
                  Load more medicines
                </Button>
              </div>
            ) : null}
          </>
        ) : null}

        {status === "success" && !medicines.length ? (
          <EmptyState
            description="No medicines matched the current search."
            icon={Search}
            message="Try another medicine name."
            title="No medicines found"
          />
        ) : null}
      </div>
    </>
  );
}
