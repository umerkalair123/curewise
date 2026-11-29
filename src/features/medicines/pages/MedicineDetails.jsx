import { ArrowLeft, Pill, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import AlternativesSection from "@/features/medicines/components/AlternativesSection.jsx";
import MedicineDetailsContent from "@/features/medicines/components/MedicineDetailsContent.jsx";
import MedicineDetailsDialog from "@/features/medicines/components/MedicineDetailsDialog.jsx";
import MedicalDisclaimer from "@/features/medicines/components/MedicalDisclaimer.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import LoadingSpinner from "@/shared/components/ui/LoadingSpinner.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { getMedicineById } from "@/features/medicines/services/medicineRepository.js";
import { getFormattedMedicineName } from "@/features/medicines/domain/medicineFormatters.js";
import useMedicineAlternatives from "@/features/medicines/hooks/useMedicineAlternatives.js";

const publicErrorMessage =
  "We could not load the medicine information. Please try again.";

export default function MedicineDetails() {
  const { id } = useParams();
  const location = useLocation();
  const isAdminView = location.pathname.startsWith("/admin/");
  const searchPath = isAdminView ? "/admin/medicines" : "/search-medicine";
  const [medicine, setMedicine] = useState(null);
  const [status, setStatus] = useState("loading");
  const [dialogMedicine, setDialogMedicine] = useState(null);
  const {
    alternatives,
    error: alternativesError,
    status: alternativesStatus,
  } = useMedicineAlternatives(medicine);

  useEffect(() => {
    let ignore = false;
    setStatus("loading");

    getMedicineById(id)
      .then((record) => {
        if (!ignore) {
          setMedicine(record);
          setStatus(record ? "success" : "not-found");
        }
      })
      .catch((error) => {
        if (!ignore) {
          if (import.meta.env.DEV) {
            console.error("Medicine details failed", error);
          }
          setMedicine(null);
          setStatus("error");
        }
      });

    return () => {
      ignore = true;
    };
  }, [id]);

  if (status === "loading") {
    return <LoadingSpinner label="Loading medicine details" />;
  }

  if (status === "error") {
    return (
      <ErrorMessage
        message={publicErrorMessage}
        title="Medicine information could not be loaded"
      />
    );
  }

  if (status === "not-found" || !medicine) {
    return (
      <EmptyState
        icon={Pill}
        message="Search for another medicine."
        title="Medicine not found"
      >
        <Button as={Link} to={searchPath}>
          Back to search
        </Button>
      </EmptyState>
    );
  }

  return (
    <>
      <Link
        className="mb-6 inline-flex items-center gap-2 font-semibold text-muted"
        to={searchPath}
      >
        <ArrowLeft className="h-4 w-4" />
        Back to search
      </Link>

      <PageHeader
        actions={
          <Button as={Link} icon={Search} to={searchPath} variant="secondary">
            Search another medicine
          </Button>
        }
        description="Medicine information for general awareness."
        icon={Pill}
        title={getFormattedMedicineName(medicine)}
      />

      <div className="mt-6 app-card p-6 md:p-7">
        <MedicineDetailsContent medicine={medicine} />
      </div>

      <MedicalDisclaimer className="mt-6" />

      <div className="mt-10">
        <AlternativesSection
          alternatives={alternatives}
          error={alternativesError}
          onViewDetails={setDialogMedicine}
          status={alternativesStatus}
        />
      </div>

      <MedicineDetailsDialog
        isAlternative
        isOpen={Boolean(dialogMedicine)}
        medicine={dialogMedicine}
        onClose={() => setDialogMedicine(null)}
      />
    </>
  );
}
