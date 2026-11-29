const styles = {
  draft: "bg-slate-100 text-slate-700",
  open: "bg-emerald-100 text-emerald-700",
  matched: "bg-brand-100 text-brand-800",
  reserved: "bg-sky-100 text-sky-800",
  completed: "bg-green-100 text-green-700",
  cancelled: "bg-slate-200 text-slate-700",
  expired: "bg-amber-100 text-amber-800",
  reported: "bg-orange-100 text-orange-800",
  rejected: "bg-rose-100 text-rose-700",
  pending: "bg-amber-100 text-amber-800",
  active: "bg-emerald-100 text-emerald-700",
  approved: "bg-emerald-100 text-emerald-700",
  needs_changes: "bg-orange-100 text-orange-800",
  suspended: "bg-rose-100 text-rose-700",
  resolved: "bg-green-100 text-green-700",
};

function titleCase(value) {
  return value
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export default function StatusBadge({ status = "open" }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${styles[status] || styles.open}`}
    >
      <span className="h-2 w-2 rounded-full bg-current" />
      {titleCase(status)}
    </span>
  );
}
