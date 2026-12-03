import { CheckCircle2, FlaskConical, ShieldAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import { createNotification } from "@/shared/services/notificationService.js";
import {
  formulasMatch,
  sendMessage,
  submitDistributorOffer,
} from "../services/exchangeService.js";
import { getDistributorCatalogue } from "../data/islamabadDistributorsData.js";

export default function SubmitOfferModal({ isOpen, onClose, request, distributor }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    offeredMedicineName: "",
    genericFormula: "",
    availableQuantity: "",
    unit: "boxes",
    pricePerUnit: "",
    notes: "",
  });
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (request && isOpen) {
      setForm({
        offeredMedicineName: "",
        genericFormula: request.genericFormula || "",
        availableQuantity: request.quantity ? String(request.quantity) : "",
        unit: request.unit || "boxes",
        pricePerUnit: "",
        notes: "",
      });
      setError("");
    }
  }, [request, isOpen]);

  if (!isOpen || !request) return null;

  // Lines from this distributor's own stock with the requested formula.
  const matchingStock = request.genericFormula
    ? getDistributorCatalogue(distributor?.uid).filter(
        (line) =>
          line.stockUnits > 0 && formulasMatch(request.genericFormula, line.formula),
      )
    : [];

  const fillFromStock = (lineId) => {
    const line = matchingStock.find((item) => item.id === lineId);
    if (!line) return;
    const requested = Number.parseInt(request.quantity, 10) || line.stockUnits;
    setError("");
    setForm((prev) => ({
      ...prev,
      offeredMedicineName: `${line.medicineName} (${line.manufacturerName})`,
      genericFormula: line.formula,
      availableQuantity: String(Math.min(line.stockUnits, requested)),
      pricePerUnit: String(line.wholesalePrice),
    }));
  };

  const update = (field, value) => {
    setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const isFormulaMatched = request.genericFormula
    ? formulasMatch(request.genericFormula, form.genericFormula)
    : Boolean(form.genericFormula.trim());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!isFormulaMatched) {
      setError(
        `Your offered medicine must have the same generic formula as requested (${request.genericFormula}).`,
      );
      return;
    }

    setIsSubmitting(true);
    const distName =
      distributor?.distributorName || distributor?.fullName || "Distributor";

    try {
      await submitDistributorOffer(request.id, {
        offeredMedicineName: form.offeredMedicineName,
        genericFormula: form.genericFormula,
        requestGenericFormula: request.genericFormula || "",
        availableQuantity: form.availableQuantity,
        unit: form.unit,
        pricePerUnit: form.pricePerUnit,
        notes: form.notes,
        distributorId: distributor.uid,
        distributorName: distName,
        dslLicenseNumber: distributor.dslLicenseNumber || "",
        city: distributor.city || "",
      });

      const priceTag = form.pricePerUnit
        ? ` @ PKR ${form.pricePerUnit}/${form.unit}`
        : "";
      await sendMessage(request.id, {
        text: `Offer submitted: ${form.offeredMedicineName.trim()} (Formula: ${form.genericFormula.trim()}) — ${form.availableQuantity} ${form.unit}${priceTag}.`,
        senderName: distName,
        senderId: distributor.uid,
        senderRole: "distributor",
      }).catch(() => {});

      await createNotification({
        recipientId: request.postedBy,
        senderId: distributor.uid,
        type: "distributor_offer_received",
        title: `New Offer for ${request.medicineName}`,
        message: `${distName} offered ${form.offeredMedicineName.trim()} (${form.availableQuantity} ${form.unit}${priceTag}) matching ${form.genericFormula.trim()}.`,
        requestId: request.id,
        navigationPath: "/distributor-requests",
      }).catch(() => {});

      showToast("Offer sent to the requesting pharmacy.", "success");
      onClose();
    } catch (err) {
      setError(err.message || "Could not submit offer. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="app-card max-h-[92vh] w-full max-w-lg overflow-y-auto p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="submit-offer-title"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="submit-offer-title" className="text-xl font-extrabold text-ink">
              Send Generic-Formula Offer
            </h2>
            <p className="mt-1 text-xs text-muted">
              Offer exact brand or any registered brand with the same generic
              formula.
            </p>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close offer form"
            className="rounded-full p-1 text-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Target request summary */}
        <div className="mt-4 rounded-2xl border border-brand-200 bg-brand-50/70 p-3.5 text-sm">
          <p className="font-bold text-ink">
            Requested: {request.medicineName}{" "}
            <span className="font-normal text-muted">
              ({request.quantity} {request.unit} · {request.pharmacyName})
            </span>
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-brand-800">
            <FlaskConical className="h-4 w-4 text-brand-600" />
            Required Generic Formula: {request.genericFormula || "Not specified"}
          </p>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form className="mt-5 grid gap-4" onSubmit={handleSubmit}>
          {matchingStock.length ? (
            <label className="grid gap-2 text-sm font-bold text-slate-700">
              Quick-fill from my stock ({matchingStock.length} matching)
              <select
                className="app-input"
                defaultValue=""
                onChange={(e) => fillFromStock(e.target.value)}
              >
                <option value="" disabled>
                  Choose a product you stock with this formula…
                </option>
                {matchingStock.map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.medicineName} · {line.stockUnits} in stock · PKR {line.wholesalePrice}
                    {line.controlled ? " · controlled" : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <FormInput
            id="offered-medicine-name"
            label="Offered medicine / brand name"
            onChange={(e) => update("offeredMedicineName", e.target.value)}
            placeholder={`e.g. ${request.medicineName} or equivalent brand`}
            required
            value={form.offeredMedicineName}
          />

          <div>
            <FormInput
              id="offered-generic-formula"
              label="Generic formula of your offered medicine"
              onChange={(e) => update("genericFormula", e.target.value)}
              placeholder={request.genericFormula || "e.g. Paracetamol 500mg"}
              required
              value={form.genericFormula}
            />
            {form.genericFormula.trim() && (
              <p
                className={`mt-1 flex items-center gap-1.5 text-xs font-semibold ${
                  isFormulaMatched ? "text-emerald-700" : "text-amber-700"
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isFormulaMatched
                  ? "Matches requested generic formula"
                  : "Formula must match the pharmacy's requested generic formula"}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <FormInput
              id="available-qty"
              label="Available qty"
              onChange={(e) => update("availableQuantity", e.target.value)}
              placeholder="e.g. 20"
              required
              value={form.availableQuantity}
            />
            <label className="grid gap-2 text-sm font-bold text-muted">
              Unit
              <select
                className="app-input"
                onChange={(e) => update("unit", e.target.value)}
                value={form.unit}
              >
                <option value="boxes">Boxes</option>
                <option value="strips">Strips</option>
                <option value="vials">Vials</option>
                <option value="bottles">Bottles</option>
                <option value="units">Units</option>
              </select>
            </label>
            <FormInput
              id="offer-price"
              label="Unit price (PKR)"
              onChange={(e) => update("pricePerUnit", e.target.value)}
              placeholder="Within MRP"
              value={form.pricePerUnit}
            />
          </div>

          <label className="grid gap-2 text-sm font-bold text-muted">
            Delivery & Form 2A warranty notes (optional)
            <textarea
              className="app-input min-h-16 resize-none"
              onChange={(e) => update("notes", e.target.value)}
              placeholder="Batch expiry, Form 2A warranty included, dispatch timeline..."
              value={form.notes}
            />
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button
              onClick={onClose}
              variant="secondary"
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              isLoading={isSubmitting}
              disabled={!isFormulaMatched}
            >
              Send Offer
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
