import {
  Bot,
  Building2,
  FileSpreadsheet,
  Loader2,
  MapPin,
  MessageSquare,
  Plus,
  Search,
  Send,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import AddBranchModal from "./AddBranchModal.jsx";
import CatalogueColumn from "./CatalogueColumn.jsx";
import ShareCatalogueModal from "./ShareCatalogueModal.jsx";
import {
  getUserBranches,
} from "../services/inventoryService.js";
import {
  getDirectConversationId,
  sendDirectMessage,
  subscribeDirectChat,
} from "../services/exchangeService.js";

function timeAgo(ts) {
  if (!ts) return "";
  const date = ts?.toDate ? ts.toDate() : new Date(ts);
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

/**
 * 3-Column Pharmacy Exchange Interface matching user's architecture:
 * - Column 1 (Left): Search + List of branches + "Add pharmacy to your pharmacy branches"
 * - Column 2 (Center): Active 1-to-1 Chat with message history & in-chat stock cards
 * - Column 3 (Right): Share Catalogue + Catalogue Medicine List + "Search medicine from catalogue" (AI Assistant)
 */
export default function BranchListPanel({ currentUser }) {
  const { showToast } = useToast();

  // Column 1: Branch directory state
  const [branches, setBranches] = useState([]);
  const [loadingBranches, setLoadingBranches] = useState(true);
  const [branchSearch, setBranchSearch] = useState("");
  const [showAddBranchModal, setShowAddBranchModal] = useState(false);

  // Column 2: Active chat state
  const [activeBranch, setActiveBranch] = useState(null);
  const [convId, setConvId] = useState("");
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  // Column 3: Active catalogue state
  const [activeCatalogue, setActiveCatalogue] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);

  // Fetch branches on mount
  useEffect(() => {
    if (!currentUser?.uid) return;
    let cancelled = false;
    setLoadingBranches(true);
    getUserBranches(currentUser.uid)
      .then((data) => {
        if (!cancelled) {
          setBranches(data);
          // Auto-select the first branch if available
          if (data.length > 0 && !activeBranch) {
            selectBranch(data[0]);
          }
        }
      })
      .catch(() => {
        if (!cancelled)
          showToast("Could not load pharmacy branches.", "error");
      })
      .finally(() => {
        if (!cancelled) setLoadingBranches(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.uid, showToast]);

  // Subscribe to direct chat when a branch is selected
  useEffect(() => {
    if (!convId) {
      setMessages([]);
      return;
    }
    return subscribeDirectChat(convId, (msgs) => {
      setMessages(msgs);
      // Auto-populate active catalogue from the latest catalogue message if not manually selected
      const latestCatMsg = [...msgs].reverse().find((m) => m.type === "catalogue" && m.catalogue);
      if (latestCatMsg?.catalogue) {
        setActiveCatalogue((prev) => prev || latestCatMsg.catalogue);
      }
    }, (err) => {
      if (import.meta.env.DEV) console.error(err);
    });
  }, [convId]);

  // Auto-scroll chat
  useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === "function") {
      bottomRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages]);

  // Filtered branch list
  const filteredBranches = useMemo(() => {
    if (!branchSearch.trim()) return branches;
    const q = branchSearch.toLowerCase().trim();
    return branches.filter(
      (b) =>
        (b.pharmacyName || b.fullName || "")?.toLowerCase().includes(q) ||
        (b.city || "")?.toLowerCase().includes(q),
    );
  }, [branches, branchSearch]);

  // Select a branch → compute conversation ID
  const selectBranch = (branch) => {
    setActiveBranch(branch);
    const cid = getDirectConversationId(currentUser.uid, branch.id);
    setConvId(cid);
    setActiveCatalogue(null);
  };

  // Add new pharmacy to branch network
  const handleBranchAdded = (newBranch) => {
    setBranches((prev) => [newBranch, ...prev.filter((b) => b.id !== newBranch.id)]);
    selectBranch(newBranch);
    setShowAddBranchModal(false);
  };

  // Send a regular text message
  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || !convId) return;
    setSending(true);
    try {
      await sendDirectMessage(convId, {
        text: text.trim(),
        senderName:
          currentUser.pharmacyName || currentUser.fullName || "Pharmacy",
        senderId: currentUser.uid,
        type: "text",
      });
      setText("");
    } catch {
      showToast("Message could not be sent.", "error");
    } finally {
      setSending(false);
    }
  };

  // Send catalogue directly into the active chat
  const handleCatalogueShared = async (sharedDoc) => {
    if (!convId || !sharedDoc) return;
    try {
      await sendDirectMessage(convId, {
        text: `Shared Stock Catalogue: ${sharedDoc.title} (${sharedDoc.itemCount || sharedDoc.items?.length || 0} medicines)`,
        senderName:
          currentUser.pharmacyName || currentUser.fullName || "Pharmacy",
        senderId: currentUser.uid,
        type: "catalogue",
        catalogue: sharedDoc,
      });
      setActiveCatalogue(sharedDoc);
      showToast("Catalogue shared in chat & loaded in column 3!", "success");
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    }
  };

  return (
    <div className="flex h-[calc(100vh-14rem)] gap-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* ────────────────────────────────────────────────────────────── */}
      {/* ── COLUMN 1: Branches Directory + Add Branch at Bottom ──────── */}
      {/* ────────────────────────────────────────────────────────────── */}
      <div className="flex w-[280px] shrink-0 flex-col border-r border-slate-200 bg-slate-50/60">
        {/* Top: Search */}
        <div className="p-3 border-b border-slate-200/80 bg-white">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
            <input
              className="app-input w-full pl-8 py-1.5 text-xs bg-slate-50 border-slate-200 rounded-xl"
              placeholder="search branches…"
              value={branchSearch}
              onChange={(e) => setBranchSearch(e.target.value)}
            />
          </div>
        </div>

        {/* Center: List of Branches */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
          {loadingBranches ? (
            <div className="flex items-center justify-center py-12 text-xs text-muted">
              <Loader2 className="h-4 w-4 animate-spin mr-1.5 text-brand-600" />
              Loading branches…
            </div>
          ) : filteredBranches.length === 0 ? (
            <div className="text-center py-8 px-3">
              <Building2 className="h-8 w-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-700">No branches found</p>
              <p className="text-[11px] text-muted mt-1">
                {branchSearch
                  ? "No branch matches your search."
                  : "Click below to add a pharmacy to your branches."}
              </p>
            </div>
          ) : (
            filteredBranches.map((branch) => (
              <button
                key={branch.id}
                type="button"
                onClick={() => selectBranch(branch)}
                className={`w-full text-left rounded-xl p-2.5 cursor-pointer transition border ${
                  activeBranch?.id === branch.id
                    ? "border-brand-500 bg-brand-50/90 shadow-sm"
                    : "border-transparent bg-white hover:border-slate-200 hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                    <Building2 className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-ink text-xs truncate">
                      {branch.pharmacyName || branch.fullName || "Pharmacy"}
                    </p>
                    <p className="flex items-center gap-1 text-[11px] text-muted truncate">
                      <MapPin className="h-3 w-3 text-slate-400 shrink-0" />
                      {branch.city || "Pakistan"}
                    </p>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Bottom: "add pharmacy to your pharmacy branches" (Prototype match) */}
        <div className="p-3 border-t border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => setShowAddBranchModal(true)}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-slate-300 py-2.5 px-3 text-xs font-bold text-slate-700 hover:border-brand-500 hover:text-brand-700 hover:bg-brand-50/60 transition shadow-sm"
          >
            <Plus className="h-4 w-4 text-brand-600" />
            add pharmacy to your pharmacy branches
          </button>
        </div>
      </div>

      {/* ────────────────────────────────────────────────────────────── */}
      {/* ── COLUMN 2: Chat Stream & Message Input ───────────────────── */}
      {/* ────────────────────────────────────────────────────────────── */}
      <div className="flex flex-1 min-w-[340px] flex-col overflow-hidden bg-white border-r border-slate-200">
        {activeBranch ? (
          <>
            {/* Chat header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 bg-white">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                  <Building2 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-ink text-sm leading-tight">
                    {activeBranch.pharmacyName ||
                      activeBranch.fullName ||
                      "Pharmacy"}
                  </h3>
                  <p className="text-[11px] text-muted">
                    {activeBranch.city || "Pakistan"} · Direct Branch Chat
                  </p>
                </div>
              </div>
            </div>

            {/* Chat messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/30">
              {messages.length === 0 && (
                <div className="text-center py-12">
                  <MessageSquare className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-bold text-slate-600">
                    No messages yet
                  </p>
                  <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
                    Start the conversation with {activeBranch.pharmacyName || "this branch"} or share your catalogue in Column 3.
                  </p>
                </div>
              )}

              {messages.map((msg) => {
                const isMe = msg.senderId === currentUser.uid;
                const isCatalogue = msg.type === "catalogue" || !!msg.catalogue;

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                  >
                    <span className="mb-1 text-[11px] text-muted font-medium">
                      {msg.senderName}
                    </span>

                    {/* Rich in-chat Catalogue Card */}
                    {isCatalogue ? (
                      <div
                        className={`max-w-md rounded-2xl border-2 p-3.5 transition shadow-sm ${
                          isMe
                            ? "border-brand-300 bg-brand-50/90 text-ink"
                            : "border-slate-200 bg-white text-ink"
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-button">
                            <FileSpreadsheet className="h-4 w-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-extrabold uppercase text-brand-800">
                              <Sparkles className="h-3 w-3" /> Shared Catalogue
                            </span>
                            <h4 className="font-extrabold text-ink text-xs mt-1 truncate">
                              {msg.catalogue?.title || msg.text}
                            </h4>
                            <p className="text-[11px] text-muted mt-0.5">
                              {msg.catalogue?.itemCount || msg.catalogue?.items?.length || 0} medicines · {msg.catalogue?.senderCity || "Pakistan"}
                            </p>

                            {msg.catalogue?.note && (
                              <p className="mt-1.5 text-xs text-slate-700 bg-white/80 rounded-lg p-2 border border-brand-100">
                                <span className="font-bold text-slate-900">Note: </span>
                                {msg.catalogue.note}
                              </p>
                            )}

                            <div className="mt-2.5">
                              <Button
                                className="text-xs py-1 px-2.5 inline-flex items-center gap-1"
                                onClick={() => setActiveCatalogue(msg.catalogue)}
                              >
                                <Bot className="h-3.5 w-3.5" />
                                Inspect in Column 3
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Standard bubble */
                      <div
                        className={`max-w-xs rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                          isMe
                            ? "bg-brand-600 text-white shadow-sm"
                            : "bg-slate-100 text-ink"
                        }`}
                      >
                        {msg.text}
                      </div>
                    )}

                    <span className="mt-1 text-[10px] text-muted">
                      {timeAgo(msg.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {/* Message input */}
            <form
              className="flex items-center gap-2 border-t border-slate-200 p-3 bg-white"
              onSubmit={handleSend}
            >
              <input
                className="app-input flex-1 text-sm"
                onChange={(e) => setText(e.target.value)}
                placeholder={`Type a message to ${activeBranch.pharmacyName || "this branch"}…`}
                value={text}
              />
              <Button type="submit" isLoading={sending} icon={Send}>
                Send
              </Button>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-center">
            <div>
              <Building2 className="h-10 w-10 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-700 text-sm">No branch selected</p>
              <p className="text-xs text-muted mt-1">
                Select a pharmacy branch from Column 1 to start chatting.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ────────────────────────────────────────────────────────────── */}
      {/* ── COLUMN 3: Share Catalogue + Medicine List + Search/AI ───── */}
      {/* ────────────────────────────────────────────────────────────── */}
      <div className="flex w-[380px] shrink-0 flex-col overflow-hidden bg-white">
        <CatalogueColumn
          catalogue={activeCatalogue}
          activeBranch={activeBranch}
          onOpenShareModal={() => setShowShareModal(true)}
        />
      </div>

      {/* Modal: Share Catalogue CSV */}
      <ShareCatalogueModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        user={currentUser}
        targetPharmacy={activeBranch}
        onShareSuccess={handleCatalogueShared}
      />

      {/* Modal: Add Pharmacy to Your Pharmacy Branches */}
      <AddBranchModal
        isOpen={showAddBranchModal}
        onClose={() => setShowAddBranchModal(false)}
        currentUser={currentUser}
        existingBranchIds={branches.map((b) => b.id)}
        onBranchAdded={handleBranchAdded}
      />
    </div>
  );
}
