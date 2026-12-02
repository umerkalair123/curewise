import { CheckCircle, Search, ShieldCheck, Store, Truck, X } from "lucide-react";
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

function getPartnerDisplayName(p) {
  return p.distributorName || p.pharmacyName || p.fullName || "—";
}

function getPartnerLicense(p) {
  if (p.role === "distributor") {
    return p.dslLicenseNumber ? `DSL: ${p.dslLicenseNumber}` : "—";
  }
  return p.drapLicenseNumber ? `DRAP: ${p.drapLicenseNumber}` : "—";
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
  note,
  onNoteChange,
}) {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        className="app-card w-full max-w-md p-6"
        role="dialog"
        aria-modal="true"
        aria-labelledby="partner-verify-dialog-title"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !isLoading) onClose();
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="partner-verify-dialog-title" className="text-lg font-extrabold text-ink">
            {title}
          </h2>
          <button
            className="rounded-full p-1 text-muted hover:text-ink"
            aria-label="Close confirmation dialog"
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-700">{description}</p>
        <label className="mt-4 grid gap-1.5 text-xs font-bold text-slate-700">
          Manual review note (optional)
          <input
            className="app-input py-2 text-xs"
            placeholder={
              danger
                ? "Reason for rejection / revocation..."
                : "e.g. DRAP / DSL license verified manually"
            }
            value={note}
            onChange={(e) => onNoteChange(e.target.value)}
          />
        </label>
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
  const [partners, setPartners] = useState([]);
  const [search, setSearch] = useState("");
  const [filterRole, setFilterRole] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [reviewNote, setReviewNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    let ignore = false;
    setStatus("loading");
    getAllPharmacies()
      .then((result) => {
        if (!ignore) {
          setPartners(result);
          setStatus("success");
        }
      })
      .catch((err) => {
        if (!ignore) {
          if (import.meta.env.DEV) console.error(err);
          setError("Could not load pharmacy & distributor accounts. Please try again.");
          setStatus("error");
        }
      });
    return () => {
      ignore = true;
    };
  }, []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return partners.filter((p) => {
      const matchSearch =
        !q ||
        [
          p.fullName,
          p.email,
          p.pharmacyName,
          p.distributorName,
          p.drapLicenseNumber,
          p.dslLicenseNumber,
          p.city,
        ]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q));
      const matchRole = filterRole === "all" || p.role === filterRole;
      const matchFilter =
        filterStatus === "all" ||
        (filterStatus === "pending" && !p.verified && !p.verificationRejected) ||
        (filterStatus === "verified" && p.verified) ||
        (filterStatus === "rejected" && p.verificationRejected);
      return matchSearch && matchRole && matchFilter;
    });
  }, [partners, search, filterRole, filterStatus]);

  function getVerificationStatus(p) {
    if (p.verified) return "verified";
    if (p.verificationRejected) return "rejected";
    return "pending";
  }

  const confirmAction = async () => {
    if (!pendingAction || actionLoading) return;
    setActionLoading(true);
    const { type, pharmacy } = pendingAction;
    const displayName = getPartnerDisplayName(pharmacy);
    try {
      if (type === "verify") {
        await verifyPharmacy(pharmacy.id, reviewNote);
        setPartners((prev) =>
          prev.map((p) =>
            p.id === pharmacy.id
              ? {
                  ...p,
                  verified: true,
                  verificationRejected: false,
                  status: "active",
                  verificationNote: reviewNote.trim(),
                }
              : p,
          ),
        );
        showToast(displayName + " has been verified.", "success");
      } else {
        await rejectPharmacy(pharmacy.id, reviewNote);
        setPartners((prev) =>
          prev.map((p) =>
            p.id === pharmacy.id
              ? {
                  ...p,
                  verified: false,
                  verificationRejected: true,
                  status: "suspended",
                  verificationNote: reviewNote.trim(),
                }
              : p,
          ),
        );
        showToast(displayName + " has been rejected.", "success");
      }
      setPendingAction(null);
      setReviewNote("");
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Action could not be completed. Please try again.", "error");
    } finally {
      setActionLoading(false);
    }
  };

  const columns = [
    {
      key: "partner",
      label: "Business / Contact",
      render: (p) => (
        <div>
          <p className="font-bold text-ink">{getPartnerDisplayName(p)}</p>
          <p className="text-xs text-muted">{p.email}</p>
        </div>
      ),
    },
    {
      key: "role",
      label: "Account Type",
      render: (p) =>
        p.role === "distributor" ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-1 text-xs font-bold text-sky-800">
            <Truck className="h-3.5 w-3.5" />
            Distributor
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-100 px-2.5 py-1 text-xs font-bold text-brand-800">
            <Store className="h-3.5 w-3.5" />
            Pharmacy
          </span>
        ),
    },
    {
      key: "license",
      label: "License Number",
      render: (p) => (
        <span className="font-mono text-sm text-ink">{getPartnerLicense(p)}</span>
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
      render: (p) => (
        <div className="space-y-1">
          <StatusBadge status={getVerificationStatus(p)} />
          {p.verificationNote && (
            <p className="max-w-[220px] text-xs text-muted">{p.verificationNote}</p>
          )}
        </div>
      ),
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

  const partnerName =
    (pendingAction &&
      pendingAction.pharmacy &&
      getPartnerDisplayName(pendingAction.pharmacy)) ||
    "this account";
  const isVerifying = pendingAction && pendingAction.type === "verify";

  return (
    <>
      <PageHeader
        description="Review and verify Pharmacy (DRAP) and Distributor (DSL — Drug Sale License) accounts."
        icon={Store}
        title="Pharmacy & Distributor Verification"
      />

      <div className="mt-6 app-card p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_200px_200px]">
          <SearchInput
            label="Search partners"
            onChange={setSearch}
            onClear={() => setSearch("")}
            placeholder="Search by business name, email, DSL/DRAP license, or city"
            value={search}
          />
          <label className="grid gap-2 text-sm font-bold text-muted">
            Account type
            <select
              className="app-input"
              onChange={(e) => setFilterRole(e.target.value)}
              value={filterRole}
            >
              <option value="all">All types</option>
              <option value="pharmacy">Pharmacies</option>
              <option value="distributor">Distributors (DSL)</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm font-bold text-muted">
            Verification status
            <select
              className="app-input"
              onChange={(e) => setFilterStatus(e.target.value)}
              value={filterStatus}
            >
              <option value="all">All statuses</option>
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
            title="Verification list could not be loaded"
          />
        )}
        {status === "success" && visible.length > 0 && (
          <DataTable
            columns={columns}
            emptyMessage="No accounts matched the current filters."
            rows={visible}
          />
        )}
        {status === "success" && visible.length === 0 && (
          <EmptyState
            description="Try changing the search, role, or status filter."
            icon={
              search || filterStatus !== "all" || filterRole !== "all"
                ? Search
                : ShieldCheck
            }
            title="No partner accounts found"
          />
        )}
      </div>

      <ConfirmActionModal
        actionLabel={isVerifying ? "Verify account" : "Reject account"}
        danger={!isVerifying}
        description={
          isVerifying
            ? partnerName +
              " will be approved and can access verified exchange & offer features."
            : partnerName +
              " will be blocked from verified exchange & offer features until re-verified."
        }
        isLoading={actionLoading}
        isOpen={Boolean(pendingAction)}
        note={reviewNote}
        onClose={() => {
          if (!actionLoading) {
            setPendingAction(null);
            setReviewNote("");
          }
        }}
        onConfirm={confirmAction}
        onNoteChange={setReviewNote}
        title={
          isVerifying
            ? "Verify " + partnerName + "?"
            : "Reject " + partnerName + "?"
        }
      />
    </>
  );
}
