import { Building2, FileCheck2, Lock, Mail, MapPin, Truck, User } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { getPublicAuthError } from "@/features/auth/services/authService.js";
import { validatePassword } from "@/shared/utils/validation.js";
import SandboxDemoBox from "../components/SandboxDemoBox.jsx";
import AuthShell from "./AuthShell.jsx";

export default function Signup() {
  const { signup, refreshUserProfile } = useAuth();
  const [form, setForm] = useState({
    fullName: "",
    email: "",
    city: "Islamabad",
    password: "",
    confirmPassword: "",
    role: "user",
    pharmacyName: "",
    licenseNumber: "",
    distributorName: "",
    dslLicenseNumber: "",
    termsAccepted: false,
  });
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const isPharmacy = form.role === "pharmacy";
  const isDistributor = form.role === "distributor";

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    if (isPharmacy && !form.pharmacyName.trim()) {
      setError("Please enter your pharmacy name.");
      return;
    }

    if (isPharmacy && !form.licenseNumber.trim()) {
      setError("Please enter your DRAP license number.");
      return;
    }

    if (isDistributor && !form.distributorName.trim()) {
      setError("Please enter your distributor or company name.");
      return;
    }

    if (isDistributor && !form.dslLicenseNumber.trim()) {
      setError("Please enter your DSL (Drug Sale License) number.");
      return;
    }

    const passwordError = validatePassword(form.password);
    if (passwordError) {
      setError(passwordError);
      return;
    }

    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setIsLoading(true);
    try {
      const createdUser = await signup(form);
      if (refreshUserProfile) {
        await refreshUserProfile(createdUser);
      }
      navigate("/verify-email", { replace: true });
    } catch (caughtError) {
      setError(
        getPublicAuthError(
          caughtError,
          "Your account could not be created. Please try again.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="text-3xl font-extrabold text-ink">Create your account</h1>
      <p className="mt-2 text-muted">
        Select your account type to get started.
      </p>
      <div className="mt-7 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
        <Link
          className="rounded-xl py-2 text-center font-bold text-muted"
          to="/login"
        >
          Login
        </Link>
        <Link
          className="rounded-xl bg-white py-2 text-center font-bold shadow-sm"
          to="/signup"
        >
          Create Account
        </Link>
      </div>

      {/* Account type selector */}
      <div className="mt-7 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => updateField("role", "user")}
          className={`rounded-2xl border-2 p-3.5 text-left transition ${
            form.role === "user"
              ? "border-brand-600 bg-brand-50"
              : "border-slate-200 bg-white"
          }`}
        >
          <User className="h-5 w-5 text-brand-700" />
          <p className="mt-2 text-sm font-extrabold text-ink">General User</p>
          <p className="mt-1 text-xs text-muted">
            Search medicines, get awareness
          </p>
        </button>

        <button
          type="button"
          onClick={() => updateField("role", "pharmacy")}
          className={`rounded-2xl border-2 p-3.5 text-left transition ${
            isPharmacy
              ? "border-brand-600 bg-brand-50"
              : "border-slate-200 bg-white"
          }`}
        >
          <Building2 className="h-5 w-5 text-brand-700" />
          <p className="mt-2 text-sm font-extrabold text-ink">Pharmacy</p>
          <p className="mt-1 text-xs text-muted">
            Branch stock & post requests
          </p>
        </button>

        <button
          type="button"
          onClick={() => updateField("role", "distributor")}
          className={`rounded-2xl border-2 p-3.5 text-left transition ${
            isDistributor
              ? "border-brand-600 bg-brand-50"
              : "border-slate-200 bg-white"
          }`}
        >
          <Truck className="h-5 w-5 text-brand-700" />
          <p className="mt-2 text-sm font-extrabold text-ink">Distributor</p>
          <p className="mt-1 text-xs text-muted">
            View requests & send offers
          </p>
        </button>
      </div>

      {error ? (
        <div className="mt-5">
          <ErrorMessage message={error} />
        </div>
      ) : null}

      <form className="mt-7 grid gap-5" onSubmit={handleSubmit}>
        <div className="flex items-end gap-3">
          <User className="mb-3 h-5 w-5 text-muted" />
          <FormInput
            className="flex-1"
            id="full-name"
            label="Full name"
            onChange={(event) => updateField("fullName", event.target.value)}
            placeholder="Enter your full name"
            required
            value={form.fullName}
          />
        </div>
        <div className="flex items-end gap-3">
          <Mail className="mb-3 h-5 w-5 text-muted" />
          <FormInput
            className="flex-1"
            id="signup-email"
            label="Email"
            onChange={(event) => updateField("email", event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={form.email}
          />
        </div>
        <div className="flex items-end gap-3">
          <MapPin className="mb-3 h-5 w-5 text-muted" />
          <FormInput
            className="flex-1"
            id="city"
            label="City"
            onChange={(event) => updateField("city", event.target.value)}
            placeholder="Lahore"
            required
            value={form.city}
          />
        </div>

        {/* Pharmacy-only fields */}
        {isPharmacy && (
          <>
            <div className="flex items-end gap-3">
              <Building2 className="mb-3 h-5 w-5 text-muted" />
              <FormInput
                className="flex-1"
                id="pharmacy-name"
                label="Pharmacy name"
                onChange={(event) =>
                  updateField("pharmacyName", event.target.value)
                }
                placeholder="e.g. Al-Shifa Pharmacy"
                required
                value={form.pharmacyName}
              />
            </div>
            <div className="flex items-end gap-3">
              <FileCheck2 className="mb-3 h-5 w-5 text-muted" />
              <FormInput
                className="flex-1"
                id="license-number"
                label="DRAP license number"
                onChange={(event) =>
                  updateField("licenseNumber", event.target.value)
                }
                placeholder="e.g. DRAP-2024-12345"
                required
                value={form.licenseNumber}
              />
            </div>
          </>
        )}

        {/* Distributor-only fields */}
        {isDistributor && (
          <>
            <div className="flex items-end gap-3">
              <Truck className="mb-3 h-5 w-5 text-muted" />
              <FormInput
                className="flex-1"
                id="distributor-name"
                label="Distributor / Company name"
                onChange={(event) =>
                  updateField("distributorName", event.target.value)
                }
                placeholder="e.g. Premier Pharma Distributors"
                required
                value={form.distributorName}
              />
            </div>
            <div className="flex items-end gap-3">
              <FileCheck2 className="mb-3 h-5 w-5 text-muted" />
              <FormInput
                className="flex-1"
                id="dsl-license-number"
                label="DSL license number (Drug Sale License)"
                onChange={(event) =>
                  updateField("dslLicenseNumber", event.target.value)
                }
                placeholder="e.g. DSL-LHR-07-48219"
                required
                value={form.dslLicenseNumber}
              />
            </div>
          </>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex items-end gap-3">
            <Lock className="mb-3 h-5 w-5 text-muted" />
            <FormInput
              className="flex-1"
              id="signup-password"
              label="Password"
              onChange={(event) => updateField("password", event.target.value)}
              placeholder="At least 8 characters"
              required
              type="password"
              value={form.password}
            />
          </div>
          <FormInput
            id="confirm-password"
            label="Confirm password"
            onChange={(event) =>
              updateField("confirmPassword", event.target.value)
            }
            placeholder="Repeat password"
            required
            type="password"
            value={form.confirmPassword}
          />
        </div>

        <label className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm text-muted">
          <input
            checked={form.termsAccepted}
            className="mt-1 h-5 w-5 rounded border-slate-300 text-brand-600"
            onChange={(event) =>
              updateField("termsAccepted", event.target.checked)
            }
            required
            type="checkbox"
          />
          <span>
            I agree that CureWise provides awareness only and that I will
            confirm medical decisions with a qualified healthcare professional.
          </span>
        </label>
        <Button isLoading={isLoading} type="submit">
          Create Account
        </Button>
      </form>
      <SandboxDemoBox />
    </AuthShell>
  );
}
