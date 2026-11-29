import { Pill } from "lucide-react";
import { Link } from "react-router-dom";

export default function Logo({ to = "/", className = "" }) {
  return (
    <Link className={`flex items-center gap-3 ${className}`} to={to}>
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-button">
        <Pill className="h-6 w-6" />
      </span>
      <span className="text-2xl font-extrabold tracking-normal text-ink">
        CureWise
      </span>
    </Link>
  );
}
