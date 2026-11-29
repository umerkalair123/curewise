import {
  Building2,
  Check,
  Loader2,
  MapPin,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import {
  addUserBranch,
  getPartnerPharmacies,
} from "../services/inventoryService.js";

/**
 * Modal that allows a pharmacy to discover and connect other pharmacies
 * to their personal "Pharmacy Branches" network.
 */
export default function AddBranchModal({
  isOpen,
  onClose,
  currentUser,
  existingBranchIds = [],
  onBranchAdded,
}) {
  const { showToast } = useToast();
  const [searchTerm, setSearchTerm] = useState("");
  const [pharmacies, setPharmacies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [addingId, setAddingId] = useState("");

  useEffect(() => {
    if (isOpen && currentUser?.uid) {
      setLoading(true);
      getPartnerPharmacies(currentUser.uid)
        .then((list) => {
          setPharmacies(list);
        })
        .catch((err) => {
          if (import.meta.env.DEV) console.error(err);
          showToast("Could not load pharmacy directory.", "error");
        })
        .finally(() => setLoading(false));
    }
  }, [isOpen, currentUser?.uid, showToast]);

  const filteredPharmacies = useMemo(() => {
    if (!searchTerm.trim()) return pharmacies;
    const q = searchTerm.toLowerCase().trim();
    return pharmacies.filter(
      (p) =>
        (p.pharmacyName || p.fullName || "")?.toLowerCase().includes(q) ||
        (p.city || "")?.toLowerCase().includes(q),
    );
  }, [pharmacies, searchTerm]);

  if (!isOpen) return null;

  const handleAddBranch = async (pharmacy) => {
    setAddingId(pharmacy.id);
    try {
      const added = await addUserBranch(currentUser.uid, pharmacy);
      showToast(
        `Added ${pharmacy.pharmacyName || pharmacy.fullName} to your branches!`,
        "success",
      );
      onBranchAdded?.(added || pharmacy);
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Could not add branch. Please try again.", "error");
    } finally {
      setAddingId("");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="app-card w-full max-w-xl max-h-[85vh] flex flex-col p-6 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-ink">
                Add Pharmacy to Your Pharmacy Branches
              </h2>
              <p className="text-xs text-muted">
                Search verified pharmacies in Pakistan and add them to your active branch list.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-muted hover:text-ink p-1 rounded-lg"
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Search */}
        <div className="py-3 border-b border-slate-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              className="app-input w-full pl-9 text-sm"
              placeholder="Search by pharmacy name or city (e.g. D.Watson, Shaheen, Islamabad)…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        {/* Pharmacy List */}
        <div className="flex-1 overflow-y-auto py-3 space-y-2">
          {loading ? (
            <div className="flex items-center justify-center py-12 text-sm text-muted">
              <Loader2 className="h-5 w-5 animate-spin mr-2 text-brand-600" />
              Loading verified pharmacies…
            </div>
          ) : filteredPharmacies.length === 0 ? (
            <div className="text-center py-12 text-sm text-muted">
              No pharmacies matched &quot;{searchTerm}&quot;
            </div>
          ) : (
            filteredPharmacies.map((pharm) => {
              const isAdded = existingBranchIds.includes(pharm.id);
              const isBusy = addingId === pharm.id;

              return (
                <div
                  key={pharm.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 hover:border-brand-200 transition"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                      <Building2 className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-ink text-sm truncate">
                        {pharm.pharmacyName || pharm.fullName || "Pharmacy"}
                      </p>
                      <p className="flex items-center gap-1 text-xs text-muted">
                        <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                        {pharm.city || "Pakistan"}
                      </p>
                    </div>
                  </div>

                  <div>
                    {isAdded ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
                        <Check className="h-3.5 w-3.5" /> Added
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        className="text-xs py-1.5 px-3 inline-flex items-center gap-1"
                        icon={Plus}
                        isLoading={isBusy}
                        disabled={isBusy}
                        onClick={() => handleAddBranch(pharm)}
                      >
                        Add Branch
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-slate-200 pt-3">
          <Button variant="secondary" onClick={onClose} type="button">
            Done
          </Button>
        </div>
      </div>
    </div>
  );
}
