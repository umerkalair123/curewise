import { Menu } from "lucide-react";
import { NavLink } from "react-router-dom";
import ThemeToggle from "@/shared/components/ui/ThemeToggle.jsx";
import Logo from "./Logo.jsx";

const publicLinks = [
  { label: "Home", path: "/" },
  { label: "Search", path: "/search-medicine" },
  { label: "AI Assistant", path: "/ai-assistant" },
  { label: "Community Marketplace", path: "/marketplace" },
  { label: "Dashboard", path: "/dashboard" },
];

export default function Navbar({ onMenuClick }) {
  return (
    <header className="sticky top-0 z-30 border-b border-brand-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between px-5 sm:px-8 lg:px-10">
        <Logo />
        <nav
          aria-label="Public navigation"
          className="hidden items-center gap-2 lg:flex"
        >
          {publicLinks.map((link) => (
            <NavLink
              className={({ isActive }) =>
                `rounded-2xl px-4 py-3 text-sm font-bold transition ${
                  isActive
                    ? "bg-brand-100 text-muted"
                    : "text-muted hover:bg-slate-50 hover:text-ink"
                }`
              }
              key={link.path}
              to={link.path}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <ThemeToggle />
          <NavLink className="text-sm font-bold text-ink" to="/login">
            Login
          </NavLink>
          <NavLink
            className="inline-flex min-h-11 items-center justify-center rounded-2xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-button transition hover:bg-brand-700"
            to="/signup"
          >
            Get Started
          </NavLink>
        </div>
        <div className="flex items-center gap-2 lg:hidden">
          <ThemeToggle />
          <button
            aria-label="Open navigation menu"
            className="rounded-2xl border border-slate-200 p-3 text-ink"
            onClick={onMenuClick}
            type="button"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
