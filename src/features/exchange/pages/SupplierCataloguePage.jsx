import {
  BadgeCheck,
  CheckCircle2,
  Download,
  Minus,
  PackageSearch,
  Plus,
  Search,
  ShieldAlert,
  ShoppingBag,
  Trash2,
  Truck,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { addDoc, collection, getDocs, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { PAKISTAN_SYNTHETIC_MEDICINES } from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import { isSyntheticPakistanDbMode } from "@/features/medicines/services/medicineRepository.js";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";
import PostRequestModal from "../components/PostRequestModal.jsx";
import {
  SUPPLIER_CATEGORY_NAMES,
  addDistributorMedicine,
  getDistributorCatalogue,
  getDistributorsWithStockStats,
  getSupplierCatalogue,
  importDistributorStockCSV,
  removeDistributorStockLine,
  supplierCategoryFor,
  updateDistributorStockLine,
} from "../data/islamabadDistributorsData.js";
import {
  downloadSampleCSVTemplate,
  parseInventoryCSV,
} from "../services/inventoryService.js";

const INITIAL_NEW_MED = {
  medicineId: "",
  medicineName: "",
  genericName: "",
  strengthText: "",
  dosageForm: "Tablet",
  category: "Antibiotics",
  manufacturerName: "",
  wholesalePrice: "220",
  stockUnits: "50",
  prescriptionRequired: "Rx",
  controlled: false,
};

export default function SupplierCataloguePage() {
  const { userProfile } = useAuth();
  const { showToast } = useOptionalToast();
  const csvInputRef = useRef(null);

  const [medicines, setMedicines] = useState([]);
  const [distributors, setDistributors] = useState([]);
  const [isSynthetic, setIsSynthetic] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [selectedDistributorId, setSelectedDistributorId] = useState("all");
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [onlyMyStock, setOnlyMyStock] = useState(false);

  const [requesting, setRequesting] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [requestData, setRequestData] = useState(null);

  // Distributor add-stock state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newMed, setNewMed] = useState(INITIAL_NEW_MED);
  const [savingStock, setSavingStock] = useState(false);
  const [stockVersion, setStockVersion] = useState(0);

  const isPharmacy = userProfile?.role === "pharmacy";
  const isActivePharmacy = isPharmacy && userProfile?.status === "active";
  const isDistributor = userProfile?.role === "distributor";

  const refreshSyntheticData = useCallback(() => {
    setMedicines(getSupplierCatalogue());
    setDistributors(getDistributorsWithStockStats());
    setStockVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      const useSynthetic =
        !db || isSyntheticPakistanDbMode() || Boolean(userProfile?.isSandbox);
      if (useSynthetic) {
        if (active) {
          refreshSyntheticData();
          setIsSynthetic(true);
          setLoading(false);
        }
        return;
      }
      try {
        const snap = await getDocs(
          query(collection(db, "supplierCatalogue"), orderBy("name", "asc")),
        );
        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        if (!active) return;
        if (items.length) {
          setMedicines(items);
          setDistributors(getDistributorsWithStockStats());
        } else {
          refreshSyntheticData();
          setIsSynthetic(true);
        }
      } catch (err) {
        if (import.meta.env.DEV) console.error(err);
        if (active) {
          refreshSyntheticData();
          setIsSynthetic(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [refreshSyntheticData, userProfile?.isSandbox]);

  const myStock = useMemo(() => {
    if (!isDistributor || !userProfile?.uid) return new Map();
    return new Map(
      getDistributorCatalogue(userProfile.uid).map((line) => [line.medicineId, line]),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDistributor, userProfile?.uid, stockVersion]);

  const categories = isSynthetic
    ? SUPPLIER_CATEGORY_NAMES
    : ["All", ...new Set(medicines.map((m) => m.category).filter(Boolean))];

  const term = search.trim().toLowerCase();
  const filtered = medicines.filter((m) => {
    const matchSearch =
      !term ||
      [m.name, m.category, m.generic, m.manufacturer]
        .filter(Boolean)
        .some((value) => value.toLowerCase().includes(term));
    const matchCategory = category === "All" || m.category === category;

    const offers = m.offers || [];
    const matchDistributor =
      selectedDistributorId === "all" ||
      offers.some((o) => o.distributorId === selectedDistributorId);

    const relevantOffers =
      selectedDistributorId === "all"
        ? offers
        : offers.filter((o) => o.distributorId === selectedDistributorId);

    const matchInStock =
      !onlyInStock ||
      (relevantOffers.length
        ? relevantOffers.some((o) => o.inStock)
        : Boolean(m.price));

    const matchMine = !isDistributor || !onlyMyStock || myStock.has(m.id);

    return matchSearch && matchCategory && matchDistributor && matchInStock && matchMine;
  });

  const handleSelectFormularyPreset = (medId) => {
    const med = PAKISTAN_SYNTHETIC_MEDICINES.find((m) => m.id === medId);
    if (!med) return;
    setNewMed({
      medicineId: med.id,
      medicineName: med.name,
      genericName: med.genericName || "",
      strengthText: med.strengthText || "",
      dosageForm: med.dosageForm || "Tablet",
      category: supplierCategoryFor(med.therapeuticClass || ""),
      manufacturerName: med.manufacturerName || "",
      wholesalePrice: String(Math.max(1, Math.round((med.price || 100) * 0.82))),
      stockUnits: "60",
      prescriptionRequired: med.prescriptionRequired || "Rx",
      controlled: Boolean(med.habitForming),
    });
  };

  const handleAddMedicineSubmit = (event) => {
    event.preventDefault();
    if (!isDistributor || !userProfile?.uid || savingStock) return;
    setSavingStock(true);
    try {
      const added = addDistributorMedicine(userProfile, newMed);
      refreshSyntheticData();
      setNewMed(INITIAL_NEW_MED);
      setShowAddForm(false);
      showToast(
        `Added "${added.medicineName}" (${added.stockUnits} units @ PKR ${added.wholesalePrice}) to your distributor stock.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not add medicine to stock.", "error");
    } finally {
      setSavingStock(false);
    }
  };

  const handleAdjustMyStock = (medicineId, medicineName, delta, currentUnits) => {
    if (!userProfile?.uid) return;
    const nextUnits = Math.max(0, (Number(currentUnits) || 0) + delta);
    updateDistributorStockLine(userProfile.uid, medicineId, {
      stockUnits: nextUnits,
    });
    refreshSyntheticData();
    showToast(
      `Updated "${medicineName}" stock to ${nextUnits} units.`,
      "success",
    );
  };

  const handleRemoveFromMyStock = (medicineId, medicineName) => {
    if (!userProfile?.uid) return;
    removeDistributorStockLine(userProfile.uid, medicineId);
    refreshSyntheticData();
    showToast(`Removed "${medicineName}" from your stock.`, "success");
  };

  const handleCsvUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !userProfile?.uid) return;
    setSavingStock(true);
    try {
      const text = await file.text();
      const parsed = parseInventoryCSV(text);
      const count = importDistributorStockCSV(userProfile, parsed.items);
      refreshSyntheticData();
      showToast(
        `Imported ${count} medicine(s) into your distributor stock catalogue.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not import stock CSV.", "error");
    } finally {
      setSavingStock(false);
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  };

  const handleRequest = async (medicine) => {
    if (!isActivePharmacy) {
      showToast("Only verified pharmacy accounts can request stock.", "error");
      return;
    }
    if (isSynthetic) {
      const offers =
        selectedDistributorId === "all"
          ? medicine.offers || []
          : (medicine.offers || []).filter(
              (o) => o.distributorId === selectedDistributorId,
            );
      const inStock = offers.filter((o) => o.inStock);
      setRequestData({
        medicineName: medicine.name,
        genericFormula: medicine.generic,
        quantity: "20",
        urgency: inStock.length ? "normal" : "urgent",
        notes: inStock.length
          ? `Listed in stock by: ${inStock
              .map((o) => `${o.distributorName} (PKR ${o.wholesalePrice})`)
              .join("; ")}.`
          : "Currently listed as out of stock by network distributors.",
      });
      return;
    }
    setRequesting(medicine.id);
    try {
      await addDoc(collection(db, "procurementRequests"), {
        medicineId: medicine.id,
        medicineName: medicine.name || "",
        genericName: medicine.generic || "",
        manufacturer: medicine.manufacturer || "",
        category: medicine.category || "",
        form: medicine.form || "",
        pricePerUnit: medicine.price || null,
        sourceUrl: medicine.sourceUrl || "",
        requestedBy: userProfile.uid,
        pharmacyName: userProfile.pharmacyName || userProfile.fullName || "",
        city: userProfile.city || "",
        status: "pending",
        createdAt: serverTimestamp(),
      });
      showToast("Procurement request sent for " + medicine.name + ".", "success");
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Could not send request. Please try again.", "error");
    } finally {
      setRequesting(null);
    }
  };

  const selectedDistributor = distributors.find(
    (d) => d.id === selectedDistributorId,
  );

  return (
    <>
      <PageHeader
        title="Supplier Catalogue"
        description={
          isDistributor
            ? "Manage your wholesale distributor stock, add new medicines or CSV inventory, and keep Islamabad pharmacies updated."
            : "Browse DSL-licensed Islamabad distributors, inspect each distributor's live stock availability & wholesale PKR pricing, and send requests."
        }
        icon={ShoppingBag}
        actions={
          isDistributor ? (
            <div className="flex flex-wrap gap-2">
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={handleCsvUpload}
              />
              <Button
                variant="secondary"
                icon={Download}
                onClick={downloadSampleCSVTemplate}
              >
                Sample CSV
              </Button>
              <Button
                variant="secondary"
                icon={Upload}
                isLoading={savingStock}
                onClick={() => csvInputRef.current?.click()}
              >
                Import Stock CSV
              </Button>
              <Button
                icon={Plus}
                onClick={() => setShowAddForm((open) => !open)}
              >
                {showAddForm ? "Close Form" : "Add Medicine to Stock"}
              </Button>
            </div>
          ) : null
        }
      />

      {isSynthetic ? (
        <p className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          Showing Islamabad DSL Distributor catalogues ({distributors.length} verified
          suppliers). Changes saved by distributors reflect immediately for pharmacies.
        </p>
      ) : null}

      {!isPharmacy && !isDistributor && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only verified pharmacy accounts can request stock from distributors.
        </div>
      )}

      {/* Distributor: Add Medicine to Wholesale Stock Panel */}
      {isDistributor && showAddForm ? (
        <section
          aria-labelledby="add-distributor-stock-heading"
          className="app-card mb-6 border-brand-200 p-5 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="add-distributor-stock-heading"
                className="text-lg font-extrabold text-ink"
              >
                Add Medicine to My Distributor Stock
              </h2>
              <p className="text-xs text-muted">
                Pick a Pakistani formulary medicine to auto-fill or enter a new
                product with wholesale PKR price and available stock units.
              </p>
            </div>
            <select
              aria-label="Quick-fill from Pakistani Formulary"
              className="app-input max-w-xs py-2 text-xs"
              defaultValue=""
              onChange={(e) => handleSelectFormularyPreset(e.target.value)}
            >
              <option value="" disabled>
                Quick-fill from Pakistani Formulary…
              </option>
              {PAKISTAN_SYNTHETIC_MEDICINES.map((med) => (
                <option key={med.id} value={med.id}>
                  {med.name} — {med.genericName}
                </option>
              ))}
            </select>
          </div>

          <form
            onSubmit={handleAddMedicineSubmit}
            className="mt-4 grid gap-4 md:grid-cols-3"
          >
            <FormInput
              id="dist-add-name"
              label="Medicine / Brand name"
              placeholder="e.g. Augmentin 625mg Tablet"
              required
              value={newMed.medicineName}
              onChange={(e) =>
                setNewMed((c) => ({ ...c, medicineName: e.target.value }))
              }
            />
            <FormInput
              id="dist-add-generic"
              label="Generic formula"
              placeholder="e.g. Amoxicillin + Clavulanic Acid"
              required
              value={newMed.genericName}
              onChange={(e) =>
                setNewMed((c) => ({ ...c, genericName: e.target.value }))
              }
            />
            <FormInput
              id="dist-add-strength"
              label="Strength"
              placeholder="e.g. 625mg"
              value={newMed.strengthText}
              onChange={(e) =>
                setNewMed((c) => ({ ...c, strengthText: e.target.value }))
              }
            />
            <label className="grid gap-2 text-sm font-bold text-slate-700">
              Dosage form
              <select
                className="app-input"
                value={newMed.dosageForm}
                onChange={(e) =>
                  setNewMed((c) => ({ ...c, dosageForm: e.target.value }))
                }
              >
                {[
                  "Tablet",
                  "Capsule",
                  "Syrup",
                  "Suspension",
                  "Injection",
                  "Inhaler",
                  "Drops",
                  "Cream",
                ].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-bold text-slate-700">
              Category
              <select
                className="app-input"
                value={newMed.category}
                onChange={(e) =>
                  setNewMed((c) => ({ ...c, category: e.target.value }))
                }
              >
                {SUPPLIER_CATEGORY_NAMES.filter((c) => c !== "All").map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>
            <FormInput
              id="dist-add-mfr"
              label="Manufacturer"
              placeholder="e.g. GSK Pakistan"
              value={newMed.manufacturerName}
              onChange={(e) =>
                setNewMed((c) => ({ ...c, manufacturerName: e.target.value }))
              }
            />
            <FormInput
              id="dist-add-price"
              label="Wholesale price (PKR)"
              type="number"
              min="1"
              required
              value={newMed.wholesalePrice}
              onChange={(e) =>
                setNewMed((c) => ({ ...c, wholesalePrice: e.target.value }))
              }
            />
            <FormInput
              id="dist-add-units"
              label="Available stock (units)"
              type="number"
              min="0"
              required
              value={newMed.stockUnits}
              onChange={(e) =>
                setNewMed((c) => ({ ...c, stockUnits: e.target.value }))
              }
            />
            <div className="flex flex-col justify-end gap-2">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <input
                  type="checkbox"
                  checked={newMed.controlled}
                  onChange={(e) =>
                    setNewMed((c) => ({ ...c, controlled: e.target.checked }))
                  }
                />
                Controlled medicine (documented orders only)
              </label>
              <Button type="submit" icon={Plus} isLoading={savingStock}>
                Save to My Stock
              </Button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Distributor-Based Catalogue Selector (visible to Pharmacies & Distributors) */}
      {distributors.length > 0 ? (
        <section
          aria-label="Filter by Islamabad distributor catalogue"
          className="mb-5"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedDistributorId("all")}
              className={`rounded-2xl border px-4 py-2.5 text-left text-xs font-extrabold transition ${
                selectedDistributorId === "all"
                  ? "border-brand-600 bg-brand-600 text-white shadow-button"
                  : "border-slate-200 bg-white text-ink hover:bg-brand-50"
              }`}
            >
              All Distributors ({distributors.length})
            </button>

            {distributors.map((dist) => {
              const active = selectedDistributorId === dist.id;
              const isMine = isDistributor && userProfile?.uid === dist.id;
              return (
                <button
                  key={dist.id}
                  type="button"
                  onClick={() => setSelectedDistributorId(dist.id)}
                  className={`rounded-2xl border px-4 py-2 text-left text-xs transition ${
                    active
                      ? "border-brand-600 bg-brand-600 text-white shadow-button"
                      : "border-slate-200 bg-white text-ink hover:bg-brand-50"
                  }`}
                >
                  <span className="flex items-center gap-1.5 font-extrabold">
                    <BadgeCheck
                      className={`h-3.5 w-3.5 ${
                        active ? "text-white" : "text-sky-600"
                      }`}
                    />
                    {dist.distributorName}
                    {isMine ? " (You)" : ""}
                  </span>
                  <span
                    className={`mt-0.5 block text-[11px] ${
                      active ? "text-brand-100" : "text-muted"
                    }`}
                  >
                    {dist.dslLicenseNumber} · {dist.inStockCount}/{dist.totalProducts}{" "}
                    in stock
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Search, Category & Availability Filters */}
      <div className="app-card mb-6 p-4">
        <div className="grid gap-4 md:grid-cols-[1fr_220px_auto]">
          <div className="relative">
            <Search
              className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              className="app-input w-full pl-9"
              aria-label="Search supplier catalogue"
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, formula, manufacturer or category..."
              value={search}
            />
          </div>
          <label className="sr-only" htmlFor="supplier-category">
            Category
          </label>
          <select
            id="supplier-category"
            className="app-input"
            onChange={(e) => setCategory(e.target.value)}
            value={category}
          >
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-ink">
              <input
                type="checkbox"
                checked={onlyInStock}
                onChange={(e) => setOnlyInStock(e.target.checked)}
              />
              In stock only
            </label>
            {isDistributor ? (
              <label className="flex cursor-pointer items-center gap-2 rounded-2xl border border-brand-200 bg-brand-50 px-3.5 py-2.5 text-xs font-bold text-brand-900">
                <input
                  type="checkbox"
                  checked={onlyMyStock}
                  onChange={(e) => setOnlyMyStock(e.target.checked)}
                />
                My stock ({myStock.size})
              </label>
            ) : null}
          </div>
        </div>
        <p className="mt-2 text-xs text-muted" aria-live="polite">
          {loading
            ? "Loading…"
            : `${filtered.length} of ${medicines.length} products${
                selectedDistributor
                  ? ` · Viewing ${selectedDistributor.distributorName}`
                  : ""
              }`}
        </p>
      </div>

      {loading ? (
        <LoadingSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No medicines found."
          description="Try changing the distributor, search, or category filter."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.slice(0, 90).map((medicine) => {
            const mine = myStock.get(medicine.id);
            const visibleOffers =
              selectedDistributorId === "all"
                ? medicine.offers || []
                : (medicine.offers || []).filter(
                    (o) => o.distributorId === selectedDistributorId,
                  );
            const inStockOffers = visibleOffers.filter((o) => o.inStock);
            const displayPrice = inStockOffers.length
              ? Math.min(...inStockOffers.map((o) => o.wholesalePrice))
              : null;

            return (
              <li key={medicine.id} className="app-card flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-ink">
                      {medicine.name || "Unknown"}
                    </h2>
                    {medicine.generic ? (
                      <p className="mt-0.5 text-xs text-muted">
                        {medicine.generic}
                      </p>
                    ) : null}
                  </div>
                  {medicine.category ? (
                    <span className="shrink-0 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-800">
                      {medicine.category}
                    </span>
                  ) : null}
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-bold">
                  {medicine.prescriptionRequired === "Rx" ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-700">
                      Prescription only
                    </span>
                  ) : null}
                  {medicine.controlled ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      Controlled: documented orders only
                    </span>
                  ) : null}
                  {mine ? (
                    <span
                      className={`rounded-full px-2 py-0.5 ${
                        mine.stockUnits > 0
                          ? "bg-emerald-100 text-emerald-900"
                          : "bg-rose-100 text-rose-900"
                      }`}
                    >
                      You stock this: {mine.stockUnits} units
                    </span>
                  ) : null}
                </div>

                <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <dt className="text-xs text-muted">
                      {isSynthetic ? "Lowest wholesale" : "Price"}
                    </dt>
                    <dd className="font-bold text-ink">
                      {displayPrice
                        ? "PKR " + displayPrice
                        : medicine.price && selectedDistributorId === "all"
                          ? "PKR " + medicine.price
                          : "Out of stock"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Form</dt>
                    <dd className="font-bold text-ink">
                      {medicine.form || "N/A"}
                    </dd>
                  </div>
                </dl>

                {medicine.manufacturer ? (
                  <p className="mt-2 text-xs text-muted">
                    Manufacturer:{" "}
                    <span className="font-bold text-ink">
                      {medicine.manufacturer}
                    </span>
                  </p>
                ) : null}

                {/* Distributor-Based Availability & Pricing List */}
                {visibleOffers.length ? (
                  <ul
                    className="mt-3 space-y-1.5 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5 text-xs"
                    aria-label="Distributors listing this product"
                  >
                    {visibleOffers.map((offer) => (
                      <li
                        key={offer.distributorId}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate font-semibold text-ink">
                          {offer.distributorName}
                        </span>
                        {offer.inStock ? (
                          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />
                            In Stock ({offer.stockUnits}) · PKR{" "}
                            {offer.wholesalePrice}
                          </span>
                        ) : (
                          <span className="shrink-0 font-semibold text-rose-700">
                            Out of stock
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {/* Distributor inline stock controls for items they carry */}
                {isDistributor && mine ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={mine.stockUnits <= 0}
                        onClick={() =>
                          handleAdjustMyStock(
                            medicine.id,
                            medicine.name,
                            -10,
                            mine.stockUnits,
                          )
                        }
                        aria-label={`Decrease ${medicine.name} stock by 10`}
                        className="rounded-lg border border-slate-200 px-2 py-1 font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                      >
                        <Minus className="inline h-3 w-3" /> 10
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAdjustMyStock(
                            medicine.id,
                            medicine.name,
                            10,
                            mine.stockUnits,
                          )
                        }
                        aria-label={`Increase ${medicine.name} stock by 10`}
                        className="rounded-lg border border-slate-200 px-2 py-1 font-bold text-slate-700 hover:bg-slate-100"
                      >
                        <Plus className="inline h-3 w-3" /> 10
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleRemoveFromMyStock(medicine.id, medicine.name)
                      }
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                ) : isDistributor && !mine ? (
                  <div className="mt-auto pt-4">
                    <Button
                      variant="secondary"
                      className="w-full"
                      icon={Plus}
                      onClick={() => {
                        addDistributorMedicine(userProfile, {
                          medicineId: medicine.id,
                          medicineName: medicine.name,
                          genericName: medicine.genericName || medicine.generic,
                          dosageForm: medicine.form,
                          category: medicine.category,
                          manufacturerName: medicine.manufacturer,
                          wholesalePrice: medicine.price || 150,
                          stockUnits: 50,
                          prescriptionRequired: medicine.prescriptionRequired,
                          controlled: medicine.controlled,
                        });
                        refreshSyntheticData();
                        showToast(
                          `Added "${medicine.name}" (50 units) to your stock.`,
                          "success",
                        );
                      }}
                    >
                      Add to My Stock
                    </Button>
                  </div>
                ) : null}

                {medicine.sourceUrl ? (
                  <a
                    className="mt-1 text-xs font-bold text-brand-700 hover:underline"
                    href={medicine.sourceUrl}
                    rel="noreferrer"
                    target="_blank"
                  >
                    View on DrugsInfo
                  </a>
                ) : null}

                {medicine.uses?.length ? (
                  <div className="mt-3">
                    <p className="mb-1 text-xs text-muted">Uses</p>
                    <ul className="list-inside list-disc space-y-0.5 text-xs text-ink">
                      {medicine.uses.slice(0, 3).map((use) => (
                        <li key={use}>{use}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {medicine.sideEffects?.length ? (
                  <>
                    {expanded === medicine.id ? (
                      <ul className="mt-3 list-inside list-disc space-y-0.5 text-xs text-ink">
                        {medicine.sideEffects.slice(0, 5).map((se) => (
                          <li key={se}>{se}</li>
                        ))}
                      </ul>
                    ) : null}
                    <button
                      className="mt-2 text-left text-xs font-bold text-brand-700 hover:underline"
                      aria-expanded={expanded === medicine.id}
                      onClick={() =>
                        setExpanded(expanded === medicine.id ? null : medicine.id)
                      }
                      type="button"
                    >
                      {expanded === medicine.id
                        ? "Hide side effects"
                        : "Show side effects"}
                    </button>
                  </>
                ) : null}

                {isPharmacy ? (
                  <div className="mt-auto pt-4">
                    <Button
                      className="w-full"
                      icon={Truck}
                      isLoading={requesting === medicine.id}
                      onClick={() => handleRequest(medicine)}
                      disabled={!isActivePharmacy}
                    >
                      Request from distributors
                    </Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {filtered.length > 90 ? (
        <p className="mt-4 text-center text-xs text-muted">
          Showing the first 90 products. Search to narrow the list.
        </p>
      ) : null}

      {isActivePharmacy ? (
        <PostRequestModal
          isOpen={Boolean(requestData)}
          onClose={() => setRequestData(null)}
          user={userProfile}
          initialData={requestData}
        />
      ) : null}
    </>
  );
}
