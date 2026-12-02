import {
  PackageSearch,
  Bot,
  FileSearch,
  Lock,
  MessageSquare,
  Search,
  Truck,
} from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import { safetyNotice } from "@/shared/constants/appConstants.js";

const awarenessCards = [
  {
    title: "Search Medicine & Formulas",
    text: "Search medicines by brand or active formula, compare generic alternatives, and save to your encrypted history.",
    icon: Search,
    path: "/search-medicine",
  },
  {
    title: "Prescription OCR + AI",
    text: "Fast local OCR detects prescription text layers, while Gemini translates medicines and explains why each is prescribed.",
    icon: FileSearch,
    path: "/upload-prescription",
  },
  {
    title: "AI Awareness Assistant",
    text: "Ask general medicine questions with one-click handoff to a licensed Pharmacy Consultation.",
    icon: Bot,
    path: "/ai-assistant",
  },
];

const userExtraCards = [
  {
    title: "Pharmacist Consultation & Updates",
    text: "Speak 1-to-1 with a licensed pharmacist for guidance, and receive updates on relevant pharmacies carrying your medicine.",
    icon: MessageSquare,
    path: "/pharmacy-consultation",
  },
  {
    title: "Encrypted Brand & Medicine History",
    text: "Select or write the medicine brands you take and record them as Being Taken, Still in Progress, or Just Searching.",
    icon: Lock,
    path: "/profile",
  },
];

const pharmacyCards = [
  {
    title: "Patient Consultations",
    text: "Respond to nearby patients inquiring about medicines listed in your Pharmacy Profile Catalogue.",
    icon: MessageSquare,
    path: "/pharmacy-consultation",
  },
  {
    title: "Stock & Shortages",
    text: "See out-of-stock, low-stock and expiring items in your catalogue and source shortages from DSL-licensed distributors.",
    icon: PackageSearch,
    path: "/pharmacy-stock",
  },
  {
    title: "Distributor Medicine Requests",
    text: "Post medicine requests with their generic formula to receive offers from DSL-licensed Distributors.",
    icon: Truck,
    path: "/distributor-requests",
  },
];

export default function Dashboard() {
  const { role, userProfile } = useAuth();

  // Distributors go straight to their dedicated Pharmacy Requests & Formula Offers workspace
  if (role === "distributor") {
    return <Navigate replace to="/distributor-requests" />;
  }

  const cards =
    role === "pharmacy"
      ? [...pharmacyCards, ...awarenessCards]
      : [...awarenessCards, ...userExtraCards];

  return (
    <>
      <PageHeader
        description={
          role === "pharmacy"
            ? `${userProfile?.pharmacyName || "Pharmacy"} workspace — manage branch stock, post Distributor requests, and access medicine tools.`
            : "Your CureWise workspace for medicine awareness, prescription OCR, and verified monographs."
        }
        title="Dashboard"
      />
      <SafetyNotice>{safetyNotice}</SafetyNotice>

      {role === "pharmacy" && userProfile?.status === "pending" && (
        <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <strong>Verification Pending:</strong> Your pharmacy license is
          awaiting administrator approval before stock alerts and distributor
          requests unlock.
        </div>
      )}

      <div className="mt-7 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              className="app-card p-6 transition hover:-translate-y-1"
              key={card.path}
              to={card.path}
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-100 text-brand-700">
                <Icon className="h-7 w-7" />
              </div>
              <h2 className="mt-6 text-xl font-extrabold text-ink">
                {card.title}
              </h2>
              <p className="mt-3 leading-7 text-muted">{card.text}</p>
            </Link>
          );
        })}
      </div>
    </>
  );
}
