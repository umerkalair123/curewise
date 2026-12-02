import { ArrowLeftRight, Bot, FileSearch, Search, Truck } from "lucide-react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import { safetyNotice } from "@/shared/constants/appConstants.js";

const awarenessCards = [
  {
    title: "Search Medicine",
    text: "Search DRAP & imported records for composition-based generic alternatives and precautions.",
    icon: Search,
    path: "/search-medicine",
  },
  {
    title: "Upload Prescription",
    text: "Scan handwritten or printed prescriptions using CureWise OCR or your live camera.",
    icon: FileSearch,
    path: "/upload-prescription",
  },
  {
    title: "AI Assistant",
    text: "Ask general medicine questions backed by verified clinical monographs.",
    icon: Bot,
    path: "/ai-assistant",
  },
];

const pharmacyCards = [
  {
    title: "Pharmacy Branch Exchange",
    text: "Connect branches, share live stock catalogues, and coordinate stock via real-time chat.",
    icon: ArrowLeftRight,
    path: "/exchange",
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
    role === "pharmacy" ? [...pharmacyCards, ...awarenessCards] : awarenessCards;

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
          awaiting administrator approval before branch exchange and distributor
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
