import { Link } from "react-router-dom";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import Logo from "@/shared/components/layout/Logo.jsx";
import { safetyNotice } from "@/shared/constants/appConstants.js";

export default function AuthShell({ children }) {
  return (
    <main className="min-h-screen bg-gradient-to-br from-brand-100 via-white to-brand-50">
      <div className="mx-auto grid min-h-screen max-w-7xl items-center gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[0.95fr_1fr] lg:px-10">
        <section className="hidden lg:block">
          <Logo />
          <h1 className="mt-32 max-w-xl text-5xl font-extrabold leading-tight text-ink">
            Smart medicine awareness, made simple.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted">
            Join CureWise to search medicines, find composition-based
            alternatives, and use secure medication exchange tools.
          </p>
          <ul className="mt-8 grid gap-4 font-semibold text-ink">
            <li className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full bg-brand-600" />
              Composition-based alternatives
            </li>
            <li className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full bg-brand-600" />
              Prescription OCR and AI explanations
            </li>
            <li className="flex items-center gap-3">
              <span className="h-3 w-3 rounded-full bg-brand-600" />
              Safe medication request and offer matching
            </li>
          </ul>
          <div className="mt-28 max-w-2xl">
            <SafetyNotice>{safetyNotice}</SafetyNotice>
          </div>
        </section>
        <section>
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>
          <div className="app-card mx-auto max-w-xl p-7 sm:p-10">
            {children}
          </div>
          <p className="mt-6 text-center text-sm text-muted">
            Return to{" "}
            <Link className="font-bold text-brand-700" to="/">
              CureWise home
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
