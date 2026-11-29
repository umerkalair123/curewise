import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/shared/context/ThemeContext.jsx";

export default function ThemeToggle({ className = "", showLabel = false }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const Icon = isDark ? Sun : Moon;
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      aria-label={label}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-ink shadow-sm transition hover:bg-slate-50 ${className}`}
      onClick={toggleTheme}
      title={label}
      type="button"
    >
      <Icon aria-hidden="true" className="h-5 w-5" />
      {showLabel ? (
        <span className="text-sm font-bold">
          {isDark ? "Light mode" : "Dark mode"}
        </span>
      ) : null}
    </button>
  );
}
