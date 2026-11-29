import { LogOut, X } from "lucide-react";
import { NavLink } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import ThemeToggle from "@/shared/components/ui/ThemeToggle.jsx";
import Logo from "./Logo.jsx";

export default function MobileMenu({
  homePath = "/dashboard",
  isOpen,
  isLoggingOut,
  onClose,
  onLogout,
  links,
  title = "Menu",
}) {
  if (!isOpen) {
    return null;
  }

  return (
    <div className="fixed inset-0 z-50 bg-ink/40 lg:hidden">
      <div className="ml-auto flex h-full w-full max-w-sm flex-col bg-white shadow-soft">
        <div className="flex items-center justify-between border-b border-slate-200 p-5">
          <Logo to={homePath} />
          <button
            aria-label="Close navigation menu"
            className="rounded-2xl border border-slate-200 p-3"
            onClick={onClose}
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-4 text-sm font-bold uppercase tracking-wide text-muted">
          {title}
        </div>
        <nav
          className="flex flex-col gap-2 px-5"
          aria-label={`${title} navigation`}
        >
          {links.map((link) => {
            const Icon = link.icon;
            return (
              <NavLink
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-4 py-3 font-bold ${
                    isActive
                      ? "bg-brand-600 text-white"
                      : "text-ink hover:bg-brand-50"
                  }`
                }
                key={link.path}
                onClick={onClose}
                to={link.path}
              >
                {Icon ? <Icon className="h-5 w-5" /> : null}
                {link.label}
              </NavLink>
            );
          })}
        </nav>
        <div className="mt-auto border-t border-slate-200 p-5">
          <ThemeToggle className="w-full" showLabel />
          {onLogout ? (
            <Button
              className="mt-3 w-full"
              icon={LogOut}
              isLoading={isLoggingOut}
              onClick={onLogout}
              variant="secondary"
            >
              Log out
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
