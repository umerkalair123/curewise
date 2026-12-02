import { CircleAlert, Pill } from "lucide-react";
import { Link } from "react-router-dom";
import {
  DISPLAY_NOT_AVAILABLE,
  formatBoolean,
  formatClassification,
  getFormattedDosageForm,
  getFormattedActiveIngredients,
  getFormattedGenericName,
  getFormattedManufacturer,
  getFormattedMedicineName,
  getFormattedStrength,
  getGenericOrIngredient,
  hasDisplayValue,
  normalizeDisplayArray,
} from "@/features/medicines/domain/medicineFormatters.js";
import Button from "@/shared/components/ui/Button.jsx";
import MedicineField from "./MedicineField.jsx";

export default function MedicineCard({
  medicine,
  variant = "alternative",
  onViewDetails,
}) {
  const isSelected = variant === "selected";
  const name = getFormattedMedicineName(medicine);
  const genericName = getFormattedGenericName(medicine);
  const activeIngredients = getFormattedActiveIngredients(medicine);
  const activeIngredientsText = activeIngredients.length
    ? activeIngredients.join(", ")
    : DISPLAY_NOT_AVAILABLE;
  const genericOrIngredient = getGenericOrIngredient(medicine);
  const strength = getFormattedStrength(medicine);
  const dosageForm = getFormattedDosageForm(medicine);
  const manufacturer = getFormattedManufacturer(medicine);
  const therapeuticClass = formatClassification(medicine?.therapeuticClass);
  const habitForming = formatBoolean(medicine?.habitForming);
  const prescriptionStatus = formatClassification(
    medicine?.prescriptionRequired,
  );
  const uses = normalizeDisplayArray(medicine?.uses);
  const sideEffects = normalizeDisplayArray(medicine?.sideEffects);
  const indicators = normalizeDisplayArray(medicine?.matchIndicators);
  const isAlternative = variant === "alternative";

  const alternativeFields = [
    ["Generic / active ingredient", genericOrIngredient],
    ["Strength", strength],
    ["Dosage form", dosageForm],
    ["Manufacturer", manufacturer],
    ["Active ingredients", activeIngredientsText],
    ["Therapeutic class", therapeuticClass],
    ["Prescription status", prescriptionStatus],
  ].filter(([, value]) => hasDisplayValue(value));

  return (
    <article
      className={`app-card flex flex-col ${
        isSelected ? "border-brand-200 p-6 shadow-soft md:p-7" : "h-full p-5"
      }`}
    >
      <div className="flex min-w-0 items-start gap-4">
        <div
          className={`flex shrink-0 items-center justify-center bg-brand-100 text-brand-700 ${
            isSelected ? "h-14 w-14 rounded-2xl" : "h-11 w-11 rounded-xl"
          }`}
        >
          <Pill className={isSelected ? "h-7 w-7" : "h-5 w-5"} />
        </div>
        <div className="min-w-0 flex-1">
          <h3
            className={`break-words font-extrabold leading-tight text-ink ${
              isSelected ? "text-2xl" : "text-lg"
            }`}
          >
            {name}
          </h3>
          {String(medicine?.id || "").startsWith("pksyn-") ? (
            <span className="mt-2 inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-900">
              Pakistan Formulary
              {medicine?.price != null ? ` • PKR ${medicine.price}` : ""}
            </span>
          ) : medicine?.isSynthetic ? (
            <span className="mt-2 inline-flex rounded-full border border-violet-200 bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-900">
              Demo Data
            </span>
          ) : null}
          {!isSelected && hasDisplayValue(genericOrIngredient) ? (
            <p className="mt-2 break-words text-sm leading-6 text-muted">
              {genericOrIngredient}
            </p>
          ) : null}
        </div>
      </div>

      {indicators.length ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {indicators.map((indicator) => (
            <span
              className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800"
              key={indicator}
            >
              {indicator}
            </span>
          ))}
        </div>
      ) : null}

      {isSelected ? (
        <div className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <MedicineField label="Generic name" value={genericName} />
          <MedicineField
            label="Active ingredients"
            value={activeIngredientsText}
          />
          <MedicineField label="Strength" value={strength} />
          <MedicineField label="Dosage form" value={dosageForm} />
          <MedicineField label="Therapeutic class" value={therapeuticClass} />
          <MedicineField label="Manufacturer" value={manufacturer} />
          <MedicineField
            label="Prescription status"
            value={prescriptionStatus}
          />
          <MedicineField label="Habit forming" value={habitForming} />
        </div>
      ) : alternativeFields.length ? (
        <div className="mt-5 grid flex-1 gap-x-5 gap-y-3 sm:grid-cols-2">
          {alternativeFields.map(([label, value]) => (
            <MedicineField compact key={label} label={label} value={value} />
          ))}
        </div>
      ) : (
        <div className="mt-5 flex-1">
          <MedicineField label="Details" value={DISPLAY_NOT_AVAILABLE} />
        </div>
      )}

      {isSelected && uses.length ? (
        <div className="mt-6 border-t border-slate-200 pt-5">
          <p className="text-sm font-semibold text-muted">Uses</p>
          <p className="mt-2 leading-7 text-ink">
            {uses.slice(0, 4).join(", ")}
          </p>
        </div>
      ) : null}

      {isSelected && sideEffects.length ? (
        <div className="mt-5 border-t border-slate-200 pt-5">
          <p className="text-sm font-semibold text-muted">
            Common side effects
          </p>
          <p className="mt-2 leading-7 text-ink">
            {sideEffects.slice(0, 4).join(", ")}
          </p>
          <p className="mt-2 text-xs leading-5 text-muted">
            Awareness information only; experiences vary between individuals.
          </p>
        </div>
      ) : null}

      {sideEffects.length ? (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">
          <CircleAlert className="h-4 w-4 shrink-0" />
          Side-effect information available
        </div>
      ) : null}

      <div className="mt-6">
        {onViewDetails ? (
          <Button
            className={isSelected ? "w-full sm:w-auto" : "w-full"}
            onClick={() => onViewDetails(medicine)}
            variant={isSelected ? "primary" : "secondary"}
          >
            {isAlternative ? "View Alternative" : "View Details"}
          </Button>
        ) : medicine?.id ? (
          <Button
            as={Link}
            className={isSelected ? "w-full sm:w-auto" : "w-full"}
            to={`/medicine/${medicine.id}`}
            variant={isSelected ? "primary" : "secondary"}
          >
            {isAlternative ? "View Alternative" : "View Details"}
          </Button>
        ) : null}
      </div>
    </article>
  );
}
