import { LogOut } from "lucide-react";
import { NavLink } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import ThemeToggle from "@/shared/components/ui/ThemeToggle.jsx";
import Logo from "./Logo.jsx";

/** Shared desktop navigation used by patient and admin workspaces. */
export default function Sidebar({
  ariaLabel,
  footer,
  homePath,
  isLoggingOut,
  navigation,
  onLogout,
  sectionTitle,
}) {
  return (
    <aside className="hidden w-80 shrink-0 border-r border-slate-200 bg-white/80 lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:overflow-y-auto">
      <div className="border-b border-slate-200 px-7 py-6">
        <Logo to={homePath} />
      </div>
      <div className="px-7 py-6 text-sm font-bold uppercase tracking-wide text-muted">
        {sectionTitle}
      </div>
      <nav aria-label={ariaLabel} className="flex flex-col gap-2 px-5">
        {navigation.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-2xl px-4 py-3 text-base font-bold transition ${
                  isActive
                    ? "bg-brand-600 text-white shadow-button"
                    : "text-slate-700 hover:bg-brand-50 hover:text-ink"
                }`
              }
              key={item.path}
              to={item.path}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
      <div className="mt-auto border-t border-slate-200 px-5 py-5">
        <ThemeToggle className="mb-3 w-full" showLabel />
        <Button
          className="w-full"
          icon={LogOut}
          isLoading={isLoggingOut}
          onClick={onLogout}
          variant="secondary"
        >
          Log out
        </Button>
        <p className="mt-4 px-2 text-sm text-muted">{footer}</p>
      </div>
    </aside>
  );
}
