import { FlaskConical, X } from "lucide-react";
import { useEffect, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { postRequest } from "../services/exchangeService.js";
import { notifyDistributorsNewRequest } from "@/shared/services/notificationService.js";
import { useToast } from "@/shared/context/ToastContext.jsx";

export default function PostRequestModal({
  isOpen,
  onClose,
  user,
  initialData = null,
}) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    medicineName: "",
    genericFormula: "",
    quantity: "",
    unit: "boxes",
    notes: "",
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialData) {
      setForm({
        medicineName: initialData.medicineName || "",
        genericFormula:
          initialData.genericFormula || initialData.genericName || "",
        quantity: initialData.quantity ? String(initialData.quantity) : "",
        unit: "boxes",
        notes: initialData.pharmacyName
          ? `Inquiring regarding stock (${initialData.city || ""}).`
          : "",
      });
    } else {
      setForm({
        medicineName: "",
        genericFormula: "",
        quantity: "",
        unit: "boxes",
        notes: "",
      });
    }
  }, [initialData, isOpen]);

  const update = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.medicineName.trim() || !form.genericFormula.trim()) return;
    setIsLoading(true);
    try {
      const pharmacyName = user.pharmacyName || user.fullName || "Pharmacy";
      const requestId = await postRequest({
        medicineName: form.medicineName.trim(),
        genericFormula: form.genericFormula.trim(),
        quantity: form.quantity,
        unit: form.unit,
        notes: form.notes.trim(),
        postedBy: user.uid,
        pharmacyName,
        city: user.city || "",
      });
      await notifyDistributorsNewRequest({
        senderId: user.uid,
        pharmacyName,
        city: user.city || "",
        medicineName: form.medicineName.trim(),
        genericFormula: form.genericFormula.trim(),
        quantity: form.quantity,
        unit: form.unit,
        requestId: requestId || "",
      }).catch(() => {});
      showToast("Medicine request sent to verified Distributors.", "success");
      setForm({
        medicineName: "",
        genericFormula: "",
        quantity: "",
        unit: "boxes",
        notes: "",
      });
      onClose();
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast(
        err.code === "permission-denied"
          ? "Posting requires an active verified pharmacy account."
          : "Could not post request. Please try again.",
        "error",
      );
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="app-card w-full max-w-lg p-6">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-extrabold text-ink">
            Post Medicine Request for Distributors
          </h2>
          <button
            onClick={onClose}
            type="button"
            className="text-muted hover:text-ink"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">
          Only verified DSL-licensed Distributors will see this request.
          Distributors carrying the same generic formula can submit offers and
          chat with you.
        </p>

        <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
          <FormInput
            id="medicine-name"
            label="Medicine / Brand name"
            onChange={(e) => update("medicineName", e.target.value)}
            placeholder="e.g. Augmentin 625mg"
            required
            value={form.medicineName}
          />

          <div>
            <FormInput
              id="generic-formula"
              label="Generic formula (active salt)"
              onChange={(e) => update("genericFormula", e.target.value)}
              placeholder="e.g. Amoxicillin + Clavulanic Acid 625mg"
              required
              value={form.genericFormula}
            />
            <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
              <FlaskConical className="h-3.5 w-3.5 text-brand-600" />
              Distributors with any registered brand matching this generic
              formula can send you an offer.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <FormInput
              id="quantity"
              label="Quantity needed"
              onChange={(e) => update("quantity", e.target.value)}
              placeholder="e.g. 20"
              required
              value={form.quantity}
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
          </div>

          <label className="grid gap-2 text-sm font-bold text-muted">
            Additional notes (optional)
            <textarea
              className="app-input min-h-20 resize-none"
              onChange={(e) => update("notes", e.target.value)}
              placeholder="Urgency, Form 2A warranty requirement, preferred pack size..."
              value={form.notes}
            />
          </label>

          <div className="flex justify-end gap-3 pt-2">
            <Button onClick={onClose} variant="secondary" disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              Send Request to Distributors
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
