export default function MedicineField({ label, value, compact = false }) {
  return (
    <div className={compact ? "min-w-0" : "min-w-0 py-1"}>
      <p className="text-sm font-semibold text-muted">{label}</p>
      <p className="mt-1 break-words font-semibold leading-6 text-ink">
        {value}
      </p>
    </div>
  );
}
