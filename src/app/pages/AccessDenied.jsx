import { ShieldAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import { reviewerRoles } from "@/shared/constants/appConstants.js";

export default function AccessDenied() {
  const { logout, role, userProfile } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const suspended =
    location.state?.reason === "suspended" ||
    userProfile?.status === "suspended";
  const removed =
    location.state?.reason === "removed" || userProfile?.status === "removed";
  const restricted = suspended || removed;
  const returnPath =
    role === "admin"
      ? "/admin/dashboard"
      : reviewerRoles.includes(role)
        ? "/admin/exchanges"
        : "/dashboard";

  return (
    <main className="min-h-screen bg-brand-50 p-6">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-3xl items-center">
        <EmptyState
          description={
            removed
              ? "An administrator has removed this account's access to CureWise. Contact CureWise support if you believe this was a mistake."
              : suspended
                ? "An administrator has suspended this account. Contact CureWise support if you believe this was a mistake."
                : "Your account does not have permission to open this admin area."
          }
          icon={ShieldAlert}
          message={
            restricted
              ? "You cannot use protected CureWise services with this account."
              : "Ask an administrator if you need access."
          }
          title={
            removed
              ? "Access Removed"
              : suspended
                ? "Account Suspended"
                : "Access Denied"
          }
        >
          {restricted ? (
            <Button
              isLoading={loggingOut}
              onClick={async () => {
                setLoggingOut(true);
                try {
                  await logout();
                  navigate("/login", { replace: true });
                } finally {
                  setLoggingOut(false);
                }
              }}
            >
              Sign out
            </Button>
          ) : (
            <Button as={Link} to={returnPath}>
              Return to Dashboard
            </Button>
          )}
        </EmptyState>
      </div>
    </main>
  );
}
