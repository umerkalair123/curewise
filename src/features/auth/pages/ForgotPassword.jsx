import { Mail } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { getPublicAuthError } from "@/features/auth/services/authService.js";
import AuthShell from "./AuthShell.jsx";

export default function ForgotPassword() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage("");
    setError("");
    setIsLoading(true);

    try {
      await resetPassword(email);
      setMessage("Password reset email sent. Please check your inbox.");
    } catch (caughtError) {
      setError(
        getPublicAuthError(
          caughtError,
          "The reset email could not be sent. Please try again.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="text-3xl font-extrabold text-ink">Reset password</h1>
      <p className="mt-2 text-muted">
        Enter your email address and CureWise will send a reset link.
      </p>
      {message ? (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 font-semibold text-emerald-800">
          {message}
        </div>
      ) : null}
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
            id="reset-email"
            label="Email"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            required
            type="email"
            value={email}
          />
        </div>
        <Button disabled={!email.trim()} isLoading={isLoading} type="submit">
          Send reset email
        </Button>
      </form>
      <Link className="mt-6 inline-block font-bold text-brand-700" to="/login">
        Back to login
      </Link>
    </AuthShell>
  );
}
