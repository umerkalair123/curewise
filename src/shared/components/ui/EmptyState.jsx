import { Search } from "lucide-react";

export default function EmptyState({
  icon: Icon = Search,
  title,
  description,
  message,
  children,
}) {
  return (
    <div className="app-card flex min-h-72 flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-100 text-brand-700">
        <Icon className="h-8 w-8" />
      </div>
      <h2 className="text-2xl font-bold text-ink">{title}</h2>
      {description ? (
        <p className="mt-3 max-w-xl text-muted">{description}</p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600">
          {message}
        </p>
      ) : null}
      {children ? <div className="mt-6">{children}</div> : null}
    </div>
  );
}
