import {
  ArrowRight,
  PackageSearch,
  Pill,
  ShieldCheck,
  Store,
  Users,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { getAllPharmacies, getAdminUsers, getProcurementRequests } from "../services/adminService.js";

function StatCard({ icon: Icon, label, value, to, color }) {
  return (
    <Link
      className="app-card flex items-center gap-4 p-5 transition-shadow hover:shadow-md"
      to={to}
    >
      <div className={`rounded-xl p-3 ${color}`}>
        <Icon className="h-6 w-6 text-white" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p>
        <p className="mt-0.5 text-2xl font-extrabold text-ink">
          {value === null ? "—" : value}
        </p>
      </div>
      <ArrowRight className="h-4 w-4 text-muted" />
    </Link>
  );
}

function QuickLink({ icon: Icon, label, description, to }) {
  return (
    <div className="app-card flex flex-col gap-3 p-5">
      <div className="flex items-center gap-3">
        <Icon className="h-5 w-5 text-brand-600" />
        <p className="font-extrabold text-ink">{label}</p>
      </div>
      <p className="text-sm text-muted leading-5">{description}</p>
      <div className="mt-auto pt-2">
        <Button as={Link} to={to} variant="secondary">
          Open
        </Button>
      </div>
    </div>
  );
}

export default function AdminDashboard() {
  const [stats, setStats] = useState({
    totalUsers: null,
    pendingPharmacies: null,
    totalPharmacies: null,
    pendingProcurement: null,
  });

  useEffect(() => {
    let ignore = false;

    async function loadStats() {
      try {
        const [users, pharmacies, procurement] = await Promise.all([
          getAdminUsers(),
          getAllPharmacies(),
          getProcurementRequests(),
        ]);
        if (!ignore) {
          setStats({
            totalUsers: users.length,
            pendingPharmacies: pharmacies.filter(
              (p) => !p.verified && !p.verificationRejected,
            ).length,
            totalPharmacies: pharmacies.length,
            pendingProcurement: procurement.filter((r) => r.status === "pending").length,
          });
        }
      } catch (err) {
        if (import.meta.env.DEV) console.error("Dashboard stats failed", err);
      }
    }

    loadStats();
    return () => { ignore = true; };
  }, []);

  return (
    <>
      <PageHeader
        description="Overview of users, pharmacy verifications, and procurement activity."
        title="Admin Dashboard"
      />

      <div className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          color="bg-brand-600"
          icon={Users}
          label="Total Users"
          to="/admin/users"
          value={stats.totalUsers}
        />
        <StatCard
          color="bg-amber-500"
          icon={Store}
          label="Pending Verifications"
          to="/admin/pharmacies"
          value={stats.pendingPharmacies}
        />
        <StatCard
          color="bg-teal-600"
          icon={ShieldCheck}
          label="Verified Partners"
          to="/admin/pharmacies"
          value={
            stats.totalPharmacies !== null && stats.pendingPharmacies !== null
              ? stats.totalPharmacies - stats.pendingPharmacies
              : null
          }
        />
        <StatCard
          color="bg-violet-600"
          icon={PackageSearch}
          label="Pending Procurement"
          to="/admin/procurement"
          value={stats.pendingProcurement}
        />
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <QuickLink
          description="Add, edit, or remove medicines from the CureWise database."
          icon={Pill}
          label="Medicine Management"
          to="/admin/medicines"
        />
        <QuickLink
          description="Review pharmacy DRAP and distributor DSL license submissions and approve access."
          icon={Store}
          label="Partner Verification"
          to="/admin/pharmacies"
        />
        <QuickLink
          description="Action procurement requests submitted by verified pharmacies."
          icon={PackageSearch}
          label="Procurement Requests"
          to="/admin/procurement"
        />
        <QuickLink
          description="Manage registered user accounts, roles, and access status."
          icon={Users}
          label="User Management"
          to="/admin/users"
        />
      </div>
    </>
  );
}