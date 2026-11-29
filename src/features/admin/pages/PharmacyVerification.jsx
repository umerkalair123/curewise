import { CheckCircle, Search, ShieldCheck, Store, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import DataTable from "@/shared/components/ui/DataTable.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SearchInput from "@/shared/components/ui/SearchInput.jsx";
import StatusBadge from "@/shared/components/ui/StatusBadge.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import {
  getAllPharmacies,
  rejectPharmacy,
  verifyPharmacy,
} from "../services/adminService.js";

function formatDate(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(value);
  return date.toLocaleDateString("en-PK", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function ConfirmActionModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  actionLabel,
  danger,
  isLoading,
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="app-card w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-extrabold text-ink">{title}</h2>
          <button
            className="text-muted hover:text-ink"
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-700">{description}</p>
        <div className="mt-6 flex justify-end gap-3">
          <Button disabled={isLoading} onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button
            disabled={isLoading}
            onClick={onConfirm}
            variant={danger ? "danger" : "primary"}
          >
            {isLoading ? "Processing…" : actionLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function PharmacyVerification() {
  const { showToast } = useToast();
  const [pharmacies, setPharmacies] = useState([]);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    let ignore = false;
    setStatus("loading");
    getAllPharmacies()
      .then((result) => {
        if (!ignore) {
          setPharmacies(result);
          setStatus("success");
        }
      })
      .catch((err) => {
        if (!ignore) {
          if (import.meta.env.DEV) console.error(err);
          setError("Could not load pharmacy accounts. Please try again.");
          setStatus("error");
        }
      });
    return () => { ignore = true; };
  }, []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return pharmacies.filter((p) => {
      const matchSearch =
        !q ||
        [p.fullName, p.email, p.pharmacyName, p.drapLicenseNumber, p.city]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q));
      const matchFilter =
        filterStatus === "all" ||
        (filterStatus === "pending" && !p.verified && !p.verificationRejected) ||
        (filterStatus === "verified" && p.verified) ||
        (filterStatus === "rejected" && p.verificationRejected);
      return matchSearch && matchFilter;
    });
  }, [pharmacies, search, filterStatus]);

  function getVerificationStatus(p) {
    if (p.verified) return "verified";
    if (p.verificationRejected) return "rejected";
    return "pending";
  }

  const confirmAction = async () => {
    if (!pendingAction || actionLoading) return;
    setActionLoading(true);
    const { type, pharmacy } = pendingAction;
    try {
      if (type === "verify") {
        await verifyPharmacy(pharmacy.id);
        setPharmacies((prev) =>
          prev.map((p) =>
            p.id === pharmacy.id
              ? { ...p, verified: true, verificationRejected: false, status: "active" }
              : p,
          ),
        );
        showToast((pharmacy.pharmacyName || pharmacy.fullName) + " has been verified.", "success");
      } else {
        await rejectPharmacy(pharmacy.id);
        setPharmacies((prev) =>
          prev.map((p) =>
            p.id === pharmacy.id
              ? { ...p, verified: false, verificationRejected: true, status: "suspended" }
              : p,
          ),
        );
        showToast((pharmacy.pharmacyName || pharmacy.fullName) + " has been rejected.", "success");
      }
      setPendingAction(null);
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Action could not be completed. Please try again.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      key: "pharmacy",
      label: "Pharmacy",
      render: (p) => (
        <div>
          <p className="font-bold text-ink">{p.pharmacyName || p.fullName || "—"}</p>
          <p className="text-xs text-muted">{p.email}</p>
        </div>
      ),
    },
    {
      key: "license",
      label: "DRAP License",
      render: (p) => (
        <span className="font-mono text-sm text-ink">
          {p.drapLicenseNumber || "—"}
        </span>
      ),
    },
    {
      key: "city",
      label: "City",
      render: (p) => p.city || "—",
    },
    {
      key: "registered",
      label: "Registered",
      render: (p) => formatDate(p.createdAt),
    },
    {
      key: "status",
      label: "Verification",
      render: (p) => <StatusBadge status={getVerificationStatus(p)} />,
    },
    {
      key: "actions",
      label: "Actions",
      render: (p) => {
        if (p.verified) {
          return (
            <Button
              icon={X}
              onClick={() => setPendingAction({ type: "reject", pharmacy: p })}
              variant="danger"
            >
              Revoke
            </Button>
          );
        }
        return (
          <div className="flex flex-wrap gap-2">
            <Button
              icon={CheckCircle}
              onClick={() => setPendingAction({ type: "verify", pharmacy: p })}
            >
              Verify
            </Button>
            {!p.verificationRejected && (
              <Button
                icon={X}
                onClick={() => setPendingAction({ type: "reject", pharmacy: p })}
                variant="danger"
              >
                Reject
              </Button>
            )}
          </div>
        );
      },
    },
  ];

  const pharmacyName =
    (pendingAction && pendingAction.pharmacy && (pendingAction.pharmacy.pharmacyName || pendingAction.pharmacy.fullName)) ||
    "this pharmacy";
  const isVerifying = pendingAction && pendingAction.type === "verify";

  return (
    <>
      <PageHeader
        description="Review and verify pharmacy accounts before they can access procurement features."
        icon={Store}
        title="Pharmacy Verification"
      />

      <div className="mt-6 app-card p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
          <SearchInput
            label="Search pharmacies"
            onChange={setSearch}
            onClear={() => setSearch("")}
            placeholder="Search by name, email, license, or city"
            value={search}
          />
          <label className="grid gap-2 text-sm font-bold text-muted">
            Verification status
            <select
              className="app-input"
              onChange={(e) => setFilterStatus(e.target.value)}
              value={filterStatus}
            >
              <option value="all">All pharmacies</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
          </label>
        </div>
      </div>

      <div className="mt-6">
        {status === "loading" && <LoadingSkeleton count={4} />}
        {status === "error" && (
          <ErrorMessage
            message={error}
            title="Pharmacy list could not be loaded"
          />
        )}
        {status === "success" && visible.length > 0 && (
          <DataTable
            columns={columns}
            emptyMessage="No pharmacies matched the current filters."
            rows={visible}
          />
        )}
        {status === "success" && visible.length === 0 && (
          <EmptyState
            description="Try changing the search or status filter."
            icon={search || filterStatus !== "all" ? Search : ShieldCheck}
            title="No pharmacies found"
          />
        )}
      </div>

      <ConfirmActionModal
        actionLabel={isVerifying ? "Verify pharmacy" : "Reject pharmacy"}
        danger={!isVerifying}
        description={
          isVerifying
            ? pharmacyName + " will be approved and can access procurement features."
            : pharmacyName + " will be blocked from procurement features until re-verified."
        }
        isLoading={actionLoading}
        isOpen={Boolean(pendingAction)}
        onClose={() => { if (!actionLoading) setPendingAction(null); }}
        onConfirm={confirmAction}
        title={isVerifying ? "Verify " + pharmacyName + "?" : "Reject " + pharmacyName + "?"}
      />
    </>
  );
}