import { ChevronDown } from "lucide-react";
import FormField from "./FormField.jsx";

export default function FormSelect({
  id,
  label,
  error,
  required = false,
  options = [],
  className = "",
  helpText,
  ...props
}) {
  const describedBy = error
    ? `${id}-error`
    : helpText
      ? `${id}-help`
      : undefined;
  return (
    <FormField
      className={className}
      error={error}
      helpText={helpText}
      id={id}
      label={label}
      required={required}
    >
      <div className="relative">
        <select
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className="app-select"
          id={id}
          required={required}
          {...props}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
      </div>
    </FormField>
  );
}
