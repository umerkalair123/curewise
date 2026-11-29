import { ShieldAlert } from "lucide-react";

export const MEDICAL_DISCLAIMER_TEXT =
  "CureWise provides medicine information for awareness only. It does not replace professional medical advice, diagnosis, or treatment. Always consult a qualified doctor or pharmacist before starting, stopping, or substituting a medicine.";

export default function MedicalDisclaimer({ className = "" }) {
  return (
    <div
      className={`flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950 ${className}`}
      role="note"
    >
      <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
      <p>{MEDICAL_DISCLAIMER_TEXT}</p>
    </div>
  );
}
