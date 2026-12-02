import { CheckCircle, PackageSearch, Search, X } from "lucide-react";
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
import { getProcurementRequests, updateProcurementStatus } from "../services/adminService.js";

function formatDate(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(value);
  return date.toLocaleDateString("en-PK", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function ProcurementRequests() {
  const { showToast } = useToast();
  const [requests, setRequests] = useState([]);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [actionLoading, setActionLoading] = useState(null);

  useEffect(() => {
    let ignore = false;
    setStatus("loading");
    getProcurementRequests()
      .then((result) => {
        if (!ignore) {
          setRequests(result);
          setStatus("success");
        }
      })
      .catch((err) => {
        if (!ignore) {
          if (import.meta.env.DEV) console.error(err);
          setError("Could not load procurement requests. Please try again.");
          setStatus("error");
        }
      });
    return () => { ignore = true; };
  }, []);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((r) => {
      const matchSearch =
        !q ||
        [r.medicineName, r.pharmacyName, r.supplier, r.category, r.city]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q));
      const matchFilter = filterStatus === "all" || r.status === filterStatus;
      return matchSearch && matchFilter;
    });
  }, [requests, search, filterStatus]);

  const handleStatusUpdate = async (requestId, newStatus) => {
    if (actionLoading) return;
    setActionLoading(requestId);
    try {
      await updateProcurementStatus(requestId, newStatus);
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? { ...r, status: newStatus } : r)),
      );
      showToast(
        newStatus === "approved"
          ? "Request approved successfully."
          : "Request rejected.",
        newStatus === "approved" ? "success" : "error",
      );
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Could not update request status. Please try again.", "error");
    } finally {
      setActionLoading(null);
    }
  };

  const columns = [
    {
      key: "medicine",
      label: "Medicine",
      render: (r) => (
        <div>
          <p className="font-bold text-ink">{r.medicineName}</p>
          <p className="text-xs text-muted">{r.category}</p>
        </div>
      ),
    },
    {
      key: "pharmacy",
      label: "Requested By",
      render: (r) => (
        <div>
          <p className="font-bold text-ink">{r.pharmacyName || "—"}</p>
          <p className="text-xs text-muted">{r.city || "—"}</p>
        </div>
      ),
    },
    {
      key: "supplier",
      label: "Supplier",
      render: (r) => r.supplier || "—",
    },
    {
      key: "price",
      label: "Price / Unit",
      render: (r) => (
        <span className="font-bold text-ink">
          {r.pricePerUnit != null ? `Rs. ${r.pricePerUnit}` : "—"}
          {r.unit ? ` / ${r.unit}` : ""}
        </span>
      ),
    },
    {
      key: "date",
      label: "Requested",
      render: (r) => formatDate(r.createdAt),
    },
    {
      key: "status",
      label: "Status",
      render: (r) => <StatusBadge status={r.status} />,
    },
    {
      key: "actions",
      label: "Actions",
      render: (r) => {
        if (r.status !== "pending") {
          return <span className="text-sm text-muted">Reviewed</span>;
        }
        return (
          <div className="flex flex-wrap gap-2">
            <Button
              icon={CheckCircle}
              isLoading={actionLoading === r.id}
              onClick={() => handleStatusUpdate(r.id, "approved")}
            >
              Approve
            </Button>
            <Button
              icon={X}
              isLoading={actionLoading === r.id}
              onClick={() => handleStatusUpdate(r.id, "rejected")}
              variant="danger"
            >
              Reject
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        description="Review and action procurement requests submitted by verified pharmacies."
        icon={PackageSearch}
        title="Procurement Requests"
      />

      <div className="mt-6 app-card p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
          <SearchInput
            label="Search requests"
            onChange={setSearch}
            onClear={() => setSearch("")}
            placeholder="Search by medicine, pharmacy, or supplier"
            value={search}
          />
          <label className="grid gap-2 text-sm font-bold text-muted">
            Status
            <select
              className="app-input"
              onChange={(e) => setFilterStatus(e.target.value)}
              value={filterStatus}
            >
              <option value="all">All requests</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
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
            title="Procurement requests could not be loaded"
          />
        )}
        {status === "success" && visible.length > 0 && (
          <DataTable
            columns={columns}
            emptyMessage="No requests matched the current filters."
            rows={visible}
          />
        )}
        {status === "success" && visible.length === 0 && (
          <EmptyState
            description="Try changing the search or status filter."
            icon={search || filterStatus !== "all" ? Search : PackageSearch}
            title="No procurement requests found"
          />
        )}
      </div>
    </>
  );
}