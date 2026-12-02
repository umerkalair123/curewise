import { CheckCircle, Mail, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { resendVerificationEmail } from "@/features/auth/services/authService.js";
import { getPublicAuthError } from "@/features/auth/services/authService.js";
import AuthShell from "./AuthShell.jsx";

function getDestinationForRole(role) {
  if (role === "admin") return "/admin/dashboard";
  if (role === "distributor") return "/distributor-requests";
  return "/dashboard";
}

export default function VerifyEmail() {
  const { currentUser, role, refreshUserProfile, logout, loading } = useAuth();
  const navigate = useNavigate();
  const [resendMessage, setResendMessage] = useState("");
  const [error, setError] = useState("");
  const [isResending, setIsResending] = useState(false);
  const [isChecking, setIsChecking] = useState(false);

  // If not logged in, go to login
  if (!loading && !currentUser) {
    return <Navigate replace to="/login" />;
  }

  // If already verified, go to role workspace
  if (!loading && currentUser?.emailVerified) {
    return <Navigate replace to={getDestinationForRole(role)} />;
  }

  const handleResend = async () => {
    setError("");
    setResendMessage("");
    setIsResending(true);
    try {
      await resendVerificationEmail();
      setResendMessage("Verification email sent! Check your inbox.");
    } catch (caughtError) {
      setError(
        getPublicAuthError(
          caughtError,
          "Could not send verification email. Please try again.",
        ),
      );
    } finally {
      setIsResending(false);
    }
  };

  const handleCheckVerification = async () => {
    setError("");
    setIsChecking(true);
    try {
      await currentUser.reload();
      if (currentUser.emailVerified) {
        const refreshed = refreshUserProfile
          ? await refreshUserProfile(currentUser)
          : null;
        const nextRole = refreshed?.role || role;
        navigate(getDestinationForRole(nextRole), { replace: true });
      } else {
        setError(
          "Email not verified yet. Please click the link in your inbox first.",
        );
      }
    } catch (caughtError) {
      setError(
        getPublicAuthError(
          caughtError,
          "Could not check verification status. Please try again.",
        ),
      );
    } finally {
      setIsChecking(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    navigate("/signup", { replace: true });
  };

  return (
    <AuthShell>
      <div className="text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-100">
          <Mail className="h-8 w-8 text-brand-700" />
        </div>
        <h1 className="mt-5 text-3xl font-extrabold text-ink">
          Verify your email
        </h1>
        <p className="mt-3 text-muted">
          We sent a verification link to{" "}
          <span className="font-semibold text-ink">
            {currentUser?.email}
          </span>
          . Please open the link in your inbox to activate your account.
        </p>
      </div>

      {resendMessage ? (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center font-semibold text-emerald-800">
          <CheckCircle className="mb-1 mr-2 inline h-4 w-4" />
          {resendMessage}
        </div>
      ) : null}

      {error ? (
        <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center font-semibold text-red-800">
          {error}
        </div>
      ) : null}

      <div className="mt-7 grid gap-3">
        <Button isLoading={isChecking} onClick={handleCheckVerification}>
          <RefreshCw className="mr-2 h-4 w-4" />
          I&apos;ve verified — let me in
        </Button>

        <button
          className="rounded-2xl border-2 border-slate-200 bg-white px-4 py-3 font-bold text-ink transition hover:border-brand-300 hover:bg-brand-50 disabled:opacity-50"
          disabled={isResending}
          onClick={handleResend}
          type="button"
        >
          {isResending ? "Sending…" : "Resend verification email"}
        </button>
      </div>

      <div className="mt-6 text-center">
        <button
          className="text-sm font-bold text-brand-700 hover:underline"
          onClick={handleSignOut}
          type="button"
        >
          Sign out and try a different email
        </button>
      </div>
    </AuthShell>
  );
}
