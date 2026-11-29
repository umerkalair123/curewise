import { UploadCloud } from "lucide-react";

export default function FileUploader({
  id,
  label,
  helpText,
  accept,
  onChange,
  required = false,
  disabled = false,
}) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-1 text-sm font-bold text-slate-700">
        <label htmlFor={id}>{label}</label>
        {required ? (
          <span aria-hidden="true" className="text-rose-600">
            *
          </span>
        ) : null}
      </div>
      <label
        className={`flex min-h-48 flex-col items-center justify-center rounded-3xl border border-dashed border-brand-200 bg-brand-50 px-6 py-8 text-center transition ${
          disabled
            ? "cursor-not-allowed opacity-60"
            : "cursor-pointer hover:bg-brand-100"
        }`}
        htmlFor={disabled ? undefined : id}
      >
        <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-100 text-brand-700">
          <UploadCloud className="h-8 w-8" />
        </span>
        <span className="font-bold text-ink">Choose file</span>
        {helpText ? (
          <span className="mt-2 text-sm text-muted">{helpText}</span>
        ) : null}
      </label>
      <input
        accept={accept}
        className="sr-only"
        disabled={disabled}
        id={id}
        onChange={onChange}
        required={required}
        type="file"
      />
    </div>
  );
}
