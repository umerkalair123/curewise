import { ShieldAlert } from "lucide-react";

export default function SafetyNotice({ children }) {
  return (
    <div className="flex gap-4 rounded-3xl border border-amber-200 bg-amber-50 px-5 py-4 text-ink">
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-stone-600" />
      <p className="leading-7">{children}</p>
    </div>
  );
}
