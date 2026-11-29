export default function FormField({
  children,
  className = "",
  error,
  helpText,
  id,
  label,
  required = false,
}) {
  return (
    <div className={className}>
      <div className="mb-2 flex items-center gap-1 text-sm font-bold text-slate-700">
        <label htmlFor={id}>{label}</label>
        {required ? (
          <span aria-hidden="true" className="text-rose-600">
            *
          </span>
        ) : null}
      </div>
      {children}
      {helpText && !error ? (
        <p className="mt-2 text-sm text-muted" id={`${id}-help`}>
          {helpText}
        </p>
      ) : null}
      {error ? (
        <p
          className="mt-2 text-sm font-semibold text-rose-700"
          id={`${id}-error`}
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
