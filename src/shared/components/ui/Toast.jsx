import { CheckCircle2, Info, X, XCircle } from "lucide-react";

const icons = {
  success: CheckCircle2,
  error: XCircle,
  info: Info,
};

const styles = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  error: "border-rose-200 bg-rose-50 text-rose-800",
  info: "border-brand-200 bg-brand-50 text-brand-900",
};

export default function Toast({ message, type = "info", onClose }) {
  const Icon = icons[type] || Info;

  return (
    <div
      className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl border px-4 py-3 shadow-soft ${styles[type]}`}
      role="status"
    >
      <Icon className="h-5 w-5 shrink-0" />
      <p className="text-sm font-semibold">{message}</p>
      <button
        aria-label="Dismiss notification"
        className="ml-2 rounded-full p-1 hover:bg-white/70"
        onClick={onClose}
        type="button"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
