import { Ban, Search, Trash2, UserCheck, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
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
  getAdminUsers,
  removeAdminUser,
  setAdminUserRole,
  setAdminUserStatus,
} from "../services/adminService.js";

const publicErrorMessage =
  "We could not load the user directory. Please try again.";

function formatLabel(value) {
  if (!value) return "";
  return value.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(value) {
  if (!value) return "—";
  const date = value?.toDate ? value.toDate() : new Date(value);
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
          <Button onClick={onClose} variant="secondary" disabled={isLoading}>
            Cancel
          </Button>
          <Button
            onClick={onConfirm}
            variant={danger ? "danger" : "primary"}
            disabled={isLoading}
          >
            {isLoading ? "Processing…" : actionLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function UserManagement() {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    let ignore = false;
    setStatus("loading");
    setError("");
    getAdminUsers()
      .then((result) => {
        if (!ignore) {
          setUsers(result);
          setStatus("success");
        }
      })
      .catch((caughtError) => {
        if (!ignore) {
          if (import.meta.env.DEV) console.error("User management failed", caughtError);
          setUsers([]);
          setError(publicErrorMessage);
          setStatus("error");
        }
      });
    return () => { ignore = true; };
  }, []);

  const visibleUsers = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return users.filter((user) => {
      const matchesSearch =
        !normalizedSearch ||
        [user.fullName, user.email, user.role]
          .filter(Boolean)
          .some((value) => value.toLowerCase().includes(normalizedSearch));
      const matchesStatus = !statusFilter || user.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [search, statusFilter, users]);

  const columns = [
    { key: "name", label: "Name", render: (user) => user.fullName || "Not available" },
    { key: "email", label: "Email", render: (user) => user.email || "Not available" },
    { key: "role", label: "Role", render: (user) => formatLabel(user.role) || "Not available" },
    {
      key: "status",
      label: "Status",
      render: (user) => user.status ? <StatusBadge status={user.status} /> : "Not available",
    },
    { key: "createdAt", label: "Created", render: (user) => formatDate(user.createdAt) },
    {
  key: "actions",
  label: "Actions",
  render: (user) => {
    if (user.id === currentUser?.uid || user.role === "admin") {
      return <span className="text-sm text-muted">Protected account</span>;
    }
    const suspended = user.status === "suspended";
    const isPharmacy = user.role === "pharmacy";
    const isDistributor = user.role === "distributor";
    return (
      <div className="flex flex-wrap gap-2">
        <Button
          icon={suspended ? UserCheck : Ban}
          onClick={() => setPendingAction({ type: suspended ? "reactivate" : "suspend", user })}
          variant="secondary"
        >
          {suspended ? "Reactivate" : "Suspend"}
        </Button>
        <Button
          onClick={() => setPendingAction({ type: isPharmacy ? "demote" : "promote", user })}
          variant="secondary"
        >
          {isPharmacy ? "Remove Pharmacy" : "Make Pharmacy"}
        </Button>
        <Button
          onClick={() =>
            setPendingAction({
              type: isDistributor ? "demote_distributor" : "promote_distributor",
              user,
            })
          }
          variant="secondary"
        >
          {isDistributor ? "Remove Distributor" : "Make Distributor"}
        </Button>
        <Button
          icon={Trash2}
          onClick={() => setPendingAction({ type: "remove", user })}
          variant="danger"
        >
          Remove access
        </Button>
      </div>
    );
  },
},
  ];

    const actionUserName = pendingAction ? (pendingAction.user.fullName || pendingAction.user.email || "this user") : "";
  const removing = pendingAction ? pendingAction.type === "remove" : false;
  const suspending = pendingAction ? pendingAction.type === "suspend" : false;

  const confirmAction = async () => {
    if (!pendingAction || actionLoading) return;
    setActionLoading(true);
    try {
      const promoting = pendingAction.type === "promote";
      const demoting = pendingAction.type === "demote";
      const promotingDist = pendingAction.type === "promote_distributor";
      const demotingDist = pendingAction.type === "demote_distributor";
      if (removing) {
        await removeAdminUser(pendingAction.user.id);
        setUsers((current) => current.filter((user) => user.id !== pendingAction.user.id));
        showToast("User access removed from CureWise.", "success");
      } else if (promoting || demoting || promotingDist || demotingDist) {
        const nextRole = promoting
          ? "pharmacy"
          : promotingDist
            ? "distributor"
            : "user";
        await setAdminUserRole(pendingAction.user.id, nextRole);
        setUsers((current) =>
          current.map((user) =>
            user.id === pendingAction.user.id ? { ...user, role: nextRole } : user,
          ),
        );
        showToast(
          promoting
            ? "User promoted to pharmacy account."
            : promotingDist
              ? "User promoted to distributor account."
              : "Partner role removed.",
          "success",
        );
      } else {
        const nextStatus = suspending ? "suspended" : "active";
        await setAdminUserStatus(pendingAction.user.id, nextStatus);
        setUsers((current) =>
          current.map((user) =>
            user.id === pendingAction.user.id ? { ...user, status: nextStatus } : user,
          ),
        );
        showToast(suspending ? "User account suspended." : "User account reactivated.", "success");
      }
      setPendingAction(null);
    } catch (caughtError) {
      if (import.meta.env.DEV) console.error("User account action failed", caughtError);
      showToast(
        removing ? "The user account could not be removed." : "The user status could not be updated.",
        "error",
      );
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <>
      <PageHeader
        description="Review registered user profiles, roles, and account status."
        title="User Management"
      />
      <div className="mt-6 app-card p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
          <SearchInput
            label="Search users"
            onChange={setSearch}
            onClear={() => setSearch("")}
            placeholder="Search by name, email, or role"
            value={search}
          />
          <label className="grid gap-2 text-sm font-bold text-muted">
            Status
            <select
              className="app-input"
              onChange={(event) => setStatusFilter(event.target.value)}
              value={statusFilter}
            >
              <option value="">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
          </label>
        </div>
      </div>

      <div className="mt-6">
        {status === "loading" ? <LoadingSkeleton count={4} /> : null}
        {status === "error" ? (
          <ErrorMessage message={error} title="User management could not be loaded" />
        ) : null}
        {status === "success" && visibleUsers.length ? (
          <DataTable columns={columns} emptyMessage="No users matched the current filters." rows={visibleUsers} />
        ) : null}
        {status === "success" && !visibleUsers.length ? (
          <EmptyState
            description="Try changing the search or status filter."
            icon={search || statusFilter ? Search : Users}
            message="No matching user profiles were found."
            title="No users found"
          />
        ) : null}
      </div>

      <ConfirmActionModal
        actionLabel={
          removing
            ? "Remove access"
            : suspending
              ? "Suspend user"
              : pendingAction?.type === "promote"
                ? "Make Pharmacy"
                : pendingAction?.type === "promote_distributor"
                  ? "Make Distributor"
                  : pendingAction?.type === "demote" ||
                      pendingAction?.type === "demote_distributor"
                    ? "Remove role"
                    : "Reactivate user"
        }
        danger={removing || suspending}
        description={
          removing
            ? `${actionUserName} will be blocked from protected CureWise services.`
            : suspending
              ? `${actionUserName} will be signed out and blocked from signing in until reactivated.`
              : pendingAction?.type === "promote_distributor"
                ? `${actionUserName} will be given the Distributor role.`
                : pendingAction?.type === "promote"
                  ? `${actionUserName} will be given the Pharmacy role.`
                  : `${actionUserName} will be updated.`
        }
        isLoading={actionLoading}
        isOpen={Boolean(pendingAction)}
        onClose={() => { if (!actionLoading) setPendingAction(null); }}
        onConfirm={confirmAction}
        title={
          removing
            ? `Remove ${actionUserName}'s access?`
            : suspending
              ? `Suspend ${actionUserName}?`
              : `Update ${actionUserName}?`
        }
      />
    </>
  );
}