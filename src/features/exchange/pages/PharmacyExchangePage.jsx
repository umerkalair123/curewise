import {
  ArrowLeftRight,
  Bot,
  Building2,
  FileSpreadsheet,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Store,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import BranchListPanel from "../components/BranchListPanel.jsx";
import CatalogueSidebar from "../components/CatalogueSidebar.jsx";
import PostRequestModal from "../components/PostRequestModal.jsx";
import ShareCatalogueModal from "../components/ShareCatalogueModal.jsx";
import {
  closeRequest,
  sendMessage,
  subscribeChat,
  subscribeRequests,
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

function ShortageChatPanel({ request, currentUser, onClose, onOpenCatalogue }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const bottomRef = useRef(null);
  const { showToast } = useToast();

  useEffect(() => {
    return subscribeChat(request.id, setMessages, (error) => {
      if (import.meta.env.DEV) console.error(error);
      showToast("Chat could not be loaded. Please try again.", "error");
    });
  }, [request.id, showToast]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      await sendMessage(request.id, {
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

  const handleCatalogueShared = async (sharedDoc) => {
    if (!sharedDoc) return;
    try {
      await sendMessage(request.id, {
        text: `Shared Stock Catalogue: ${sharedDoc.title} (${sharedDoc.itemCount || sharedDoc.items?.length || 0} medicines)`,
        senderName:
          currentUser.pharmacyName || currentUser.fullName || "Pharmacy",
        senderId: currentUser.uid,
        type: "catalogue",
        catalogue: sharedDoc,
      });
      onOpenCatalogue?.(sharedDoc);
      showToast("Catalogue shared in shortage thread!", "success");
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="font-extrabold text-ink text-sm">{request.medicineName}</p>
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
              {request.quantity} {request.unit || "units"} needed
            </span>
          </div>
          <p className="text-xs text-muted">
            {request.pharmacyName} · {request.city}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            className="text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
            icon={FileSpreadsheet}
            onClick={() => setShowShareModal(true)}
          >
            Share Catalogue
          </Button>
          <button
            onClick={onClose}
            className="text-muted hover:text-ink p-1 rounded-lg"
            type="button"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/30">
        {messages.length === 0 && (
          <p className="text-center text-xs text-muted pt-8">
            No messages yet. Send a message or share a catalogue to negotiate stock.
          </p>
        )}
        {messages.map((msg) => {
          const isMe = msg.senderId === currentUser.uid;
          const isCatalogue = msg.type === "catalogue" || !!msg.catalogue;

          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
            >
              <span className="mb-1 text-[11px] text-muted font-medium">{msg.senderName}</span>

              {isCatalogue ? (
                <div
                  className={`max-w-md rounded-2xl border-2 p-3.5 shadow-sm ${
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
                          onClick={() => onOpenCatalogue?.(msg.catalogue)}
                        >
                          <Bot className="h-3.5 w-3.5" />
                          Open Assistant & Catalogue
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`max-w-xs rounded-2xl px-4 py-2 text-sm ${
                    isMe ? "bg-brand-600 text-white shadow-sm" : "bg-slate-100 text-ink"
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

      {/* Input */}
      <form
        className="flex items-center gap-2 border-t border-slate-200 p-3 bg-white"
        onSubmit={handleSend}
      >
        <Button
          variant="secondary"
          type="button"
          className="h-10 px-3 text-xs inline-flex items-center gap-1"
          icon={FileSpreadsheet}
          onClick={() => setShowShareModal(true)}
          title="Share catalogue in this shortage chat"
        >
          Share Stock
        </Button>
        <input
          className="app-input flex-1 text-sm"
          onChange={(e) => setText(e.target.value)}
          placeholder="Type a response to this shortage request…"
          value={text}
        />
        <Button type="submit" isLoading={sending} icon={Send}>
          Send
        </Button>
      </form>

      <ShareCatalogueModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        user={currentUser}
        onShareSuccess={handleCatalogueShared}
      />
    </div>
  );
}

export default function PharmacyExchangePage() {
  const { userProfile } = useAuth();
  const { showToast } = useToast();

  // Make "branches" the default active tab so users immediately get the branch chat + catalogue workflow
  const [activeTab, setActiveTab] = useState("branches"); // "branches" | "requests"
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);
  const [initialRequestData, setInitialRequestData] = useState(null);
  const [activeRequest, setActiveRequest] = useState(null);

  // Active catalogue sidebar in requests view
  const [requestSidebarCatalogue, setRequestSidebarCatalogue] = useState(null);

  const isPharmacy =
    userProfile?.status === "active" &&
    ["pharmacy", "admin"].includes(userProfile?.role);

  useEffect(() => {
    if (!isPharmacy) {
      setRequests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    return subscribeRequests(
      (data) => {
        setRequests(data);
        setLoadError("");
        setLoading(false);
      },
      (error) => {
        if (import.meta.env.DEV) console.error(error);
        setLoadError(
          "Stock requests could not be loaded. Please refresh to try again.",
        );
        setLoading(false);
      },
    );
  }, [isPharmacy]);

  const handleClose = async (request) => {
    try {
      await closeRequest(request.id);
      showToast("Request marked as closed.", "success");
      if (activeRequest?.id === request.id) setActiveRequest(null);
    } catch {
      showToast("Could not close the request.", "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pharmacy-to-Pharmacy Exchange"
        description="Connect directly with verified branches and pharmacies across Pakistan to chat, share live stock catalogues, and query inventory using the AI Stock Assistant."
        icon={ArrowLeftRight}
        actions={
          isPharmacy ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                icon={FileSpreadsheet}
                onClick={() => setShowShareModal(true)}
              >
                Share Catalogue with Branch
              </Button>
              <Button
                icon={Plus}
                onClick={() => {
                  setInitialRequestData(null);
                  setShowRequestModal(true);
                }}
              >
                Post Shortage Request
              </Button>
            </div>
          ) : null
        }
      />

      {!isPharmacy && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only verified pharmacy accounts can post shortage requests, chat with branches, or share catalogues.
        </div>
      )}

      {/* Main Mode Tabs */}
      <div className="flex border-b border-slate-200">
        <button
          onClick={() => setActiveTab("branches")}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-extrabold transition ${
            activeTab === "branches"
              ? "border-brand-600 text-brand-600"
              : "border-transparent text-muted hover:text-ink"
          }`}
          type="button"
        >
          <Building2 className="h-4 w-4" />
          Branch Chat & Stock Sharing
        </button>

        <button
          onClick={() => setActiveTab("requests")}
          className={`flex items-center gap-2 border-b-2 px-5 py-3 text-sm font-extrabold transition ${
            activeTab === "requests"
              ? "border-brand-600 text-brand-600"
              : "border-transparent text-muted hover:text-ink"
          }`}
          type="button"
        >
          <MessageSquare className="h-4 w-4" />
          Shortage Requests & Chat
          {requests.length > 0 && (
            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-700">
              {requests.length}
            </span>
          )}
        </button>
      </div>

      {/* Tab 1: Branch Chat & Integrated Catalogue Sharing (Default) */}
      {activeTab === "branches" && (
        <BranchListPanel currentUser={userProfile} />
      )}

      {/* Tab 2: Shortage Requests & Live Chat with In-Chat Catalogue Support */}
      {activeTab === "requests" && (
        <div className="flex h-[calc(100vh-14rem)] gap-4 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {/* Left panel — request list */}
          <div className="flex w-[320px] shrink-0 flex-col border-r border-slate-200 bg-slate-50/50 p-3">
            <h4 className="font-extrabold text-ink text-xs uppercase tracking-wider mb-2 px-1">
              Active Shortage Broadcasts
            </h4>
            {loading ? (
              <LoadingSkeleton count={3} />
            ) : loadError ? (
              <p role="alert" className="text-sm text-rose-500">
                {loadError}
              </p>
            ) : requests.length === 0 ? (
              <EmptyState
                icon={MessageSquare}
                title="No open shortage requests."
                description="No pharmacy has posted a stock request yet. Click 'Post Shortage Request' to request urgent stock."
              />
            ) : (
              <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className={`rounded-xl p-3 cursor-pointer transition border ${
                      activeRequest?.id === req.id
                        ? "border-brand-500 bg-brand-50/90 shadow-sm"
                        : "border-slate-200 bg-white hover:border-brand-300"
                    }`}
                    onClick={() => {
                      setActiveRequest(req);
                      setRequestSidebarCatalogue(null);
                    }}
                  >
                    <div className="flex items-start justify-between gap-1">
                      <div>
                        <p className="font-extrabold text-ink text-sm">
                          {req.medicineName}
                        </p>
                        <p className="mt-0.5 text-xs text-muted">
                          {req.quantity} {req.unit} · {req.pharmacyName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {req.city} · {timeAgo(req.createdAt)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          Open
                        </span>
                        {req.postedBy === userProfile?.uid && (
                          <button
                            className="text-[11px] text-rose-500 hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleClose(req);
                            }}
                            type="button"
                          >
                            Close
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Middle panel — request chat */}
          <div className="flex flex-1 flex-col overflow-hidden">
            {activeRequest ? (
              <ShortageChatPanel
                request={activeRequest}
                currentUser={userProfile}
                onClose={() => {
                  setActiveRequest(null);
                  setRequestSidebarCatalogue(null);
                }}
                onOpenCatalogue={(cat) => setRequestSidebarCatalogue(cat)}
              />
            ) : (
              <div className="flex flex-1 items-center justify-center p-8 text-center">
                <div>
                  <MessageSquare className="h-10 w-10 text-slate-300 mx-auto mb-2" />
                  <p className="font-bold text-slate-700">No request selected</p>
                  <p className="text-xs text-muted mt-1">
                    Select a shortage request from the left to open the direct chat negotiation.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Right panel — docked catalogue & AI assistant sidebar if opened */}
          {requestSidebarCatalogue && (
            <CatalogueSidebar
              catalogue={requestSidebarCatalogue}
              onClose={() => setRequestSidebarCatalogue(null)}
            />
          )}
        </div>
      )}

      {/* Global Modals */}
      <PostRequestModal
        isOpen={showRequestModal}
        onClose={() => {
          setShowRequestModal(false);
          setInitialRequestData(null);
        }}
        user={userProfile}
        initialData={initialRequestData}
      />

      <ShareCatalogueModal
        isOpen={showShareModal}
        onClose={() => setShowShareModal(false)}
        user={userProfile}
        onShareSuccess={() => {
          showToast("Catalogue uploaded! You can share it in any chat.", "success");
        }}
      />
    </div>
  );
}
