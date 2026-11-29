import {
  Bot,
  Building2,
  Calendar,
  Download,
  Loader2,
  MapPin,
  Package,
  Search,
  Send,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { askMedicineQuestion } from "@/features/patient/services/awarenessService.js";

export default function CatalogueInspectorModal({
  isOpen,
  onClose,
  catalogue,
}) {
  const [searchTerm, setSearchTerm] = useState("");

  // AI Stock Assistant state
  const [aiQuery, setAiQuery] = useState("");
  const [aiAnswer, setAiAnswer] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const [aiConversation, setAiConversation] = useState(null);
  const aiController = useRef(null);

  const items = catalogue?.items || [];

  const filteredItems = useMemo(() => {
    if (!searchTerm.trim()) return items;
    const q = searchTerm.toLowerCase().trim();
    return items.filter(
      (it) =>
        it.medicineName?.toLowerCase().includes(q) ||
        it.genericName?.toLowerCase().includes(q) ||
        it.form?.toLowerCase().includes(q) ||
        it.batchNo?.toLowerCase().includes(q),
    );
  }, [items, searchTerm]);

  if (!isOpen || !catalogue) return null;

  const handleDownloadCSV = () => {
    const headers = [
      "Medicine Name",
      "Generic Name",
      "Dosage Form",
      "Available Quantity",
      "Price (PKR)",
      "Expiry Date",
      "Batch No",
    ];
    const rows = items.map((it) => [
      `"${it.medicineName || ""}"`,
      `"${it.genericName || ""}"`,
      `"${it.form || ""}"`,
      it.quantity || 0,
      it.price || "",
      `"${it.expiryDate || ""}"`,
      `"${it.batchNo || ""}"`,
    ]);

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute(
      "download",
      `${catalogue.senderName || "shared"}_catalogue.csv`.replace(/\s+/g, "_"),
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ── AI Stock Assistant ────────────────────────────────────────────────
  const handleAiAsk = async (e) => {
    e.preventDefault();
    const text = aiQuery.trim();
    if (!text || aiLoading) return;

    // Build a context-enriched prompt that includes the catalogue data
    const catalogueSummary = items
      .map(
        (it) =>
          `${it.medicineName} (${it.genericName || "N/A"}) – ${it.form || "Tablet"}, Qty: ${it.quantity}, Price: ${it.price || "N/A"}, Expiry: ${it.expiryDate || "N/A"}`,
      )
      .join("\n");

    const enrichedQuestion = `The following is a pharmacy stock catalogue from "${catalogue.senderName}" (${catalogue.senderCity}):\n\n${catalogueSummary}\n\nBased on this catalogue, answer the following question:\n${text}`;

    const request = new AbortController();
    aiController.current = request;
    setAiLoading(true);
    setAiError("");
    setAiAnswer(null);

    try {
      const answer = await askMedicineQuestion(
        enrichedQuestion,
        aiConversation,
        request.signal,
      );
      if (request.signal.aborted) return;
      setAiConversation(answer.conversation_id);
      setAiAnswer(answer);
    } catch (err) {
      if (!request.signal.aborted) {
        setAiError(
          err.message || "The AI assistant could not process this request.",
        );
      }
    } finally {
      if (!request.signal.aborted) setAiLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="app-card w-full max-w-4xl max-h-[92vh] flex flex-col p-6 overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 rounded-full bg-brand-100 px-3 py-1 text-xs font-bold text-brand-700">
                <Building2 className="h-3.5 w-3.5" />
                Shared by {catalogue.senderName}
              </span>
              <span className="flex items-center gap-1 text-xs text-muted">
                <MapPin className="h-3 w-3 text-slate-400" />
                {catalogue.senderCity}
              </span>
            </div>

            <h2 className="text-xl font-extrabold text-ink mt-2">
              {catalogue.title || "Branch Stock Catalogue"}
            </h2>

            {catalogue.note && (
              <p className="mt-1.5 text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-lg p-2 max-w-2xl">
                <span className="font-bold text-amber-900">Branch Note: </span>
                {catalogue.note}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              icon={Download}
              onClick={handleDownloadCSV}
              className="text-xs py-1.5 px-3"
            >
              Export CSV
            </Button>
            <button
              onClick={onClose}
              type="button"
              className="text-muted hover:text-ink p-1 rounded-lg"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="py-3.5 border-b border-slate-100">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              className="app-input w-full pl-9 text-sm"
              placeholder={`Search ${items.length} medicines in this shared catalogue...`}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              autoFocus
            />
          </div>
        </div>

        {/* ── AI Stock Assistant ─────────────────────────────────────────── */}
        <div className="py-3 border-b border-slate-100">
          <form onSubmit={handleAiAsk} className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-brand-600 shrink-0" />
            <input
              className="app-input flex-1 text-sm"
              placeholder='Ask AI: "Does this catalogue have Risek 20mg?" or "Find all antibiotics expiring within 90 days"'
              value={aiQuery}
              onChange={(e) => setAiQuery(e.target.value)}
              disabled={aiLoading}
              maxLength={500}
            />
            <Button
              type="submit"
              icon={Send}
              className="h-9 w-9 shrink-0 px-0"
              aria-label="Ask AI Stock Assistant"
              disabled={aiLoading || !aiQuery.trim()}
              isLoading={aiLoading}
            />
          </form>

          {/* AI answer / error */}
          {aiLoading && (
            <div className="mt-2 flex items-center gap-2 text-xs text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Analysing catalogue…
            </div>
          )}

          {aiError && (
            <p className="mt-2 text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2">
              {aiError}
            </p>
          )}

          {aiAnswer && (
            <div className="mt-2 rounded-xl border border-brand-200 bg-brand-50 p-3">
              <p className="text-xs font-bold text-brand-700 mb-1">
                AI Stock Assistant
              </p>
              <p className="text-sm leading-6 text-ink whitespace-pre-line">
                {aiAnswer.message}
              </p>
              {aiAnswer.sources?.length > 0 && (
                <div className="mt-2 space-y-1">
                  {aiAnswer.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xs font-bold text-brand-700 underline"
                    >
                      {src.title}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Table of items */}
        <div className="flex-1 overflow-y-auto py-2">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted">
              No medicines matched &quot;{searchTerm}&quot; in this catalogue.
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-slate-100 text-muted uppercase tracking-wider font-bold">
                  <tr>
                    <th className="p-3">Medicine Name</th>
                    <th className="p-3">Generic / Formula</th>
                    <th className="p-3">Form</th>
                    <th className="p-3">Available Stock</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Expiry</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.map((item, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 transition">
                      <td className="p-3 font-bold text-ink">
                        {item.medicineName}
                        {item.batchNo && (
                          <span className="block text-[10px] text-muted font-normal font-mono">
                            Batch: {item.batchNo}
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-muted">{item.genericName || "—"}</td>
                      <td className="p-3 text-slate-700">{item.form || "Tablet"}</td>
                      <td className="p-3">
                        <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          <Package className="h-3 w-3" />
                          {item.quantity} units
                        </span>
                      </td>
                      <td className="p-3 font-bold text-ink">
                        {item.price ? `PKR ${item.price}` : "Negotiable"}
                      </td>
                      <td className="p-3 text-muted">
                        {item.expiryDate ? (
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="h-3 w-3 text-slate-400" />
                            {item.expiryDate}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-muted">
          <span>
            Showing {filteredItems.length} of {items.length} medicines in this shared catalogue
          </span>
          <Button variant="secondary" onClick={onClose} className="text-xs py-1.5 px-4">
            Close Inspector
          </Button>
        </div>
      </div>
    </div>
  );
}
