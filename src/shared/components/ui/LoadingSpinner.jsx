import { Loader2 } from "lucide-react";

export default function LoadingSpinner({ label = "Loading" }) {
  return (
    <div className="flex min-h-40 items-center justify-center gap-3 text-muted">
      <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
      <span className="font-semibold">{label}</span>
    </div>
  );
}
