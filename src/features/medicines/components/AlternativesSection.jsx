import { Pill } from "lucide-react";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import MedicalDisclaimer from "./MedicalDisclaimer.jsx";
import MedicineCard from "./MedicineCard.jsx";

const ALTERNATIVE_WARNING =
  "These alternatives are shown for awareness only. Consult a qualified doctor or pharmacist before changing or substituting any medicine.";

export default function AlternativesSection({
  alternatives = [],
  error = "",
  onViewDetails,
  status = "idle",
}) {
  const visibleAlternatives = alternatives.slice(0, 5);

  return (
    <section aria-labelledby="composition-alternatives-heading">
      <h2
        className="text-2xl font-extrabold text-ink"
        id="composition-alternatives-heading"
      >
        Alternatives with the Same Composition
      </h2>
      <p className="mt-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-semibold leading-6 text-brand-950">
        {ALTERNATIVE_WARNING}
      </p>
      <MedicalDisclaimer className="mt-3" />

      <div className="mt-5">
        {status === "loading" ? <LoadingSkeleton count={5} /> : null}
        {status === "error" ? (
          <ErrorMessage
            message={error || "Please try again."}
            title="We could not load medicine alternatives"
          />
        ) : null}
        {status === "success" && visibleAlternatives.length ? (
          <div className="grid items-stretch gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visibleAlternatives.map((alternative) => (
              <MedicineCard
                key={alternative.id}
                medicine={alternative}
                onViewDetails={onViewDetails}
                variant="alternative"
              />
            ))}
          </div>
        ) : null}
        {status === "success" && !visibleAlternatives.length ? (
          <EmptyState
            icon={Pill}
            message="No verified composition-matched alternatives are available."
            title="No alternatives found"
          />
        ) : null}
      </div>
    </section>
  );
}
