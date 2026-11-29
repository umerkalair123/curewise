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
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import { askMedicineQuestion } from "@/features/patient/services/awarenessService.js";

/**
 * Docked right-hand sidebar for Pharmacy B (or A) that opens when a catalogue
 * card is clicked inside the chat.
 * Provides an in-place AI Stock Assistant and interactive catalogue browser
 * without requiring the user to download or manually open CSV files.
 */
export default function CatalogueSidebar({ catalogue, onClose }) {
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

  if (!catalogue) return null;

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

  const handleAiAsk = async (e, directText) => {
    if (e) e.preventDefault();
    const text = (directText || aiQuery).trim();
    if (!text || aiLoading) return;

    if (directText) setAiQuery(directText);

    // Build catalogue context for AI analysis
    const catalogueSummary = items
      .map(
        (it) =>
          `${it.medicineName} (${it.genericName || "N/A"}) – ${it.form || "Tablet"}, Qty: ${it.quantity}, Price: ${it.price ? "PKR " + it.price : "N/A"}, Expiry: ${it.expiryDate || "N/A"}`,
      )
      .join("\n");

    const enrichedQuestion = `The following is a pharmacy stock catalogue from "${catalogue.senderName}" (${catalogue.senderCity || "Pakistan"}):\n\n${catalogueSummary}\n\nBased strictly on this catalogue, answer the following question clearly and concisely:\n${text}`;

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
    "Find all antibiotics in stock",
    "List medicines expiring soon",
  ];

  return (
    <div className="flex h-full w-[420px] shrink-0 flex-col border-l border-slate-200 bg-white">
      {/* ── Sidebar Header ────────────────────────────────────────── */}
      <div className="border-b border-slate-200 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs text-brand-700 font-bold mb-1">
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Shared by {catalogue.senderName}</span>
              {catalogue.senderCity && (
                <span className="flex items-center gap-0.5 text-slate-400 font-normal">
                  <MapPin className="h-3 w-3" />
                  {catalogue.senderCity}
                </span>
              )}
            </div>
            <h3 className="font-extrabold text-ink text-base truncate">
              {catalogue.title || "Branch Stock Catalogue"}
            </h3>
            <p className="text-xs text-muted mt-0.5">
              {items.length} medicines in this catalogue
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={handleDownloadCSV}
              title="Export raw CSV"
              type="button"
              className="text-muted hover:text-ink p-1.5 rounded-lg hover:bg-slate-100 transition"
            >
              <Download className="h-4 w-4" />
            </button>
            <button
              onClick={onClose}
              title="Close sidebar"
              type="button"
              className="text-muted hover:text-ink p-1.5 rounded-lg hover:bg-slate-100 transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {catalogue.note && (
          <div className="mt-2.5 text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-lg p-2">
            <span className="font-bold text-amber-900">Branch Note: </span>
            {catalogue.note}
          </div>
        )}
      </div>

      {/* ── AI Stock Assistant Section ────────────────────────────── */}
      <div className="border-b border-slate-200 bg-brand-50/50 p-4">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-brand-700">
            <Sparkles className="h-3.5 w-3.5 text-brand-600" />
            AI Stock Assistant
          </div>
          <span className="text-[10px] text-muted">No CSV download needed</span>
        </div>

        <form onSubmit={handleAiAsk} className="flex gap-1.5">
          <input
            className="app-input flex-1 text-xs py-1.5 px-3 bg-white"
            placeholder='Ask: "Do you have Risek 20mg?"'
            value={aiQuery}
            onChange={(e) => setAiQuery(e.target.value)}
            disabled={aiLoading}
            maxLength={300}
          />
          <Button
            type="submit"
            icon={Send}
            className="h-8 w-8 shrink-0 px-0"
            aria-label="Ask AI"
            disabled={aiLoading || !aiQuery.trim()}
            isLoading={aiLoading}
          />
        </form>

        {/* Quick prompt pills */}
        <div className="mt-2 flex flex-wrap gap-1">
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={aiLoading}
              onClick={() => handleAiAsk(null, prompt)}
              className="rounded-md bg-white border border-brand-200 px-2 py-0.5 text-[11px] font-medium text-brand-800 hover:bg-brand-100 transition disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* AI Loading indicator */}
        {aiLoading && (
          <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-white p-2.5 text-xs text-muted border border-slate-200 shadow-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-brand-600" />
            Checking catalogue medicines for you…
          </div>
        )}

        {/* AI Error */}
        {aiError && (
          <p className="mt-2 text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-lg p-2">
            {aiError}
          </p>
        )}

        {/* AI Answer Box */}
        {aiAnswer && (
          <div className="mt-2.5 rounded-xl border border-brand-200 bg-white p-3 shadow-sm">
            <p className="text-[11px] font-bold text-brand-700 mb-1 flex items-center gap-1">
              <Bot className="h-3.5 w-3.5" /> AI Response
            </p>
            <p className="text-xs leading-5 text-ink whitespace-pre-line">
              {aiAnswer.message}
            </p>
          </div>
        )}
      </div>

      {/* ── Catalogue Medicine List ────────────────────────────────── */}
      <div className="p-3 border-b border-slate-100">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            className="app-input w-full pl-8 py-1.5 text-xs"
            placeholder={`Search ${items.length} medicines in this list…`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted">
            No medicines matched &quot;{searchTerm}&quot;
          </div>
        ) : (
          filteredItems.map((item, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 text-xs hover:bg-slate-50 transition"
            >
              <div className="flex items-start justify-between gap-1">
                <div>
                  <p className="font-bold text-ink">{item.medicineName}</p>
                  <p className="text-[11px] text-muted">{item.genericName || "—"}</p>
                </div>
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md text-[11px]">
                  <Package className="h-3 w-3" />
                  {item.quantity} units
                </span>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 border-t border-slate-100 pt-1">
                <span>{item.form || "Tablet"} · {item.price ? `PKR ${item.price}` : "Negotiable"}</span>
                {item.expiryDate && (
                  <span className="flex items-center gap-1 text-slate-500">
                    <Calendar className="h-3 w-3 text-slate-400" />
                    Exp: {item.expiryDate}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── Sidebar Footer ────────────────────────────────────────── */}
      <div className="border-t border-slate-200 p-2.5 text-center text-[11px] text-muted bg-slate-50">
        Showing {filteredItems.length} of {items.length} medicines
      </div>
    </div>
  );
}
