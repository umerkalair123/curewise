import { PackageSearch, Search, ShoppingBag } from "lucide-react";
import { useEffect, useState } from "react";
import { addDoc, collection, getDocs, orderBy, query, serverTimestamp } from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";

const CATEGORIES = [
  "All",
  "Pain Relief",
  "Antibiotics",
  "Gastro",
  "Respiratory",
  "Allergy",
  "Vitamins & Supplements",
  "Diabetes",
  "Cardiovascular",
  "Cold & Flu",
  "Steroids",
];

export default function SupplierCataloguePage() {
  const { userProfile } = useAuth();
  const { showToast } = useToast();
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [requesting, setRequesting] = useState(null);
  const [expanded, setExpanded] = useState(null);

  const isPharmacy = userProfile && userProfile.role === "pharmacy";

  useEffect(() => {
    async function load() {
      try {
        const q = query(
          collection(db, "supplierCatalogue"),
          orderBy("name", "asc"),
        );
        const snap = await getDocs(q);
        setMedicines(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        if (import.meta.env.DEV) console.error(err);
        showToast("Could not load supplier catalogue.", "error");
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [showToast]);

  const filtered = medicines.filter((m) => {
    const name = m.name || "";
    const cat = m.category || "";
    const generic = m.generic || "";
    const matchSearch =
      !search.trim() ||
      name.toLowerCase().includes(search.toLowerCase()) ||
      cat.toLowerCase().includes(search.toLowerCase()) ||
      generic.toLowerCase().includes(search.toLowerCase());
    const matchCategory = category === "All" || cat === category;
    return matchSearch && matchCategory;
  });

  const handleRequest = async (medicine) => {
    if (!isPharmacy) {
      showToast("Only pharmacy accounts can place procurement requests.", "error");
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
        description="Browse medicines from our supplier network and submit procurement requests."
        icon={ShoppingBag}
      />

      {!isPharmacy && (
        <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only verified pharmacy accounts can submit procurement requests.
        </div>
      )}

      <div className="app-card mb-6 p-4">
        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              className="app-input w-full pl-9"
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, generic, or category..."
              value={search}
            />
          </div>
          <select
            className="app-input"
            onChange={(e) => setCategory(e.target.value)}
            value={category}
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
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
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((medicine) => (
            <div key={medicine.id} className="app-card flex flex-col p-5">

              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-extrabold text-ink">{medicine.name || "Unknown"}</p>
                  {medicine.generic ? (
                    <p className="mt-0.5 text-xs text-muted">{medicine.generic}</p>
                  ) : null}
                </div>
                {medicine.category ? (
                  <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-700 shrink-0">
                    {medicine.category}
                  </span>
                ) : null}
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <div>
                  <p className="text-xs text-muted">Price</p>
                  <p className="font-bold text-ink">
                    {medicine.price ? "PKR " + medicine.price : "N/A"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted">Form</p>
                  <p className="font-bold text-ink">{medicine.form || "N/A"}</p>
                </div>
              </div>

              {medicine.manufacturer ? (
                <p className="mt-3 text-xs text-muted">
                  Manufacturer:{" "}
                  <span className="font-bold text-ink">{medicine.manufacturer}</span>
                </p>
              ) : null}

              {medicine.sourceUrl ? (
                <a
                  className="mt-1 text-xs font-bold text-brand-600 hover:underline"
                  href={medicine.sourceUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  View on DrugsInfo
                </a>
              ) : null}

              {medicine.uses && medicine.uses.length > 0 ? (
                <div className="mt-3">
                  <p className="text-xs text-muted mb-1">Uses</p>
                  <ul className="text-xs text-ink list-disc list-inside space-y-0.5">
                    {medicine.uses.slice(0, 3).map((use, i) => (
                      <li key={i}>{use}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {expanded === medicine.id && medicine.sideEffects && medicine.sideEffects.length > 0 ? (
                <div className="mt-3">
                  <p className="text-xs text-muted mb-1">Side Effects</p>
                  <ul className="text-xs text-ink list-disc list-inside space-y-0.5">
                    {medicine.sideEffects.slice(0, 5).map((se, i) => (
                      <li key={i}>{se}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <button
                className="mt-2 text-xs text-brand-600 hover:underline text-left"
                onClick={() => setExpanded(expanded === medicine.id ? null : medicine.id)}
                type="button"
              >
                {expanded === medicine.id ? "Show less" : "Show side effects"}
              </button>

              <div className="mt-4">
                <Button
                  className="w-full"
                  isLoading={requesting === medicine.id}
                  onClick={() => handleRequest(medicine)}
                  disabled={!isPharmacy}
                >
                  Request Procurement
                </Button>
              </div>

            </div>
          ))}
        </div>
      )}
    </>
  );
}