import { X } from "lucide-react";
import { useEffect, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { postRequest } from "../services/exchangeService.js";
import { useToast } from "@/shared/context/ToastContext.jsx";

export default function PostRequestModal({ isOpen, onClose, user, initialData = null }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({
    medicineName: "",
    quantity: "",
    unit: "strips",
    notes: "",
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialData) {
      setForm({
        medicineName: initialData.medicineName || "",
        quantity: initialData.quantity ? String(initialData.quantity) : "",
        unit: "boxes",
        notes: initialData.pharmacyName
          ? `Inquiring regarding stock listed by ${initialData.pharmacyName} (${initialData.city || ""}).`
          : "",
      });
    } else {
      setForm({ medicineName: "", quantity: "", unit: "strips", notes: "" });
    }
  }, [initialData, isOpen]);

  const update = (field, value) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.medicineName.trim()) return;
    setIsLoading(true);
    try {
      await postRequest({
        medicineName: form.medicineName.trim(),
        quantity: form.quantity,
        unit: form.unit,
        notes: form.notes.trim(),
        postedBy: user.uid,
        pharmacyName: user.pharmacyName || user.fullName || "Pharmacy",
        city: user.city || "",
      });
      showToast("Request posted successfully.", "success");
      setForm({ medicineName: "", quantity: "", unit: "strips", notes: "" });
      onClose();
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast(
        err.code === "permission-denied"
          ? "Posting requires an active pharmacy account and permission to access stock requests."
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
            Post Stock Request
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
          All verified pharmacies will see this request and can respond via
          chat.
        </p>
        <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
          <FormInput
            id="medicine-name"
            label="Medicine name"
            onChange={(e) => update("medicineName", e.target.value)}
            placeholder="e.g. Panadol 500mg"
            required
            value={form.medicineName}
          />
          <div className="grid grid-cols-2 gap-4">
            <FormInput
              id="quantity"
              label="Quantity needed"
              onChange={(e) => update("quantity", e.target.value)}
              placeholder="e.g. 10"
              value={form.quantity}
            />
            <label className="grid gap-2 text-sm font-bold text-muted">
              Unit
              <select
                className="app-input"
                onChange={(e) => update("unit", e.target.value)}
                value={form.unit}
              >
                <option value="strips">Strips</option>
                <option value="boxes">Boxes</option>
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
              placeholder="Any specific requirements, brand preference, urgency..."
              value={form.notes}
            />
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button onClick={onClose} variant="secondary" disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isLoading}>
              Post Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
