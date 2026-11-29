import {
  DISPLAY_NOT_AVAILABLE,
  formatBoolean,
  formatClassification,
  formatMedicineName,
  getFormattedDosageForm,
  getFormattedGenericName,
  getFormattedManufacturer,
  getFormattedMedicineName,
  getFormattedStrength,
  hasDisplayValue,
  normalizeDisplayArray,
} from "@/features/medicines/domain/medicineFormatters.js";
import MedicalDisclaimer from "./MedicalDisclaimer.jsx";
import MedicineField from "./MedicineField.jsx";

const SYNTHETIC_NOTICE =
  "This is synthetic demonstration data created for software testing. It is not a verified marketed medicine and must not be used for medical decisions.";
const SIDE_EFFECT_NOTICE =
  "Side effects can vary between individuals. Seek medical advice if you experience a severe, unusual, or persistent reaction.";

export default function MedicineDetailsContent({ medicine }) {
  const genericName = getFormattedGenericName(medicine);
  const strength = getFormattedStrength(medicine);
  const dosageForm = getFormattedDosageForm(medicine);
  const manufacturer = getFormattedManufacturer(medicine);
  const therapeuticClass = formatClassification(medicine?.therapeuticClass);
  const habitForming = formatBoolean(medicine?.habitForming);
  const uses = normalizeDisplayArray(medicine?.uses);
  const sideEffects = normalizeDisplayArray(medicine?.sideEffects);
  const ingredients = formatIngredientDetails(medicine?.ingredients);
  const precautions = cleanOptionalText(medicine?.precautions);
  const contraindications = cleanOptionalText(medicine?.contraindications);
  const interactionWarning = cleanOptionalText(medicine?.interactionWarning);
  const pregnancyWarning = cleanOptionalText(medicine?.pregnancyWarning);
  const administrationRoute = cleanOptionalText(medicine?.administrationRoute);
  const packSize = cleanOptionalText(medicine?.packSize);
  const prescriptionStatus = cleanOptionalText(medicine?.prescriptionRequired);
  const safetyItems = [
    ["Precautions", precautions],
    ["Contraindications", contraindications],
    ["Interaction warning", interactionWarning],
    ["Pregnancy warning", pregnancyWarning],
    ["Habit-forming status", habitForming],
  ].filter(([, value]) => hasDisplayValue(value));

  return (
    <div className="grid gap-8">
      {medicine?.isSynthetic ? (
        <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-semibold leading-6 text-violet-950">
          {SYNTHETIC_NOTICE}
        </div>
      ) : null}

      <DetailsSection title="Overview">
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
          <MedicineField
            label="Brand name"
            value={getFormattedMedicineName(medicine)}
          />
          <MedicineField label="Generic name" value={genericName} />
          <MedicineField label="Manufacturer" value={manufacturer} />
          <MedicineField label="Strength" value={strength} />
          <MedicineField label="Dosage form" value={dosageForm} />
          <MedicineField
            label="Administration route"
            value={administrationRoute || DISPLAY_NOT_AVAILABLE}
          />
          <MedicineField
            label="Pack size"
            value={packSize || DISPLAY_NOT_AVAILABLE}
          />
          <MedicineField
            label="Prescription status"
            value={prescriptionStatus || DISPLAY_NOT_AVAILABLE}
          />
          <MedicineField label="Therapeutic class" value={therapeuticClass} />
        </div>
      </DetailsSection>

      {ingredients.length ? (
        <DetailsSection title="Active Ingredients">
          <BulletList values={ingredients} />
        </DetailsSection>
      ) : null}

      {uses.length ? (
        <DetailsSection title="Uses">
          <BulletList values={uses} />
        </DetailsSection>
      ) : null}

      {sideEffects.length ? (
        <DetailsSection title="Common Side Effects">
          <BulletList values={sideEffects} />
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-muted">
            {SIDE_EFFECT_NOTICE}
          </p>
          <MedicalDisclaimer className="mt-4" />
        </DetailsSection>
      ) : null}

      {safetyItems.length ? (
        <DetailsSection title="Safety Information">
          <div className="grid gap-4 md:grid-cols-2">
            {safetyItems.map(([label, value]) => (
              <div
                className="rounded-xl border border-slate-200 bg-slate-50 p-4"
                key={label}
              >
                <MedicineField label={label} value={value} />
              </div>
            ))}
          </div>
        </DetailsSection>
      ) : null}
    </div>
  );
}

function formatIngredientDetails(ingredients) {
  if (!Array.isArray(ingredients)) return [];
  return ingredients
    .map((ingredient) => {
      if (typeof ingredient === "string") return formatMedicineName(ingredient);
      if (!ingredient?.name) return "";
      const amount =
        ingredient.amount === null || ingredient.amount === undefined
          ? ""
          : ingredient.amount;
      const measurement = [amount, ingredient.unit].filter(Boolean).join(" ");
      return `${formatMedicineName(ingredient.name)}${measurement ? ` - ${formatMedicineName(measurement)}` : ""}`;
    })
    .filter(Boolean);
}

function cleanOptionalText(value) {
  if (value === null || value === undefined) return "";
  const cleaned = value.toString().replace(/\s+/g, " ").trim();
  return ["na", "n/a"].includes(cleaned.toLowerCase()) ? "" : cleaned;
}

function DetailsSection({ title, children }) {
  return (
    <section>
      <h3 className="text-lg font-extrabold text-ink">{title}</h3>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function BulletList({ values }) {
  return (
    <ul className="grid gap-2 text-ink sm:grid-cols-2">
      {values.map((value) => (
        <li className="flex gap-2 leading-6" key={value}>
          <span
            aria-hidden="true"
            className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-600"
          />
          <span>{value}</span>
        </li>
      ))}
    </ul>
  );
}
