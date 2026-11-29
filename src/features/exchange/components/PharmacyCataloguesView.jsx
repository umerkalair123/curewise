import {
  Building2,
  Calendar,
  FileSpreadsheet,
  FolderOpen,
  Inbox,
  MapPin,
  Pill,
  Send,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import CatalogueInspectorModal from "./CatalogueInspectorModal.jsx";
import {
  deleteSharedCatalogue,
  subscribeSharedCatalogues,
} from "../services/inventoryService.js";

function formatDate(ts) {
  if (!ts) return "Recently";
  const date = ts.toDate ? ts.toDate() : new Date(ts);
  return date.toLocaleDateString("en-PK", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function PharmacyCataloguesView({
  currentUser,
  isPharmacy,
  onOpenShareModal,
  onRequestMedicine,
}) {
  const { showToast } = useToast();

  const [activeSubTab, setActiveSubTab] = useState("received"); // "received" | "sent"
  const [catalogues, setCatalogues] = useState({ received: [], sent: [] });
  const [loading, setLoading] = useState(true);
  const [inspectingCatalogue, setInspectingCatalogue] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  useEffect(() => {
    if (!currentUser?.uid) {
      setLoading(false);
      return;
    }
    setLoading(true);

    const unsubscribe = subscribeSharedCatalogues(
      currentUser.uid,
      (data) => {
        setCatalogues(data);
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) console.error(error);
        showToast("Could not load shared catalogues.", "error");
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [currentUser?.uid, showToast]);

  const handleDelete = async (catalogueId) => {
    if (!window.confirm("Are you sure you want to revoke and delete this shared catalogue?")) {
      return;
    }
    setDeletingId(catalogueId);
    try {
      await deleteSharedCatalogue(catalogueId);
      showToast("Shared catalogue revoked.", "success");
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Could not revoke catalogue.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  const currentList =
    activeSubTab === "received" ? catalogues.received : catalogues.sent;

  return (
    <div className="space-y-6">
      {/* Top Banner & Action Controls */}
      <div className="app-card p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-extrabold text-ink flex items-center gap-2">
              <Building2 className="h-5 w-5 text-brand-600" />
              Targeted Pharmacy & Branch Catalogues
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Securely share complete stock lists directly between D.Watson branches or partner pharmacies.
            </p>
          </div>

          {isPharmacy && (
            <Button
              icon={FileSpreadsheet}
              onClick={onOpenShareModal}
              className="text-xs py-2 px-3.5 shrink-0"
            >
              Share Catalogue With Branch
            </Button>
          )}
        </div>

        {/* Sub-tabs: Received vs Sent */}
        <div className="mt-5 flex gap-2 border-b border-slate-200">
          <button
            onClick={() => setActiveSubTab("received")}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
              activeSubTab === "received"
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-muted hover:text-ink"
            }`}
            type="button"
          >
            <Inbox className="h-4 w-4" />
            Received From Branches / Partners ({catalogues.received.length})
          </button>

          <button
            onClick={() => setActiveSubTab("sent")}
            className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-bold transition ${
              activeSubTab === "sent"
                ? "border-brand-600 text-brand-600"
                : "border-transparent text-muted hover:text-ink"
            }`}
            type="button"
          >
            <Send className="h-4 w-4" />
            Sent by Me ({catalogues.sent.length})
          </button>
        </div>
      </div>

      {/* Grid of Shared Catalogues */}
      {loading ? (
        <LoadingSkeleton count={3} />
      ) : currentList.length === 0 ? (
        <EmptyState
          icon={activeSubTab === "received" ? Inbox : Send}
          title={
            activeSubTab === "received"
              ? "No catalogues shared with your branch yet."
              : "You haven't shared a catalogue with another branch yet."
          }
          description={
            activeSubTab === "received"
              ? "When another D.Watson branch or partner pharmacy shares their stock CSV with you, it will appear here so you can open and inspect it."
              : "Click 'Share Catalogue With Branch' to send your stock list directly to a specific pharmacy branch."
          }
          action={
            isPharmacy && activeSubTab === "sent" ? (
              <Button icon={FileSpreadsheet} onClick={onOpenShareModal} className="mt-3">
                Share My First Branch Catalogue
              </Button>
            ) : null
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {currentList.map((cat) => {
            const isSender = cat.senderId === currentUser?.uid;
            const counterpartName = isSender ? cat.recipientName : cat.senderName;
            const counterpartCity = isSender ? cat.recipientCity : cat.senderCity;

            return (
              <div
                key={cat.id}
                className="app-card flex flex-col justify-between p-5 transition hover:border-brand-300"
              >
                <div>
                  {/* Top Branch Badges */}
                  <div className="flex items-center justify-between text-xs mb-2.5">
                    <span className="flex items-center gap-1.5 font-bold text-ink truncate max-w-[200px]">
                      <Building2 className="h-4 w-4 text-brand-600 shrink-0" />
                      {counterpartName}
                    </span>
                    <span className="flex items-center gap-0.5 text-muted shrink-0 text-[11px]">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      {counterpartCity || "Islamabad"}
                    </span>
                  </div>

                  {/* Catalogue Title */}
                  <h4 className="font-extrabold text-ink text-base line-clamp-1">
                    {cat.title || "Branch Stock Catalogue"}
                  </h4>

                  {/* Medicines Count Pill */}
                  <div className="mt-2.5 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-700">
                      <Pill className="h-3.5 w-3.5" />
                      {cat.itemCount || (cat.items ? cat.items.length : 0)} medicines
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {formatDate(cat.createdAt)}
                    </span>
                  </div>

                  {/* Sender Note */}
                  {cat.note && (
                    <div className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-700 border border-slate-100 line-clamp-2">
                      <span className="font-bold text-slate-900">Note: </span>
                      {cat.note}
                    </div>
                  )}
                </div>

                {/* Card Actions */}
                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center gap-2">
                  <Button
                    icon={FolderOpen}
                    onClick={() => setInspectingCatalogue(cat)}
                    className="flex-1 text-xs py-2"
                  >
                    Open & Inspect Catalogue
                  </Button>

                  {isSender && (
                    <button
                      onClick={() => handleDelete(cat.id)}
                      disabled={deletingId === cat.id}
                      className="p-2 rounded-xl text-muted hover:text-rose-600 hover:bg-rose-50 transition"
                      title="Revoke / Delete Catalogue"
                      type="button"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Direct Catalogue Inspector Modal (Opens Right There!) */}
      {inspectingCatalogue && (
        <CatalogueInspectorModal
          isOpen={Boolean(inspectingCatalogue)}
          onClose={() => setInspectingCatalogue(null)}
          catalogue={inspectingCatalogue}
          onRequestMedicine={(item) => {
            setInspectingCatalogue(null);
            onRequestMedicine?.(item);
          }}
        />
      )}
    </div>
  );
}
