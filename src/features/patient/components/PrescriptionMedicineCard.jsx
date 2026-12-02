import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ChevronDown,
  Clock,
  Database,
  GraduationCap,
  Lock,
  MessageSquare,
  Search,
  Trash2,
} from "lucide-react";
import { MEDICINE_ACTION_LABELS } from "../services/prescriptionHistoryService.js";

const CONFIDENCE_NOTES = {
  medium: { label: "Check spelling", className: "bg-sky-50 text-sky-900" },
  low: {
    label: "Unclear handwriting",
    className: "bg-amber-100 text-amber-900",
  },
};

function uniqueNames(names, current) {
  const seen = new Set([
    String(current || "")
      .trim()
      .toLowerCase(),
  ]);
  const result = [];
  for (const name of names) {
    const clean = String(name || "").trim();
    if (clean && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      result.push(clean);
    }
  }
  return result.slice(0, 4);
}

/**
 * One medicine read from the prescription: confirm the name, see how it was
 * written and dosed, then search / ask AI / consult / save. Details stay folded
 * so the list is easy to scan.
 */
export default function PrescriptionMedicineCard({
  medicine,
  index,
  role,
  canSaveToProfile,
  onNameChange,
  onReviewChange,
  onRemove,
  onPickName,
  onSearch,
  onAiChat,
  onConsult,
  onSave,
}) {
  const note = CONFIDENCE_NOTES[medicine.confidence];
  const catalog = medicine.catalog || {};
  const otherReadings = uniqueNames(
    [
      ...(medicine.alternatives || []),
      ...(medicine.suggestions || []),
      ...(catalog.status === "found" ? catalog.matches.map((m) => m.name) : []),
    ],
    medicine.name,
  );
  const actions = Object.keys(medicine.actions || {}).filter(
    (key) => MEDICINE_ACTION_LABELS[key],
  );
  const hasName = Boolean(medicine.name.trim());
  const facts = [
    medicine.genericFormula,
    medicine.dosageForm,
    medicine.frequency,
    medicine.duration ? `for ${medicine.duration}` : "",
  ].filter(Boolean);
  const hasDetails =
    medicine.translatedLine ||
    medicine.whatItIsFor ||
    medicine.whyPrescribed ||
    medicine.generalPrecautions;

  return (
    <article
      className={`rounded-2xl border bg-white p-4 shadow-sm ${
        medicine.reviewed ? "border-emerald-300" : "border-slate-200"
      }`}
    >
      {!medicine.candidate && (
        <p className="mb-2 text-xs text-muted">
          Other text: not identified as a medicine
        </p>
      )}

      <div className="flex items-start gap-3">
        <span
          className={`mt-1.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${
            medicine.reviewed
              ? "bg-emerald-600 text-white"
              : "bg-brand-100 text-brand-800"
          }`}
        >
          {medicine.reviewed ? (
            <CheckCircle2 className="h-4 w-4" />
          ) : (
            medicine.number || index + 1
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <input
              className="app-input flex-1 text-sm font-bold"
              onChange={(e) => onNameChange(e.target.value)}
              aria-label={`Extracted text ${index + 1}`}
              value={medicine.name}
            />
            <button
              className="rounded-xl p-2 text-brand-600 hover:bg-brand-50 disabled:opacity-40"
              disabled={!medicine.reviewed || !hasName}
              onClick={onSearch}
              title="Search formula & alternatives"
              type="button"
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              className="rounded-xl p-2 text-rose-500 hover:bg-rose-50"
              onClick={onRemove}
              title="Remove"
              type="button"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-ink">
            <input
              type="checkbox"
              checked={!!medicine.reviewed}
              disabled={!hasName}
              onChange={(e) => onReviewChange(e.target.checked)}
            />{" "}
            Use as medicine: I checked this name
          </label>

          {medicine.rawText ? (
            <p className="mt-2 text-xs text-muted">
              Written as:{" "}
              <span className="font-mono text-ink">{medicine.rawText}</span>
            </p>
          ) : null}

          {note && !medicine.reviewed ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${note.className}`}
              >
                <AlertTriangle className="h-3 w-3" />
                {note.label}
              </span>
              <span className="text-muted">
                Compare with the prescription before confirming.
              </span>
            </div>
          ) : null}

          {otherReadings.length && !medicine.reviewed ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold text-muted">Could also be:</span>
              {otherReadings.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => onPickName(name)}
                  className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 font-bold text-brand-800 hover:bg-brand-100"
                >
                  {name}
                </button>
              ))}
            </div>
          ) : null}

          {medicine.learnedCorrection && medicine.aiReading ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-brand-800">
              <GraduationCap className="h-3.5 w-3.5" />
              Corrected from &ldquo;{medicine.aiReading}&rdquo; using earlier
              confirmed readings.
            </p>
          ) : null}

          {facts.length ? (
            <p className="mt-2 text-xs font-semibold text-slate-700">
              {facts.join(" · ")}
            </p>
          ) : null}

          {catalog.status === "found" ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-800">
              <Database className="h-3.5 w-3.5" />
              In the CureWise medicine database
            </p>
          ) : null}
          {catalog.status === "not_found" ? (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-800">
              <Database className="h-3.5 w-3.5" />
              Not in the medicine database. Double-check the spelling.
            </p>
          ) : null}

          {hasDetails ? (
            <details className="group mt-3 rounded-xl border border-slate-100 bg-brand-50/50">
              <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-xs font-bold text-brand-800">
                What is it for?
                <ChevronDown className="h-4 w-4 transition group-open:rotate-180" />
              </summary>
              <div className="space-y-2 px-3 pb-3 text-xs leading-5 text-ink">
                {medicine.translatedLine ? (
                  <p>
                    <strong>Prescription Line:</strong>{" "}
                    {medicine.translatedLine}
                  </p>
                ) : null}
                {medicine.whatItIsFor ? (
                  <p>
                    <strong>What It Is For:</strong> {medicine.whatItIsFor}
                  </p>
                ) : null}
                {medicine.whyPrescribed ? (
                  <p>
                    <strong>Why It Is Commonly Prescribed:</strong>{" "}
                    {medicine.whyPrescribed}
                  </p>
                ) : null}
                {medicine.generalPrecautions ? (
                  <p className="text-muted">
                    <strong>Awareness Note:</strong>{" "}
                    {medicine.generalPrecautions}
                  </p>
                ) : null}
              </div>
            </details>
          ) : null}

          {hasName ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onAiChat}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
              >
                <Bot className="h-3.5 w-3.5" />
                AI Assistant Chat
              </button>
              {role !== "distributor" && (
                <button
                  type="button"
                  onClick={onConsult}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Consult Pharmacy Directly
                </button>
              )}
            </div>
          ) : null}

          {hasName && canSaveToProfile ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-muted">
                Save to my medicines:
              </span>
              <button
                type="button"
                onClick={() => onSave("taking")}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 font-bold text-emerald-800 hover:bg-emerald-100"
              >
                <CheckCircle2 className="h-3 w-3" />
                Being Taken
              </button>
              <button
                type="button"
                onClick={() => onSave("in_progress")}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 font-bold text-sky-900 hover:bg-sky-100"
              >
                <Clock className="h-3 w-3" />
                Still in Progress
              </button>
              <button
                type="button"
                onClick={() => onSave("searching")}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-bold text-slate-700 hover:bg-slate-100"
              >
                <Lock className="h-3 w-3" />
                Just Searching
              </button>
            </div>
          ) : null}

          {actions.length ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              {actions.map((key) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-bold text-emerald-800"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  {MEDICINE_ACTION_LABELS[key]}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}
