import {
  Bot,
  Building2,
  Calendar,
  Download,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Package,
  Plus,
  Search,
  Send,
  Sparkles,
  Upload,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { askMedicineQuestion } from "@/features/patient/services/awarenessService.js";

/**
 * Column 3 of the 3-Column Pharmacy Exchange Layout:
 * - Top: Share Catalogue button & Catalogue details
 * - Center: Scrollable list of medicines in the catalogue
 * - Bottom: "Search medicine from catalogue" + AI Stock Assistant
 */
export default function CatalogueColumn({
  catalogue,
  activeBranch,
  onOpenShareModal,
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

  const handleDownloadCSV = () => {
    if (!items.length) return;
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
      `${catalogue?.senderName || "shared"}_catalogue.csv`.replace(/\s+/g, "_"),
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleAiAsk = async (e, directText) => {
    if (e) e.preventDefault();
    const text = (directText || aiQuery || searchTerm).trim();
    if (!text || aiLoading || !items.length) return;

    if (directText) setAiQuery(directText);

    // Build catalogue context for AI analysis
    const catalogueSummary = items
      .map(
        (it) =>
          `${it.medicineName} (${it.genericName || "N/A"}) – ${it.form || "Tablet"}, Qty: ${it.quantity}, Price: ${it.price ? "PKR " + it.price : "N/A"}, Expiry: ${it.expiryDate || "N/A"}`,
      )
      .join("\n");

    const enrichedQuestion = `The following is a pharmacy stock catalogue from "${catalogue?.senderName || "Branch"}" (${catalogue?.senderCity || "Pakistan"}):\n\n${catalogueSummary}\n\nBased strictly on this catalogue, answer the following question clearly and concisely:\n${text}`;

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

  const quickPrompts = [
    "Do you have Risek 20mg?",
    "Find all antibiotics",
    "Expiring soon",
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden bg-white">
      {/* ── Top Area: Share Catalogue Button & Active Header ──────────── */}
      <div className="border-b border-slate-200 p-3.5 bg-slate-50/50">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted">
              Branch Catalogue
            </span>
            <h3 className="font-extrabold text-ink text-sm truncate">
              {catalogue?.title || "No Catalogue Active"}
            </h3>
          </div>

          <div className="flex items-center gap-1">
            {catalogue && (
              <button
                type="button"
                onClick={handleDownloadCSV}
                title="Download CSV"
                className="text-muted hover:text-ink p-1.5 rounded-lg hover:bg-slate-200/60 transition"
              >
                <Download className="h-4 w-4" />
              </button>
            )}
            <Button
              className="text-xs py-1 px-2.5 inline-flex items-center gap-1 shadow-button"
              icon={Upload}
              onClick={onOpenShareModal}
            >
              Share Catalogue
            </Button>
          </div>
        </div>

        {catalogue ? (
          <div className="mt-2 flex items-center justify-between text-xs text-muted">
            <span className="flex items-center gap-1 truncate">
              <Building2 className="h-3 w-3 text-slate-400" />
              {catalogue.senderName || "Branch"} ({catalogue.senderCity || "Pakistan"})
            </span>
            <span className="font-bold text-brand-700 bg-brand-50 px-2 py-0.5 rounded-md text-[11px]">
              {items.length} items
            </span>
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-muted">
            Share your stock CSV with {activeBranch?.pharmacyName || "this branch"} to enable instant browsing & AI search.
          </p>
        )}

        {catalogue?.note && (
          <div className="mt-2 text-[11px] text-slate-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
            <span className="font-bold text-amber-900">Note: </span>
            {catalogue.note}
          </div>
        )}
      </div>

      {/* ── Center Area: Scrollable Medicine List ─────────────────────── */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {/* If AI Answer is available, show at top of center list */}
        {aiLoading && (
          <div className="flex items-center gap-2 rounded-xl bg-brand-50 p-3 text-xs text-brand-800 border border-brand-200 shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin text-brand-600 shrink-0" />
            <span>AI Stock Assistant is analyzing this catalogue…</span>
          </div>
        )}

        {aiError && (
          <div className="rounded-xl bg-rose-50 p-2.5 text-xs text-rose-700 border border-rose-200">
            {aiError}
          </div>
        )}

        {aiAnswer && (
          <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3 shadow-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] font-bold text-brand-800 flex items-center gap-1">
                <Bot className="h-3.5 w-3.5" /> AI Assistant Result
              </span>
              <button
                type="button"
                onClick={() => setAiAnswer(null)}
                className="text-xs text-muted hover:text-ink"
              >
                Clear
              </button>
            </div>
            <p className="text-xs leading-5 text-ink whitespace-pre-line">
              {aiAnswer.message}
            </p>
          </div>
        )}

        {/* Medicines list */}
        {!catalogue || items.length === 0 ? (
          <div className="text-center py-12 px-4">
            <FileSpreadsheet className="h-10 w-10 text-slate-300 mx-auto mb-2" />
            <p className="font-bold text-slate-700 text-sm">
              No catalogue shared yet
            </p>
            <p className="text-xs text-muted mt-1 max-w-xs mx-auto">
              Click &quot;Share Catalogue&quot; above to upload your stock list, or ask {activeBranch?.pharmacyName || "this branch"} to share theirs in the chat.
            </p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted">
            No medicines matched &quot;{searchTerm}&quot; in this catalogue.
          </div>
        ) : (
          filteredItems.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/40 p-2.5 text-xs hover:bg-slate-50 transition"
            >
              <div className="flex items-start justify-between gap-1">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink truncate">{item.medicineName}</p>
                  <p className="text-[11px] text-muted truncate">{item.genericName || "—"}</p>
                </div>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md text-[11px] shrink-0">
                  <Package className="h-3 w-3" />
                  {item.quantity} units
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 border-t border-slate-100 pt-1">
                <span>{item.form || "Tablet"} · {item.price ? `PKR ${item.price}` : "Negotiable"}</span>
                {item.expiryDate && (
                  <span className="flex items-center gap-1 text-slate-500">
                    <Calendar className="h-3 w-3 text-slate-400" />
                    {item.expiryDate}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Bottom Area: Search Medicine From Catalogue (Prototype Match) ── */}
      <div className="border-t border-slate-200 p-3 bg-slate-50">
        {/* Quick prompt pills */}
        {catalogue && (
          <div className="mb-2 flex flex-wrap gap-1">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={aiLoading}
                onClick={() => {
                  setAiQuery(prompt);
                  handleAiAsk(null, prompt);
                }}
                className="rounded-md bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:border-brand-300 hover:text-brand-700 transition disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (aiQuery.trim()) {
              handleAiAsk(e);
            }
          }}
          className="flex items-center gap-1.5"
        >
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              className="app-input w-full pl-8 py-2 text-xs bg-white rounded-xl"
              placeholder="search medicine from catalogue…"
              value={aiQuery}
              onChange={(e) => {
                setAiQuery(e.target.value);
                setSearchTerm(e.target.value);
              }}
              disabled={aiLoading || !catalogue}
            />
          </div>

          <Button
            type="submit"
            icon={Bot}
            className="h-9 px-3 text-xs shrink-0 inline-flex items-center gap-1"
            aria-label="Ask AI"
            disabled={aiLoading || !aiQuery.trim() || !catalogue}
            isLoading={aiLoading}
            title="Ask AI Stock Assistant about this catalogue"
          >
            Ask AI
          </Button>
        </form>
      </div>
    </div>
  );
}
