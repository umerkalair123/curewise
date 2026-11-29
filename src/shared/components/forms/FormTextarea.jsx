import FormField from "./FormField.jsx";

export default function FormTextarea({
  id,
  label,
  error,
  required = false,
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
      <textarea
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy}
        className="app-input min-h-32 resize-y"
        id={id}
        required={required}
        {...props}
      />
    </FormField>
  );
}
