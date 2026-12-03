import {
  AlertTriangle,
  Download,
  FileSpreadsheet,
  Minus,
  Pill,
  Plus,
  Search,
  Store,
  Trash2,
  Truck,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  clearPharmacyInventory,
  downloadSampleCSVTemplate,
  getPharmacyInventory,
  parseInventoryCSV,
  saveCatalogueItems,
  uploadPharmacyInventory,
} from "@/features/exchange/services/inventoryService.js";
import { isExpiredStock } from "@/features/exchange/domain/formulaMatching.js";
import {
  reorderLevelOf,
  reorderQuantityOf,
  stockStatusOf,
} from "@/features/exchange/domain/stockStatus.js";
import { PAKISTAN_SYNTHETIC_MEDICINES } from "@/features/medicines/data/pakistanSyntheticMedicines.js";

const catalogueKey = (value) =>
  String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
import FormInput from "@/shared/components/forms/FormInput.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";

export default function PharmacyProfileCatalogueManager({
  currentUser,
  userProfile,
}) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fileInputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [manualItem, setManualItem] = useState({
    medicineName: "",
    genericName: "",
    form: "Tablet",
    quantity: "30",
    price: "",
    expiryDate: "",
  });
  const [confirmClear, setConfirmClear] = useState(false);

  const pharmacyIdentity = {
    uid: currentUser?.uid,
    isSandbox: currentUser?.isSandbox,
    pharmacyName:
      userProfile?.pharmacyName || userProfile?.fullName || "Islamabad Pharmacy",
    fullName: userProfile?.fullName || "Pharmacist",
    city: userProfile?.city || "Islamabad",
  };

  const loadInventory = useCallback(async () => {
    if (!currentUser?.uid) {
      setItems([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const data = await getPharmacyInventory(currentUser.uid);
      setItems(data);
    } catch (err) {
      if (import.meta.env.DEV) console.error("Catalogue load failed:", err);
      setItems([]);
      showToast(err?.message || "Could not load pharmacy catalogue.", "error");
    } finally {
      setLoading(false);
    }
  }, [currentUser?.uid]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const persistUpdatedList = async (nextItems, message) => {
    setUploading(true);
    try {
      await saveCatalogueItems(pharmacyIdentity, nextItems);
      await loadInventory();
      if (message) showToast(message, "success");
    } catch (err) {
      showToast(err?.message || "Could not update catalogue.", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleCsvSelect = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const text = await file.text();
      const parsed = parseInventoryCSV(text);
      const count = await uploadPharmacyInventory(
        pharmacyIdentity,
        parsed.items,
      );
      await loadInventory();
      showToast(
        `Updated Islamabad pharmacy catalogue (${count} medicines).`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not upload CSV catalogue.", "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSelectPakistaniFormulary = (medId) => {
    const med = PAKISTAN_SYNTHETIC_MEDICINES.find((m) => m.id === medId);
    if (!med) return;
    setManualItem({
      medicineName: med.name,
      genericName: med.genericName,
      form: med.dosageForm || "Tablet",
      quantity: "30",
      price: med.price ? String(med.price) : "",
      expiryDate: "",
    });
  };

  const handleAddManual = async (event) => {
    event.preventDefault();
    if (!manualItem.medicineName.trim() || uploading) return;
    const name = manualItem.medicineName.trim();
    const quantity = Math.max(0, parseInt(manualItem.quantity, 10) || 0);
    const price = manualItem.price ? parseFloat(manualItem.price) : null;
    if (manualItem.expiryDate && isExpiredStock(manualItem.expiryDate)) {
      showToast("That expiry date has already passed. Expired stock cannot be listed.", "error");
      return;
    }
    // Adding a medicine that is already listed (same name and form) tops it up.
    const existing = items.find(
      (it) =>
        catalogueKey(it.medicineName) === catalogueKey(name) &&
        catalogueKey(it.form || "Tablet") === catalogueKey(manualItem.form),
    );
    const next = existing
      ? items.map((it) =>
          it === existing
            ? {
                ...it,
                quantity: (Number(it.quantity) || 0) + quantity,
                genericName: it.genericName || manualItem.genericName.trim(),
                price: price ?? it.price ?? null,
                expiryDate: manualItem.expiryDate || it.expiryDate || "",
              }
            : it,
        )
      : [
          ...items,
          {
            medicineName: name,
            genericName: manualItem.genericName.trim(),
            form: manualItem.form,
            quantity,
            price,
            expiryDate: manualItem.expiryDate || "",
            batchNo: "",
          },
        ];
    await persistUpdatedList(
      next,
      existing
        ? `Added ${quantity} to "${existing.medicineName}" (already in your catalogue).`
        : `Added "${name}" to your catalogue.`,
    );
    setManualItem({
      medicineName: "",
      genericName: "",
      form: "Tablet",
      quantity: "30",
      price: "",
      expiryDate: "",
    });
  };

  const handleAdjustQuantity = async (targetItem, delta) => {
    const updated = items.map((it) =>
      it.id === targetItem.id
        ? { ...it, quantity: Math.max(0, (Number(it.quantity) || 0) + delta) }
        : it,
    );
    await persistUpdatedList(
      updated,
      `Updated "${targetItem.medicineName}" stock quantity.`,
    );
  };

  const handleReorderChange = async (targetItem, field, rawValue) => {
    const value = Math.max(0, Math.floor(Number(rawValue)));
    if (!Number.isFinite(value)) return;
    const current =
      field === "reorderLevel" ? reorderLevelOf(targetItem) : reorderQuantityOf(targetItem);
    if (value === current) return;
    await persistUpdatedList(
      items.map((it) => (it.id === targetItem.id ? { ...it, [field]: value } : it)),
      `Saved reorder settings for "${targetItem.medicineName}".`,
    );
  };

  const handleRemoveItem = async (targetItem) => {
    const remaining = items.filter((it) => it.id !== targetItem.id);
    if (remaining.length === 0) {
      await handleClear();
      return;
    }
    await persistUpdatedList(
      remaining,
      `Removed "${targetItem.medicineName}" from catalogue.`,
    );
  };

  const handleClear = async () => {
    if (!currentUser?.uid || uploading) return;
    setConfirmClear(false);
    setUploading(true);
    try {
      await clearPharmacyInventory(currentUser.uid);
      setItems([]);
      showToast("Cleared your pharmacy profile catalogue.", "success");
    } catch {
      showToast("Could not clear catalogue.", "error");
    } finally {
      setUploading(false);
    }
  };

  const filtered = items.filter((item) => {
    if (!filterQuery.trim()) return true;
    const term = filterQuery.toLowerCase();
    return (
      item.medicineName?.toLowerCase().includes(term) ||
      item.genericName?.toLowerCase().includes(term)
    );
  });

  const shortageCount = items.filter((i) =>
    ["out_of_stock", "low_stock"].includes(stockStatusOf(i)),
  ).length;
  const expiredCount = items.filter((i) => isExpiredStock(i.expiryDate)).length;

  return (
    <section className="app-card mt-6 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-bold text-brand-800">
            <Store className="h-3.5 w-3.5" />
            Islamabad Pharmacy Catalogue • {pharmacyIdentity.city}
          </div>
          <h2 className="mt-3 text-2xl font-extrabold text-ink">
            Update & Manage Pharmacy Catalogue
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Maintain your active Islamabad medicine catalogue (Candela/POS CSV
            or Pakistani Formulary picker). Patients receive automated presence
            updates without seeing internal stock counts, while low/zero stock
            items connect directly to Critical Shortage & Distributor Requests.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            className="hidden"
            onChange={handleCsvSelect}
          />
          <Button
            variant="secondary"
            icon={Download}
            onClick={downloadSampleCSVTemplate}
          >
            Sample CSV
          </Button>
          <Button
            icon={Upload}
            isLoading={uploading}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload POS CSV
          </Button>
          {items.length > 0 && !confirmClear ? (
            <Button
              variant="secondary"
              icon={Trash2}
              disabled={uploading}
              onClick={() => setConfirmClear(true)}
            >
              Clear ({items.length})
            </Button>
          ) : null}
          {confirmClear ? (
            <span className="inline-flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-800">
              Delete all {items.length} items?
              <button
                type="button"
                onClick={handleClear}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-white hover:bg-rose-700"
              >
                Yes, clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="rounded-lg px-2 py-1 text-rose-800 hover:bg-rose-100"
              >
                Cancel
              </button>
            </span>
          ) : null}
        </div>
      </div>

      {shortageCount > 0 && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900">
          <span className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 text-rose-600" />
            {shortageCount} item(s) are out of stock or at/below their reorder
            level
            {expiredCount ? `, ${expiredCount} expired` : ""}.
          </span>
          <button
            type="button"
            onClick={() => navigate("/pharmacy-stock")}
            className="rounded-xl bg-rose-600 px-3 py-1.5 font-extrabold text-white hover:bg-rose-700"
          >
            Open Stock & Shortages →
          </button>
        </div>
      )}

      {/* Quick Add from Pakistani Synthetic Formulary OR Custom Entry */}
      <div className="mt-6 rounded-2xl border border-slate-200 bg-brand-50/50 p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Pill className="h-4 w-4 text-brand-700" />
          <span className="text-xs font-extrabold text-ink">
            Quick-Fill from Pakistani Medication Database:
          </span>
          <select
            className="app-input max-w-xs py-1.5 text-xs"
            defaultValue=""
            onChange={(e) => handleSelectPakistaniFormulary(e.target.value)}
          >
            <option value="" disabled>
              Select a Pakistani brand to auto-fill…
            </option>
            {PAKISTAN_SYNTHETIC_MEDICINES.map((med) => (
              <option key={med.id} value={med.id}>
                {med.name} — {med.genericName} (PKR {med.price})
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={handleAddManual}
          className="grid gap-3 md:grid-cols-[1.3fr_1.2fr_0.8fr_0.6fr_0.7fr_0.9fr_auto]"
        >
          <FormInput
            id="cat-med-name"
            label="Medicine brand"
            placeholder="e.g. Panadol 500mg"
            value={manualItem.medicineName}
            onChange={(e) =>
              setManualItem((c) => ({ ...c, medicineName: e.target.value }))
            }
            required
          />
          <FormInput
            id="cat-generic-name"
            label="Generic formula"
            placeholder="e.g. Paracetamol"
            value={manualItem.genericName}
            onChange={(e) =>
              setManualItem((c) => ({ ...c, genericName: e.target.value }))
            }
          />
          <label className="grid gap-2 text-sm font-bold text-slate-700">
            Form
            <select
              className="app-input"
              value={manualItem.form}
              onChange={(e) =>
                setManualItem((c) => ({ ...c, form: e.target.value }))
              }
            >
              {[
                "Tablet",
                "Capsule",
                "Syrup",
                "Injection",
                "Drops",
                "Inhaler",
                "Cream",
              ].map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </label>
          <FormInput
            id="cat-qty"
            label="Stock qty"
            type="number"
            value={manualItem.quantity}
            onChange={(e) =>
              setManualItem((c) => ({ ...c, quantity: e.target.value }))
            }
          />
          <FormInput
            id="cat-expiry"
            label="Expiry (optional)"
            type="month"
            value={manualItem.expiryDate}
            onChange={(e) =>
              setManualItem((c) => ({ ...c, expiryDate: e.target.value }))
            }
          />
          <FormInput
            id="cat-price"
            label="MRP (PKR)"
            type="number"
            placeholder="45"
            value={manualItem.price}
            onChange={(e) =>
              setManualItem((c) => ({ ...c, price: e.target.value }))
            }
          />
          <div className="flex items-end">
            <Button type="submit" icon={Plus} isLoading={uploading}>
              Add / Save
            </Button>
          </div>
        </form>
      </div>

      {/* Catalogue Table with Inline Stock Update & Shortage Escalation */}
      <div className="mt-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-ink">
            Active Catalogue Items ({items.length})
          </p>
          {items.length > 0 ? (
            <div className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-muted" />
              <input
                className="app-input pl-10"
                placeholder="Filter catalogue..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-muted">
            Loading pharmacy catalogue...
          </p>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center">
            <FileSpreadsheet className="mx-auto h-9 w-9 text-brand-700" />
            <p className="mt-3 font-bold text-ink">
              {items.length === 0
                ? "Your Islamabad pharmacy catalogue is empty"
                : "No medicines match your filter"}
            </p>
            <p className="mt-1 text-sm text-muted">
              Select a Pakistani brand above or upload a POS CSV to populate
              your store catalogue.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead className="bg-brand-50 text-xs font-bold uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3">Generic Formula</th>
                  <th className="px-4 py-3">Quantity Control</th>
                  <th className="px-4 py-3">MRP (PKR)</th>
                  <th className="px-4 py-3">Shortage / Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice(0, 60).map((item) => {
                  const qty = Number(item.quantity ?? 0);
                  const isShort = qty <= reorderLevelOf(item);
                  const expired = isExpiredStock(item.expiryDate);
                  return (
                    <tr key={item.id} className="border-t border-slate-200">
                      <td className="px-4 py-3 font-bold text-ink">
                        <div>{item.medicineName}</div>
                        <span className="text-xs font-normal text-muted">
                          {item.form || "Tablet"}
                          {item.expiryDate ? ` · exp ${item.expiryDate}` : ""}
                        </span>
                        {expired ? (
                          <span className="ml-2 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-white">
                            Expired: remove from sale
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-muted">
                        {item.genericName || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={uploading || qty <= 0}
                            onClick={() => handleAdjustQuantity(item, -5)}
                            className="rounded-lg border border-slate-200 p-1 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                            title="Decrease by 5"
                            aria-label={`Decrease ${item.medicineName} by 5`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span
                            className={`min-w-14 rounded-lg px-2.5 py-1 text-center text-xs font-extrabold ${
                              qty === 0
                                ? "bg-rose-100 text-rose-800"
                                : isShort
                                  ? "bg-amber-100 text-amber-900"
                                  : "bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {qty === 0 ? "0 (Out)" : qty}
                          </span>
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={() => handleAdjustQuantity(item, 10)}
                            className="rounded-lg border border-slate-200 p-1 text-slate-700 hover:bg-slate-100"
                            title="Increase by 10"
                            aria-label={`Increase ${item.medicineName} by 10`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-muted">
                          <label htmlFor={`reorder-level-${item.id}`}>Reorder at</label>
                          <input
                            id={`reorder-level-${item.id}`}
                            key={`rl-${item.id}-${item.reorderLevel ?? "d"}`}
                            type="number"
                            min="0"
                            inputMode="numeric"
                            disabled={uploading}
                            defaultValue={reorderLevelOf(item)}
                            onBlur={(e) =>
                              handleReorderChange(item, "reorderLevel", e.target.value)
                            }
                            className="w-14 rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-ink"
                          />
                          <label htmlFor={`reorder-qty-${item.id}`}>order</label>
                          <input
                            id={`reorder-qty-${item.id}`}
                            key={`rq-${item.id}-${item.reorderQuantity ?? "d"}`}
                            type="number"
                            min="1"
                            inputMode="numeric"
                            disabled={uploading}
                            defaultValue={reorderQuantityOf(item)}
                            onBlur={(e) =>
                              handleReorderChange(item, "reorderQuantity", e.target.value)
                            }
                            className="w-16 rounded-lg border border-slate-200 bg-white px-1.5 py-0.5 text-ink"
                          />
                        </div>
                      </td>
                      <td className="px-4 py-3 text-ink">
                        {item.price != null ? `Rs. ${item.price}` : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(
                                `/pharmacy-stock?tab=shortage&medicine=${encodeURIComponent(
                                  item.medicineName,
                                )}&formula=${encodeURIComponent(
                                  item.genericName || "",
                                )}`,
                              )
                            }
                            className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
                              isShort
                                ? "bg-rose-600 text-white hover:bg-rose-700"
                                : "border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
                            }`}
                          >
                            <Truck className="h-3.5 w-3.5" />
                            {isShort
                              ? "Fulfill Shortage"
                              : "Similar / Restock"}
                          </button>
                          <button
                            type="button"
                            disabled={uploading}
                            onClick={() => handleRemoveItem(item)}
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                            title="Remove item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
