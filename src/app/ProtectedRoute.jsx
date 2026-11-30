import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import LoadingSpinner from "@/shared/components/ui/LoadingSpinner.jsx";

/**
 * Waits for authentication restoration, preserves the requested URL for
 * sign-in, and optionally enforces a Firestore profile role allowlist.
 */
export default function ProtectedRoute({ allowedRoles = [] }) {
  const { currentUser, loading, role, userProfile } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingSpinner label="Restoring session" />;
  }

  if (!currentUser) {
    return <Navigate replace state={{ from: location }} to="/login" />;
  }

  if (!currentUser.emailVerified) {
    return <Navigate replace to="/verify-email" />;
  }

  if (["removed", "suspended"].includes(userProfile?.status)) {
    return (
      <Navigate
        replace
        state={{ reason: userProfile.status }}
        to="/access-denied"
      />
    );
  }

  if (allowedRoles.length && !allowedRoles.includes(role)) {
    return <Navigate replace to="/access-denied" />;
  }

  return <Outlet />;
}
