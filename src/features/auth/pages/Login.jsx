import { Mail, Lock } from "lucide-react";
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { getPublicAuthError } from "@/features/auth/services/authService.js";
import { reviewerRoles } from "@/shared/constants/appConstants.js";
import SandboxDemoBox from "../components/SandboxDemoBox.jsx";
import AuthShell from "./AuthShell.jsx";

function getRequestedDestination(from) {
  if (!from?.pathname) {
    return "";
  }

  if (["/login", "/signup", "/forgot-password"].includes(from.pathname)) {
    return "";
  }

  return `${from.pathname}${from.search || ""}${from.hash || ""}`;
}

function canOpenDestination(pathname, role) {
  if (!pathname) {
    return false;
  }

  if (role === "admin") {
    return pathname.startsWith("/admin/");
  }

  if (reviewerRoles.includes(role)) {
    return (
      pathname === "/admin/exchanges" ||
      pathname.startsWith("/admin/exchanges/") ||
      pathname === "/admin/reports"
    );
  }

  return !pathname.startsWith("/admin/");
}

export default function Login() {
  const { login, refreshUserProfile } = useAuth();
  const [form, setForm] = useState({
    email: "",
    password: "",
    remember: false,
  });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const user = await login(form.email, form.password);

      // If email not verified, send them to verification page
      if (!user.emailVerified) {
        navigate("/verify-email", { replace: true });
        return;
      }

      const profile = await refreshUserProfile(user);
      const defaultDestination =
        profile?.role === "admin"
          ? "/admin/dashboard"
          : reviewerRoles.includes(profile?.role)
            ? "/admin/exchanges"
            : profile?.role === "distributor"
              ? "/distributor-requests"
              : "/dashboard";
      const requestedDestination = getRequestedDestination(
        location.state?.from,
      );
      const destination = canOpenDestination(
        requestedDestination,
        profile?.role,
      )
        ? requestedDestination
        : defaultDestination;

      navigate(destination, {
        replace: true,
      });
    } catch (caughtError) {
      setError(
        getPublicAuthError(
          caughtError,
          "Login could not be completed. Please try again.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="text-3xl font-extrabold text-ink">Welcome back</h1>
      <p className="mt-2 text-muted">Login to your CureWise account.</p>
      <div className="mt-7 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
        <Link
          className="rounded-xl bg-white py-2 text-center font-bold shadow-sm"
          to="/login"
        >
          Login
        </Link>
        <Link
          className="rounded-xl py-2 text-center font-bold text-muted"
          to="/signup"
        >
          Create Account
        </Link>
      </div>
      {error ? (
        <div className="mt-5">
          <ErrorMessage message={error} />
        </div>
      ) : null}
      <form className="mt-7 grid gap-5" onSubmit={handleSubmit}>
        <div className="flex items-end gap-3">
          <Mail className="mb-3 h-5 w-5 text-muted" />
          <FormInput
            className="flex-1"
            id="email"
            label="Email"
            onChange={(event) => updateField("email", event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={form.email}
          />
        </div>
        <div className="flex items-end gap-3">
          <Lock className="mb-3 h-5 w-5 text-muted" />
          <FormInput
            className="flex-1"
            id="password"
            label="Password"
            onChange={(event) => updateField("password", event.target.value)}
            placeholder="At least 8 characters"
            required
            type="password"
            value={form.password}
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <label className="flex items-center gap-2 text-muted">
            <input
              checked={form.remember}
              className="h-5 w-5 rounded border-slate-300 text-brand-600"
              onChange={(event) =>
                updateField("remember", event.target.checked)
              }
              type="checkbox"
            />
            Remember me
          </label>
          <Link className="font-bold text-brand-700" to="/forgot-password">
            Forgot password?
          </Link>
        </div>
        <Button isLoading={isLoading} type="submit">
          Login
        </Button>
      </form>
      <SandboxDemoBox />
    </AuthShell>
  );
}
