import { AlertCircle } from "lucide-react";

export default function ErrorMessage({
  title = "Something went wrong",
  message,
  children,
}) {
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-rose-800">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <p className="font-bold">{title}</p>
          {message ? <p className="mt-1 text-sm">{message}</p> : null}
          {children}
        </div>
      </div>
    </div>
  );
}
