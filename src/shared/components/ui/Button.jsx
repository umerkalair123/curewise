import { Loader2 } from "lucide-react";

const variants = {
  primary:
    "bg-brand-600 text-white shadow-button hover:bg-brand-700 active:bg-brand-800",
  secondary:
    "border border-slate-200 bg-white text-ink shadow-sm hover:bg-slate-50",
  subtle: "bg-brand-100 text-ink hover:bg-brand-200",
  danger: "bg-rose-600 text-white hover:bg-rose-700",
};

export default function Button({
  children,
  className = "",
  variant = "primary",
  type = "button",
  isLoading = false,
  disabled = false,
  as: Component = "button",
  icon: Icon,
  ...props
}) {
  const isButton = Component === "button";
  const interactiveProps = isButton
    ? { type, disabled: disabled || isLoading }
    : {
        "aria-disabled": disabled || isLoading,
        tabIndex: disabled || isLoading ? -1 : undefined,
      };

  return (
    <Component
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed disabled:opacity-55 ${variants[variant]} ${className}`}
      {...interactiveProps}
      {...props}
    >
      {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {!isLoading && Icon ? <Icon className="h-4 w-4" /> : null}
      {children}
    </Component>
  );
}
