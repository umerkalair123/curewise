import { FlaskConical, ShieldCheck, Store, Truck, User } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import {
  SANDBOX_ACCOUNTS,
  SANDBOX_PASSWORD,
} from "@/features/auth/services/sandboxDemoService.js";
import { useToast } from "@/shared/context/ToastContext.jsx";

const ROLE_ICONS = {
  user: User,
  pharmacy: Store,
  distributor: Truck,
  admin: ShieldCheck,
};

export default function SandboxDemoBox() {
  const auth = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [busyRole, setBusyRole] = useState("");

  if (typeof auth?.loginSandbox !== "function") {
    return null;
  }

  const handleSandboxEnter = async (roleKey) => {
    if (busyRole) return;
    setBusyRole(roleKey);
    try {
      const session = await auth.loginSandbox(roleKey);
      showToast(
        `Entered Sandbox Testing Mode as ${session.profile.fullName} (${SANDBOX_ACCOUNTS[roleKey]?.label}).`,
        "success",
      );
      navigate(session.homePath || "/dashboard", { replace: true });
    } finally {
      setBusyRole("");
    }
  };

  return (
    <div className="mt-7 rounded-2xl border border-brand-200 bg-brand-50/70 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-brand-800">
          <FlaskConical className="h-4 w-4" />
          Sandbox Demo Mode (1-Click Testing)
        </div>
        <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] text-muted">
          pwd: {SANDBOX_PASSWORD}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-muted">
        Launch pre-verified testing accounts instantly (no email verification
        wait) to test User Encryption, OCR+Gemini, Pharmacy Consultation, or
        Distributor flows:
      </p>

      <div className="mt-3.5 grid gap-2 sm:grid-cols-2">
        {Object.values(SANDBOX_ACCOUNTS).map((item) => {
          const Icon = ROLE_ICONS[item.key] || User;
          const isBusy = busyRole === item.key;
          return (
            <button
              key={item.key}
              type="button"
              disabled={Boolean(busyRole)}
              onClick={() => handleSandboxEnter(item.key)}
              className="flex flex-col items-start rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition hover:border-brand-500 hover:bg-brand-50 disabled:opacity-60"
            >
              <span className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
                <Icon className="h-3.5 w-3.5 text-brand-700" />
                {isBusy ? "Launching..." : `Demo: ${item.label}`}
              </span>
              <span className="mt-0.5 text-[11px] text-muted">
                {item.user.email}
              </span>
              <span className="mt-1 text-[10px] font-semibold text-brand-700">
                {item.badge}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
