import { BookOpenCheck, Database, Search, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import LandingMedicineSearch from "@/features/home/components/LandingMedicineSearch.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import Logo from "@/shared/components/layout/Logo.jsx";
import { safetyNotice } from "@/shared/constants/appConstants.js";

const features = [
  {
    title: "Medicine Search",
    description:
      "Search imported medicine records by brand, generic name, or active ingredient.",
    icon: Search,
  },
  {
    title: "Imported Medicine Details",
    description:
      "Review available source fields, uses, side effects, warnings, and classifications.",
    icon: Database,
  },
  {
    title: "Informational Alternatives",
    description:
      "Review dataset-provided matches with a clear reminder to consult a qualified professional.",
    icon: BookOpenCheck,
  },
  {
    title: "Awareness-Only Guidance",
    description:
      "Use imported information for awareness, never as diagnosis, prescription, or personalized safety advice.",
    icon: ShieldCheck,
  },
];

const steps = [
  {
    number: "01",
    title: "Search",
    text: "Find an imported medicine by brand, generic name, or ingredient.",
  },
  {
    number: "02",
    title: "Understand",
    text: "Review the fields supplied by the source dataset, including warnings and side effects.",
  },
  {
    number: "03",
    title: "Consult",
    text: "Confirm medicine decisions with a qualified doctor or pharmacist.",
  },
];

export default function Home() {
  return (
    <>
      <section className="bg-gradient-to-br from-brand-100 via-white to-brand-50">
        <div className="mx-auto grid min-h-[680px] max-w-7xl items-center gap-12 px-5 py-16 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:px-10">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-100 px-4 py-2 text-sm font-bold text-brand-700">
              <ShieldCheck className="h-4 w-4" />
              Smart medicine awareness platform
            </span>
            <h1 className="mt-8 max-w-2xl text-5xl font-extrabold leading-tight text-ink md:text-6xl">
              Smart medicine awareness made simple
            </h1>
            <p className="mt-6 max-w-2xl text-lg leading-8 text-muted">
              Search medicines, compare composition-based alternatives, and
              understand source-provided precautions in one awareness-only
              interface.
            </p>
            <LandingMedicineSearch />
            <div className="mt-7 flex flex-wrap gap-3">
              <Button as={Link} icon={Search} to="/search-medicine">
                Search Medicine
              </Button>
            </div>
          </div>
          <div className="app-card p-6">
            <h2 className="text-xl font-extrabold text-ink">
              Quick Medicine Lookup
            </h2>
            <div className="mt-6 rounded-3xl border border-brand-100 bg-brand-50 p-6">
              <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-white text-brand-700 shadow-sm">
                <Search className="h-9 w-9" />
              </div>
              <h3 className="mt-6 text-2xl font-extrabold text-ink">
                Start with a medicine name
              </h3>
              <p className="mt-3 leading-7 text-muted">
                CureWise will keep this area empty until you search. Matching
                medicines will appear as you type.
              </p>
            </div>
            <div className="mt-5 rounded-3xl bg-brand-600 p-5 text-white">
              <p className="text-sm">Awareness, not prescription</p>
              <p className="mt-1 text-2xl font-extrabold">
                Safety-first design
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="text-4xl font-extrabold text-ink">
              Everything you need to stay informed
            </h2>
            <p className="mt-4 text-lg leading-8 text-muted">
              CureWise brings medicine awareness, alternatives, prescription
              details, and source-provided warnings into one focused platform.
            </p>
          </div>
          <div className="mt-12 grid gap-6 md:grid-cols-2">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <article className="app-card p-8" key={feature.title}>
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
                    <Icon className="h-7 w-7" />
                  </div>
                  <h3 className="mt-7 text-2xl font-extrabold text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-4 leading-7 text-muted">
                    {feature.description}
                  </p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="bg-brand-50 py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <h2 className="text-center text-4xl font-extrabold text-ink">
            How CureWise Works
          </h2>
          <div className="mt-12 grid gap-6 lg:grid-cols-3">
            {steps.map((step) => (
              <article className="app-card p-8" key={step.number}>
                <p className="text-4xl font-extrabold text-brand-600">
                  {step.number}
                </p>
                <h3 className="mt-6 text-2xl font-extrabold text-ink">
                  {step.title}
                </h3>
                <p className="mt-4 leading-7 text-muted">{step.text}</p>
              </article>
            ))}
          </div>
          <div className="mx-auto mt-14 max-w-5xl">
            <SafetyNotice>{safetyNotice}</SafetyNotice>
          </div>
          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <Link
              className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-brand-600 px-8 py-3 font-bold text-white shadow-button hover:bg-brand-700"
              to="/dashboard"
            >
              Open Dashboard
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-brand-100 bg-brand-50">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-3 lg:px-10">
          <div>
            <Logo />
            <p className="mt-4 max-w-sm leading-7 text-muted">
              Smart medicine alternative and awareness system.
            </p>
          </div>
          <div>
            <h3 className="font-extrabold text-ink">Platform</h3>
            <div className="mt-4 grid gap-3 text-muted">
              <Link to="/search-medicine">Medicine Search</Link>
              <Link to="/dashboard">Dashboard</Link>
              <Link to="/login">Account</Link>
            </div>
          </div>
          <div>
            <h3 className="font-extrabold text-ink">Disclaimer</h3>
            <p className="mt-4 leading-7 text-muted">{safetyNotice}</p>
          </div>
        </div>
        <div className="border-t border-brand-100 py-5 text-center text-sm text-muted">
          2026 CureWise. Final Year Project.
        </div>
      </footer>
    </>
  );
}
