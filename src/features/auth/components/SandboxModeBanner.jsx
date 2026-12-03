import { FlaskConical, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { SANDBOX_ACCOUNTS } from "@/features/auth/services/sandboxDemoService.js";
import { useToast } from "@/shared/context/ToastContext.jsx";

export default function SandboxModeBanner() {
  const auth = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  if (!auth?.isSandbox || typeof auth.loginSandbox !== "function") {
    return null;
  }

  const currentRole = auth.role || auth.userProfile?.role || "user";
  const displayName =
    auth.userProfile?.pharmacyName ||
    auth.userProfile?.distributorName ||
    auth.userProfile?.fullName ||
    "Sandbox User";

  const handleSwitchRole = async (roleKey) => {
    const session = await auth.loginSandbox(roleKey);
    showToast(
      `Switched Sandbox role to ${SANDBOX_ACCOUNTS[roleKey]?.label}.`,
      "success",
    );
    navigate(session.homePath || "/dashboard");
  };

  const handleExitSandbox = async () => {
    await auth.logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-bold">
          <FlaskConical className="h-4 w-4 text-amber-700" />
          <span>
            Sandbox Testing Mode: <strong>{displayName}</strong> (
            <span className="uppercase">{currentRole}</span>)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-semibold text-amber-800">
            Instant Switch:
          </span>
          {Object.values(SANDBOX_ACCOUNTS).map((acc) => {
            const active = currentRole === acc.key;
            return (
              <button
                key={acc.key}
                type="button"
                onClick={() => handleSwitchRole(acc.key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold transition ${
                  active
                    ? "bg-brand-600 text-white shadow-sm"
                    : "border border-amber-300 bg-white text-amber-950 hover:bg-amber-100"
                }`}
              >
                {acc.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleExitSandbox}
            className="ml-1 inline-flex items-center gap-1 rounded-full border border-rose-200 bg-white px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-50"
          >
            <LogOut className="h-3 w-3" />
            Exit Sandbox
          </button>
        </div>
      </div>
    </div>
  );
}
