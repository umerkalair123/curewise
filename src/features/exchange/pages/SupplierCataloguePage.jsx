import { PackageSearch, Search, ShieldAlert, ShoppingBag, Truck } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { addDoc, collection, getDocs, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { isSyntheticPakistanDbMode } from "@/features/medicines/services/medicineRepository.js";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";
import PostRequestModal from "../components/PostRequestModal.jsx";
import {
  SUPPLIER_CATEGORY_NAMES,
  getDistributorCatalogue,
  getSupplierCatalogue,
} from "../data/islamabadDistributorsData.js";

export default function SupplierCataloguePage() {
  const { userProfile } = useAuth();
  const { showToast } = useOptionalToast();
  const [medicines, setMedicines] = useState([]);
  const [isSynthetic, setIsSynthetic] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [requesting, setRequesting] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [requestData, setRequestData] = useState(null);

  const isPharmacy = userProfile?.role === "pharmacy";
  const isActivePharmacy = isPharmacy && userProfile?.status === "active";
  const isDistributor = userProfile?.role === "distributor";

  useEffect(() => {
    let active = true;
    async function load() {
      const useSynthetic =
        !db || isSyntheticPakistanDbMode() || Boolean(userProfile?.isSandbox);
      if (useSynthetic) {
        if (active) {
          setMedicines(getSupplierCatalogue());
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
        } else {
          setMedicines(getSupplierCatalogue());
          setIsSynthetic(true);
        }
      } catch (err) {
        if (import.meta.env.DEV) console.error(err);
        if (active) {
          setMedicines(getSupplierCatalogue());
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
  }, [userProfile?.isSandbox]);

  const myStock = useMemo(() => {
    if (!isDistributor) return new Map();
    return new Map(
      getDistributorCatalogue(userProfile?.uid).map((line) => [line.medicineId, line]),
    );
  }, [isDistributor, userProfile?.uid]);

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
    return matchSearch && matchCategory;
  });

  const handleRequest = async (medicine) => {
    if (!isActivePharmacy) {
      showToast("Only verified pharmacy accounts can request stock.", "error");
      return;
    }
    if (isSynthetic) {
      const inStock = (medicine.offers || []).filter((o) => o.inStock);
      setRequestData({
        medicineName: medicine.name,
        genericFormula: medicine.generic,
        quantity: "20",
        urgency: "normal",
        notes: inStock.length
          ? `Listed in stock by: ${inStock.map((o) => o.distributorName).join("; ")}.`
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

  return (
    <>
      <PageHeader
        title="Supplier Catalogue"
        description={
          isDistributor
            ? "What licensed Islamabad distributors list, with your own stock marked on each product."
            : "Products listed by DSL-licensed Islamabad distributors, with wholesale prices and availability. Requests go to distributors only."
        }
        icon={ShoppingBag}
      />

      {isSynthetic ? (
        <p className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-700">
          Showing synthetic test data for 3 Islamabad distributors. Prices are
          illustrative.
        </p>
      ) : null}

      {!isPharmacy && !isDistributor && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only verified pharmacy accounts can request stock from distributors.
        </div>
      )}

      <div className="app-card mb-6 p-4">
        <div className="grid gap-4 md:grid-cols-[1fr_240px]">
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
        </div>
        <p className="mt-2 text-xs text-muted" aria-live="polite">
          {loading ? "Loading…" : `${filtered.length} of ${medicines.length} products`}
        </p>
      </div>

      {loading ? (
        <LoadingSkeleton count={6} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={PackageSearch}
          title="No medicines found."
          description="Try changing the search or category filter."
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.slice(0, 90).map((medicine) => {
            const mine = myStock.get(medicine.id);
            return (
              <li key={medicine.id} className="app-card flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-extrabold text-ink">{medicine.name || "Unknown"}</h2>
                    {medicine.generic ? (
                      <p className="mt-0.5 text-xs text-muted">{medicine.generic}</p>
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
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-emerald-900">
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
                      {medicine.price ? "PKR " + medicine.price : "Out of stock"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Form</dt>
                    <dd className="font-bold text-ink">{medicine.form || "N/A"}</dd>
                  </div>
                </dl>

                {medicine.manufacturer ? (
                  <p className="mt-2 text-xs text-muted">
                    Manufacturer:{" "}
                    <span className="font-bold text-ink">{medicine.manufacturer}</span>
                  </p>
                ) : null}

                {medicine.offers?.length ? (
                  <ul className="mt-3 space-y-1 text-xs" aria-label="Distributors listing this product">
                    {medicine.offers.map((offer) => (
                      <li key={offer.distributorId} className="flex items-center justify-between gap-2">
                        <span className="truncate text-ink">{offer.distributorName}</span>
                        <span className={offer.inStock ? "font-bold text-emerald-800" : "text-muted"}>
                          {offer.inStock ? `PKR ${offer.wholesalePrice}` : "Out of stock"}
                        </span>
                      </li>
                    ))}
                  </ul>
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
                      onClick={() => setExpanded(expanded === medicine.id ? null : medicine.id)}
                      type="button"
                    >
                      {expanded === medicine.id ? "Hide side effects" : "Show side effects"}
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
