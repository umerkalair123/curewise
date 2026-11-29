import { Bell, Bot, FileSearch, Search } from "lucide-react";
import { Link } from "react-router-dom";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import { safetyNotice } from "@/shared/constants/appConstants.js";

const cards = [
  {
    title: "Search Medicine",
    text: "Find composition-based alternatives and precautions.",
    icon: Search,
    path: "/search-medicine",
  },
  {
    title: "Upload Prescription",
    text: "Interface preview only; OCR is not connected.",
    icon: FileSearch,
    path: "/upload-prescription",
  },
  {
    title: "AI Assistant",
    text: "Interface preview only; AI responses are not connected.",
    icon: Bot,
    path: "/ai-assistant",
  },
];

export default function Dashboard() {
  return (
    <>
      <PageHeader
        description="Your CureWise workspace for medicine awareness."
        title="Dashboard"
      />
      <SafetyNotice>{safetyNotice}</SafetyNotice>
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
      <section className="app-card mt-7 p-6">
        <div className="flex items-center gap-3">
          <Bell className="h-5 w-5 text-brand-700" />
          <h2 className="text-xl font-extrabold text-ink">Recent Activity</h2>
        </div>
        <p className="mt-4 text-muted">
          Activity tracking is not connected in this build.
        </p>
      </section>
    </>
  );
}