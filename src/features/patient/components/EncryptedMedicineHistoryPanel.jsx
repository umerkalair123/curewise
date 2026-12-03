import {
  Bot,
  CheckCircle2,
  Clock,
  Lock,
  MessageSquare,
  Pill,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  DISPLAY_NOT_AVAILABLE,
  getFormattedDosageForm,
  getFormattedMedicineName,
  getFormattedManufacturer,
  getGenericOrIngredient,
} from "@/features/medicines/domain/medicineFormatters.js";
import { recallsForMedicines } from "@/features/exchange/domain/recalls.js";
import { getMedicineSuggestions } from "@/features/medicines/services/medicineRepository.js";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import Modal from "@/shared/components/ui/Modal.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import {
  DECLARATION_LABELS,
  deleteEncryptedMedicineRecord,
  getEncryptedMedicineHistory,
  saveEncryptedMedicineRecord,
} from "../services/userMedicineHistoryService.js";

const COMMON_PAKISTAN_BRANDS = [
  { brandName: "Panadol 500mg (GSK)", genericFormula: "Paracetamol", dosageForm: "Tablet" },
  { brandName: "Augmentin 625mg (GSK)", genericFormula: "Amoxicillin + Clavulanic Acid", dosageForm: "Tablet" },
  { brandName: "Risek 20mg (Getz)", genericFormula: "Omeprazole", dosageForm: "Capsule" },
  { brandName: "Brufen 400mg (Abbott)", genericFormula: "Ibuprofen", dosageForm: "Tablet" },
  { brandName: "Zyrtec 10mg", genericFormula: "Cetirizine", dosageForm: "Tablet" },
  { brandName: "Glucophage 500mg", genericFormula: "Metformin", dosageForm: "Tablet" },
  { brandName: "Fudi Cream / Fusidic", genericFormula: "Fusidic Acid", dosageForm: "Cream" },
];

export default function EncryptedMedicineHistoryPanel({ currentUser }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [brandSuggestions, setBrandSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [form, setForm] = useState({
    brandName: "",
    genericFormula: "",
    dosageForm: "Tablet",
    declaration: "taking",
    notes: "",
  });

  const loadHistory = useCallback(async () => {
    if (!currentUser?.uid) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const list = await getEncryptedMedicineHistory(currentUser);
      setRecords(list);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Live brand/medicine autocomplete when user types 2+ characters in modal
  useEffect(() => {
    let active = true;
    const term = form.brandName.trim();
    if (!isModalOpen || term.length < 2) {
      setBrandSuggestions([]);
      return () => {};
    }
    setLoadingSuggestions(true);
    getMedicineSuggestions(term)
      .then((items) => {
        if (active) setBrandSuggestions(items.slice(0, 6));
      })
      .catch(() => {
        if (active) setBrandSuggestions([]);
      })
      .finally(() => {
        if (active) setLoadingSuggestions(false);
      });
    return () => {
      active = false;
    };
  }, [form.brandName, isModalOpen]);

  const applySelectedMedicineSuggestion = (med) => {
    const name = getFormattedMedicineName(med);
    const mfr = getFormattedManufacturer(med);
    const brandWithMfr =
      mfr && mfr !== DISPLAY_NOT_AVAILABLE ? `${name} (${mfr})` : name;
    const rawFormula = getGenericOrIngredient(med);
    const formula = rawFormula === DISPLAY_NOT_AVAILABLE ? "" : rawFormula;
    const rawForm = getFormattedDosageForm(med);
    const dosageForm = rawForm === DISPLAY_NOT_AVAILABLE ? "Tablet" : rawForm;

    setForm((curr) => ({
      ...curr,
      brandName: brandWithMfr,
      genericFormula: formula || curr.genericFormula,
      dosageForm,
    }));
    setBrandSuggestions([]);
  };

  const handleAddRecord = async (event) => {
    event.preventDefault();
    if (!form.brandName.trim() || saving) return;
    setSaving(true);
    try {
      await saveEncryptedMedicineRecord(currentUser, {
        medicineName: form.brandName.trim(),
        brandName: form.brandName.trim(),
        genericFormula: form.genericFormula,
        dosageForm: form.dosageForm,
        declaration: form.declaration,
        notes: form.notes,
        source: "manual",
      });
      setForm({
        brandName: "",
        genericFormula: "",
        dosageForm: "Tablet",
        declaration: "taking",
        notes: "",
      });
      setIsModalOpen(false);
      await loadHistory();
      showToast(
        `Recorded "${form.brandName.trim()}" as ${
          DECLARATION_LABELS[form.declaration]
        } (AES-256-GCM + SHA-256 encrypted).`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not save encrypted record.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleChangeDeclaration = async (record, nextDeclaration) => {
    if (record.declaration === nextDeclaration) return;
    try {
      await saveEncryptedMedicineRecord(currentUser, {
        id: record.id,
        medicineName: record.medicineName,
        brandName: record.brandName || record.medicineName,
        genericFormula: record.genericFormula,
        dosageForm: record.dosageForm,
        declaration: nextDeclaration,
        source: record.source,
        notes: record.notes,
      });
      await loadHistory();
      showToast(
        `Updated "${record.brandName || record.medicineName}" to ${
          DECLARATION_LABELS[nextDeclaration]
        }.`,
        "success",
      );
    } catch {
      showToast("Could not update medicine status.", "error");
    }
  };

  const handleDelete = async (record) => {
    try {
      await deleteEncryptedMedicineRecord(currentUser, record.id);
      setRecords((prev) => prev.filter((item) => item.id !== record.id));
      showToast(
        `Removed "${record.brandName || record.medicineName}" from your private records.`,
        "success",
      );
    } catch {
      showToast("Could not delete record.", "error");
    }
  };

  const takingCount = records.filter((r) => r.declaration === "taking").length;
  const inProgressCount = records.filter(
    (r) => r.declaration === "in_progress",
  ).length;
  const searchingCount = records.filter(
    (r) => r.declaration === "searching",
  ).length;

  // Checked on this device against the decrypted list; nothing is sent anywhere.
  const recallAlerts = recallsForMedicines(
    records
      .filter((r) => r.declaration !== "searching")
      .map((r) => r.brandName || r.medicineName),
  );

  const visibleRecords = records.filter((r) =>
    filter === "all" ? true : r.declaration === filter,
  );

  const badgeStyle = (decl) => {
    if (decl === "taking") return "bg-emerald-100 text-emerald-800";
    if (decl === "in_progress") return "bg-sky-100 text-sky-900";
    return "bg-amber-100 text-amber-900";
  };

  const BadgeIcon = ({ decl }) => {
    if (decl === "taking") return <CheckCircle2 className="h-3.5 w-3.5" />;
    if (decl === "in_progress") return <Clock className="h-3.5 w-3.5" />;
    return <Search className="h-3.5 w-3.5" />;
  };

  return (
    <section className="app-card mt-6 p-6 sm:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
            <Lock className="h-3.5 w-3.5" />
            AES-256-GCM + SHA-256 Client-Encrypted Vault
          </div>
          <h2 className="mt-3 text-2xl font-extrabold text-ink">
            My Private Medicine & Brand History
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">
            Select or write the particular medicine brand you take and record it
            as <strong>Being Taken</strong>, <strong>Still in Progress</strong>,
            or <strong>Just Searching</strong>. Encrypted locally so pharmacies
            and distributors never have access.
          </p>
        </div>
        <Button icon={Plus} onClick={() => setIsModalOpen(true)}>
          Record Medicine / Brand
        </Button>
      </div>

      {recallAlerts.length ? (
        <div
          role="alert"
          className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
        >
          <p className="font-extrabold">Recall notice for a medicine you take</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {recallAlerts.map(({ notice, matches }) => (
              <li key={notice.id}>
                <strong>{matches[0]}</strong>: batch {notice.batchNos.join(", ")}{" "}
                ({notice.recallClass}). {notice.reason} Check the batch number
                printed on your pack and ask your pharmacist before your next
                dose. Do not stop a prescribed medicine without advice.
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[11px] text-rose-800">
            Test recall data (synthetic).
          </p>
        </div>
      ) : null}

      {/* Filter Tabs */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-slate-200 py-4">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "all", label: `All (${records.length})` },
            { id: "taking", label: `Being Taken (${takingCount})` },
            { id: "in_progress", label: `Still in Progress (${inProgressCount})` },
            { id: "searching", label: `Just Searching (${searchingCount})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                filter === tab.id
                  ? "bg-brand-600 text-white shadow-button"
                  : "bg-brand-50 text-slate-700 hover:bg-brand-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <ShieldCheck className="h-4 w-4 text-brand-700" />
          Private to You (Zero External Access)
        </div>
      </div>

      {/* Records Grid */}
      {loading ? (
        <p className="py-8 text-center text-sm text-muted">
          Decrypting your private medicine history...
        </p>
      ) : visibleRecords.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-brand-50/40 p-8 text-center">
          <Pill className="mx-auto h-9 w-9 text-brand-700" />
          <p className="mt-3 font-bold text-ink">
            No encrypted medicine records in this view yet
          </p>
          <p className="mt-1 text-sm text-muted">
            Click &ldquo;Record Medicine / Brand&rdquo; above to select or type
            a particular brand as Being Taken or Still in Progress.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {visibleRecords.map((record) => {
            const displayBrand = record.brandName || record.medicineName;
            return (
              <article
                key={record.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wide text-muted">
                        Selected Brand
                      </span>
                      <h3 className="text-lg font-extrabold text-ink">
                        {displayBrand}
                      </h3>
                      {record.genericFormula ? (
                        <p className="text-xs font-semibold text-brand-700">
                          Formula: {record.genericFormula}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${badgeStyle(
                        record.declaration,
                      )}`}
                    >
                      <BadgeIcon decl={record.declaration} />
                      {DECLARATION_LABELS[record.declaration] || "Being Taken"}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-muted">
                    {record.dosageForm ? (
                      <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold">
                        {record.dosageForm}
                      </span>
                    ) : null}
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-semibold capitalize">
                      Source: {record.source || "manual"}
                    </span>
                    {record.sha256Hash ? (
                      <span
                        className="rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px]"
                        title={`SHA-256 Integrity Digest: ${record.sha256Hash}`}
                      >
                        SHA-256: {record.sha256Hash.slice(0, 12)}…
                      </span>
                    ) : null}
                  </div>

                  {record.notes ? (
                    <p className="mt-3 rounded-xl bg-brand-50 px-3 py-2 text-xs text-ink">
                      {record.notes}
                    </p>
                  ) : null}

                  {/* Direct status switcher pills */}
                  <div className="mt-4 flex flex-wrap items-center gap-1.5">
                    <span className="mr-1 text-[11px] font-bold text-muted">
                      Status:
                    </span>
                    {["taking", "in_progress", "searching"].map((statusKey) => {
                      const active = record.declaration === statusKey;
                      return (
                        <button
                          key={statusKey}
                          type="button"
                          onClick={() =>
                            handleChangeDeclaration(record, statusKey)
                          }
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            active
                              ? "bg-brand-600 text-white"
                              : "border border-slate-200 bg-slate-50 text-slate-700 hover:bg-brand-50"
                          }`}
                        >
                          {DECLARATION_LABELS[statusKey]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/pharmacy-consultation?medicine=${encodeURIComponent(
                          displayBrand,
                        )}&formula=${encodeURIComponent(
                          record.genericFormula || "",
                        )}`,
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 hover:bg-brand-100"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Pharmacist Consultation
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      navigate(
                        `/ai-assistant?medicine=${encodeURIComponent(
                          displayBrand,
                        )}&formula=${encodeURIComponent(
                          record.genericFormula || "",
                        )}`,
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                  >
                    <Bot className="h-3.5 w-3.5" />
                    Ask AI
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(record)}
                    aria-label={`Delete ${displayBrand}`}
                    className="ml-auto inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <Modal
        badge="AES-256-GCM + SHA-256 Encrypted"
        isOpen={isModalOpen}
        onClose={() => !saving && setIsModalOpen(false)}
        title="Select or Write Medicine & Brand"
      >
        <form className="grid gap-4" onSubmit={handleAddRecord}>
          {/* Quick-Select Brand Chips */}
          <div>
            <p className="mb-2 text-xs font-bold text-muted">
              Quick-select a common brand or type any custom brand below:
            </p>
            <div className="flex flex-wrap gap-1.5">
              {COMMON_PAKISTAN_BRANDS.map((preset) => (
                <button
                  key={preset.brandName}
                  type="button"
                  onClick={() =>
                    setForm((curr) => ({
                      ...curr,
                      brandName: preset.brandName,
                      genericFormula: preset.genericFormula,
                      dosageForm: preset.dosageForm,
                    }))
                  }
                  className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800 hover:bg-brand-100"
                >
                  {preset.brandName}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <FormInput
              id="med-history-brand"
              label="Medicine & particular brand name"
              placeholder="Select above or write any brand (e.g. Augmentin 625mg GSK)"
              required
              value={form.brandName}
              onChange={(e) =>
                setForm((curr) => ({ ...curr, brandName: e.target.value }))
              }
            />
            {(loadingSuggestions || brandSuggestions.length > 0) && (
              <div className="mt-1 max-h-44 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-md">
                {loadingSuggestions ? (
                  <p className="px-3 py-1.5 text-xs text-muted">
                    Looking up matching brands...
                  </p>
                ) : (
                  brandSuggestions.map((med) => (
                    <button
                      key={med.id}
                      type="button"
                      onClick={() => applySelectedMedicineSuggestion(med)}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-bold text-ink hover:bg-brand-50"
                    >
                      <Pill className="h-3.5 w-3.5 shrink-0 text-brand-700" />
                      <span>{getFormattedMedicineName(med)}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <FormInput
            id="med-history-formula"
            label="Active generic formula (optional)"
            placeholder="e.g. Amoxicillin + Clavulanic Acid"
            value={form.genericFormula}
            onChange={(e) =>
              setForm((curr) => ({ ...curr, genericFormula: e.target.value }))
            }
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-bold text-slate-700">
              Dosage form
              <select
                className="app-input"
                value={form.dosageForm}
                onChange={(e) =>
                  setForm((curr) => ({ ...curr, dosageForm: e.target.value }))
                }
              >
                {[
                  "Tablet",
                  "Capsule",
                  "Syrup",
                  "Injection",
                  "Drops",
                  "Inhaler",
                  "Cream",
                ].map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-bold text-slate-700">
              Record status
              <select
                className="app-input"
                value={form.declaration}
                onChange={(e) =>
                  setForm((curr) => ({ ...curr, declaration: e.target.value }))
                }
              >
                <option value="taking">Being Taken</option>
                <option value="in_progress">Still in Progress</option>
                <option value="searching">Just Searching</option>
              </select>
            </label>
          </div>

          <FormInput
            id="med-history-notes"
            label="Course / personal note (encrypted)"
            placeholder="e.g. Day 3 of 5-day prescribed course (private)"
            value={form.notes}
            onChange={(e) =>
              setForm((curr) => ({ ...curr, notes: e.target.value }))
            }
          />
          <div className="flex justify-end gap-3 pt-2">
            <Button
              type="button"
              variant="secondary"
              disabled={saving}
              onClick={() => setIsModalOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={saving}>
              Encrypt & Record
            </Button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
