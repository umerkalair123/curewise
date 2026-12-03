import {
  BadgeCheck,
  CheckCircle2,
  FlaskConical,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Tag,
  Truck,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import LoadingSkeleton from "@/shared/components/ui/LoadingSkeleton.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import { createNotification } from "@/shared/services/notificationService.js";
import PostRequestModal from "../components/PostRequestModal.jsx";
import { receiveStockIntoCatalogue } from "../services/inventoryService.js";
import { searchSyntheticPakistanMedicines } from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import { brandKey } from "../domain/formulaMatching.js";
import SubmitOfferModal from "../components/SubmitOfferModal.jsx";
import SupplyIntelligencePanel from "../components/SupplyIntelligencePanel.jsx";
import { getDistributorStockFormulas } from "../data/islamabadDistributorsData.js";
import {
  closeRequest,
  markOfferReceived,
  formulasMatch,
  sendMessage,
  subscribeChat,
  subscribeMyPharmacyRequests,
  subscribeOffers,
  subscribeRequests,
  updateOfferStatus,
} from "../services/exchangeService.js";

const URGENCY_RANK = { critical: 0, urgent: 1, normal: 2 };
const URGENCY_BADGE = {
  critical: "bg-rose-100 text-rose-800",
  urgent: "bg-amber-100 text-amber-900",
};

function timeAgo(ts) {
  if (!ts) return "";
  const date = ts?.toDate ? ts.toDate() : new Date(ts);
  const diff = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return date.toLocaleDateString("en-PK", { day: "numeric", month: "short" });
}

export default function DistributorRequestsPage() {
  const { userProfile } = useAuth();
  const { showToast } = useToast();

  const role = userProfile?.role;
  const isActive = userProfile?.status === "active";
  const isDistributor = isActive && ["distributor", "admin"].includes(role);
  const isPharmacy = isActive && role === "pharmacy";
  const canAccess = isDistributor || isPharmacy;

  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeRequest, setActiveRequest] = useState(null);
  const [offers, setOffers] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [myFormulasInput, setMyFormulasInput] = useState(() => {
    try {
      return localStorage.getItem(`cw_dist_formulas_${userProfile?.uid || "default"}`) || "";
    } catch {
      return "";
    }
  });
  const [onlyMyFormulas, setOnlyMyFormulas] = useState(false);

  const [showPostModal, setShowPostModal] = useState(false);
  const [showOfferModal, setShowOfferModal] = useState(false);
  const chatBottomRef = useRef(null);

  // Save distributor's stocked formulas locally for instant matching
  useEffect(() => {
    if (!userProfile?.uid || !isDistributor) return;
    try {
      localStorage.setItem(`cw_dist_formulas_${userProfile.uid}`, myFormulasInput);
    } catch {
      // ignore storage errors
    }
  }, [myFormulasInput, userProfile?.uid, isDistributor]);

  // Subscribe to requests:
  // - Verified Distributors & Admins see ALL open pharmacy requests
  // - Verified Pharmacies see ONLY their own posted requests
  useEffect(() => {
    if (!canAccess) {
      setRequests([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const onError = (err) => {
      if (import.meta.env.DEV) console.error(err);
      setLoading(false);
    };

    if (isDistributor) {
      return subscribeRequests((data) => {
        setRequests(data);
        setLoading(false);
      }, onError);
    }

    return subscribeMyPharmacyRequests(
      userProfile.uid,
      (data) => {
        setRequests(data);
        setLoading(false);
      },
      onError,
    );
  }, [canAccess, isDistributor, userProfile?.uid]);

  // Keep activeRequest synced with updated list
  useEffect(() => {
    if (!activeRequest && requests.length > 0) {
      setActiveRequest(requests[0]);
    } else if (activeRequest) {
      const updated = requests.find((r) => r.id === activeRequest.id);
      if (updated) setActiveRequest(updated);
    }
  }, [requests]); // eslint-disable-line react-hooks/exhaustive-deps

  // Subscribe to offers & chat for the selected request
  useEffect(() => {
    if (!activeRequest?.id || !canAccess) {
      setOffers([]);
      setMessages([]);
      return;
    }

    const unsubOffers = subscribeOffers(activeRequest.id, setOffers, (err) => {
      if (import.meta.env.DEV) console.error(err);
    });
    const unsubChat = subscribeChat(activeRequest.id, setMessages, (err) => {
      if (import.meta.env.DEV) console.error(err);
    });

    return () => {
      unsubOffers();
      unsubChat();
    };
  }, [activeRequest?.id, canAccess]);

  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const stockedFormulasList = useMemo(
    () =>
      myFormulasInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [myFormulasInput],
  );

  const catalogueFormulas = useMemo(
    () => (isDistributor ? getDistributorStockFormulas(userProfile?.uid) : []),
    [isDistributor, userProfile?.uid],
  );

  const doesRequestMatchMyStock = (req) => {
    const formulas = [...stockedFormulasList, ...catalogueFormulas];
    if (!req.genericFormula || formulas.length === 0) return false;
    return formulas.some((f) => formulasMatch(req.genericFormula, f));
  };

  const filteredRequests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return requests.filter((req) => {
      const matchesQuery =
        !q ||
        [req.medicineName, req.genericFormula, req.pharmacyName, req.city]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(q));
      const matchesStockFilter =
        !isDistributor || !onlyMyFormulas || doesRequestMatchMyStock(req);
      return matchesQuery && matchesStockFilter;
    }).sort(
      (a, b) =>
        (URGENCY_RANK[a.urgency] ?? 2) - (URGENCY_RANK[b.urgency] ?? 2),
    );
  }, [requests, searchQuery, isDistributor, onlyMyFormulas, stockedFormulasList]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatText.trim() || !activeRequest?.id) return;
    setSendingChat(true);
    try {
      const senderName =
        userProfile.distributorName ||
        userProfile.pharmacyName ||
        userProfile.fullName ||
        "Partner";
      await sendMessage(activeRequest.id, {
        text: chatText,
        senderName,
        senderId: userProfile.uid,
        senderRole: isDistributor ? "distributor" : "pharmacy",
      });
      setChatText("");
    } catch (err) {
      if (import.meta.env.DEV) console.error(err);
      showToast("Message could not be sent.", "error");
    } finally {
      setSendingChat(false);
    }
  };

  const handleOfferDecision = async (offer, status) => {
    if (!activeRequest?.id) return;
    try {
      await updateOfferStatus(activeRequest.id, offer.id, status);
      const pharmName =
        userProfile?.pharmacyName || userProfile?.fullName || "Pharmacy";
      await createNotification({
        recipientId: offer.distributorId,
        senderId: userProfile.uid,
        type: status === "accepted" ? "offer_accepted" : "offer_declined",
        title:
          status === "accepted"
            ? `Offer Accepted: ${offer.offeredMedicineName}`
            : `Offer Declined: ${offer.offeredMedicineName}`,
        message:
          status === "accepted"
            ? `${pharmName} accepted your offer of ${offer.offeredMedicineName} (${offer.availableQuantity} ${offer.unit}). Open chat to coordinate dispatch.`
            : `${pharmName} declined your offer for ${activeRequest.medicineName}.`,
        requestId: activeRequest.id,
        navigationPath: "/distributor-requests",
      }).catch(() => {});
      showToast(
        status === "accepted"
          ? `Accepted offer from ${offer.distributorName}.`
          : "Offer declined.",
        "success",
      );
    } catch {
      showToast("Could not update offer status.", "error");
    }
  };

  const [receivingOfferId, setReceivingOfferId] = useState("");

  // Closes the loop: stock bought from the licensed distributor goes into the
  // pharmacy's own catalogue, which also resolves patient availability alerts.
  const handleReceiveOffer = async (offer) => {
    if (!activeRequest?.id || receivingOfferId) return;
    setReceivingOfferId(offer.id);
    try {
      const name = String(offer.offeredMedicineName || activeRequest.medicineName)
        .replace(/\s*\([^)]*\)\s*$/, "")
        .trim();
      const known = searchSyntheticPakistanMedicines(name, 1)[0];
      const result = await receiveStockIntoCatalogue(userProfile, {
        medicineName: name,
        genericName: known?.genericName || offer.genericFormula || activeRequest.genericFormula,
        form: known && brandKey(known.name) === brandKey(name) ? known.dosageForm : "",
        quantity: offer.availableQuantity,
      });
      markOfferReceived(activeRequest.id, offer.id);
      if (activeRequest.status === "open") {
        await closeRequest(activeRequest.id);
      }
      showToast(
        `Added ${offer.availableQuantity} ${offer.unit || "units"} of ${result.medicineName} to your catalogue (now ${result.quantity}) and closed the request.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not add the stock to your catalogue.", "error");
    } finally {
      setReceivingOfferId("");
    }
  };

  const handleCloseRequest = async (req) => {
    try {
      await closeRequest(req.id);
      showToast("Request closed.", "success");
    } catch {
      showToast("Could not close request.", "error");
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={
          isDistributor
            ? "Pharmacy Requests & Formula Offers"
            : "My Distributor Medicine Requests"
        }
        description={
          isDistributor
            ? "Exclusive Distributor feed: view pharmacy requests by generic formula, send offers for matching generic formulas, and coordinate via chat."
            : "Post medicine requests with their generic formula. Only verified DSL-licensed Distributors see your requests and send competing offers."
        }
        icon={Truck}
        actions={
          isPharmacy ? (
            <Button icon={Plus} onClick={() => setShowPostModal(true)}>
              Post Medicine Request
            </Button>
          ) : null
        }
      />

      {!canAccess && (
        <div className="app-card border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
          <p className="font-extrabold text-base">
            Verified Distributor (DSL) or Pharmacy Account Required
          </p>
          <p className="mt-1">
            {userProfile?.status === "pending"
              ? "Your license is currently pending administrator verification. Once verified, you will be able to access pharmacy requests and formula offers here."
              : "Only verified DSL-licensed Distributors can view all pharmacy requests and submit generic-formula offers."}
          </p>
        </div>
      )}

      {canAccess && (
        <>
          {/* Clean Filter & Formula Matcher Bar */}
          <div className="app-card p-4">
            <div className="grid gap-3 lg:grid-cols-12">
              <div className="relative lg:col-span-5">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  className="app-input pl-10 py-2.5 text-sm"
                  aria-label="Search requests by generic formula, medicine, or city"
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by generic formula, medicine, or city..."
                  value={searchQuery}
                />
              </div>

              {isDistributor ? (
                <>
                  <div className="relative lg:col-span-5">
                    <FlaskConical className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-600" />
                    <input
                      className="app-input pl-10 py-2.5 text-sm"
                      onChange={(e) => setMyFormulasInput(e.target.value)}
                      aria-label="Extra stocked generic formulas, comma-separated"
                      placeholder={
                        catalogueFormulas.length
                          ? `Using ${catalogueFormulas.length} formulas from your stock; add more (comma-separated)`
                          : "My stocked generic formulas (comma-separated, e.g. Paracetamol, Amoxicillin)"
                      }
                      value={myFormulasInput}
                    />
                  </div>
                  <label className="flex items-center gap-2 rounded-2xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-ink lg:col-span-2 cursor-pointer">
                    <input
                      checked={onlyMyFormulas}
                      className="h-4 w-4 rounded border-slate-300 text-brand-600"
                      onChange={(e) => setOnlyMyFormulas(e.target.checked)}
                      type="checkbox"
                    />
                    Match my stock
                  </label>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-muted lg:col-span-7">
                  <ShieldCheck className="h-4 w-4 text-brand-600 shrink-0" />
                  <span>
                    Privacy enforced: other pharmacies cannot see your requests
                    — only verified DSL Distributors can view and send offers.
                  </span>
                </div>
              )}
            </div>
          </div>

          {isDistributor ? (
            <SupplyIntelligencePanel requests={requests} distributor={userProfile} />
          ) : null}

          {/* Clean 3-Column Layout: Requests | Formula Offers | Request Chat */}
          <div className="app-card overflow-hidden">
            <div className="grid min-h-[580px] divide-y lg:grid-cols-[310px_1fr_350px] lg:divide-x lg:divide-y-0 divide-slate-200">
              {/* Column 1: Requests List */}
              <div className="flex flex-col overflow-y-auto p-3.5 max-h-[620px]">
                <div className="mb-3 flex items-center justify-between px-1">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                    {isDistributor
                      ? `Open Pharmacy Requests (${filteredRequests.length})`
                      : `My Requests (${filteredRequests.length})`}
                  </h2>
                </div>

                {loading ? (
                  <LoadingSkeleton count={3} />
                ) : filteredRequests.length === 0 ? (
                  <EmptyState
                    title="No requests found"
                    description={
                      isDistributor
                        ? "No open pharmacy requests match your current filter."
                        : "Post a medicine request with its generic formula to receive offers from Distributors."
                    }
                  />
                ) : (
                  <div className="space-y-2.5">
                    {filteredRequests.map((req) => {
                      const isSelected = activeRequest?.id === req.id;
                      const formulaMatch =
                        isDistributor && doesRequestMatchMyStock(req);
                      return (
                        <div
                          key={req.id}
                          role="button"
                          tabIndex={0}
                          aria-current={isSelected ? "true" : undefined}
                          aria-label={`${req.medicineName}, ${req.genericFormula || "formula not given"}, ${req.urgency || "normal"} urgency, ${req.status}`}
                          onClick={() => setActiveRequest(req)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              setActiveRequest(req);
                            }
                          }}
                          className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                            isSelected
                              ? "border-brand-500 bg-brand-50/80 shadow-sm"
                              : "border-slate-200 bg-white hover:border-brand-300"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-extrabold text-sm text-ink">
                              {req.medicineName}
                            </p>
                            <span className="flex shrink-0 items-center gap-1">
                              {URGENCY_BADGE[req.urgency] ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold capitalize ${URGENCY_BADGE[req.urgency]}`}
                                >
                                  {req.urgency}
                                </span>
                              ) : null}
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  req.status === "open"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {req.status === "open" ? "Open" : "Closed"}
                              </span>
                            </span>
                          </div>

                          <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-brand-100/80 px-2.5 py-1 text-xs font-bold text-brand-900">
                            <FlaskConical className="h-3.5 w-3.5 text-brand-700 shrink-0" />
                            <span>{req.genericFormula || "Formula N/A"}</span>
                          </div>

                          {formulaMatch && (
                            <div className="mt-1.5">
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                                <CheckCircle2 className="h-3 w-3" />
                                Matches your stocked formula
                              </span>
                            </div>
                          )}

                          <p className="mt-2 text-xs text-muted">
                            Qty:{" "}
                            <strong className="text-ink">
                              {req.quantity} {req.unit}
                            </strong>{" "}
                            · {req.pharmacyName}
                          </p>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-muted">
                            <span>
                              {req.city || "Islamabad"} ·{" "}
                              {timeAgo(req.createdAt || req.createdAtIso)}
                            </span>
                            {isPharmacy && req.status === "open" && (
                              <button
                                className="font-bold text-rose-600 hover:underline"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCloseRequest(req);
                                }}
                                type="button"
                              >
                                Close
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Column 2: Generic-Formula Offers */}
              <div className="flex flex-col overflow-y-auto p-5 max-h-[620px]">
                {!activeRequest ? (
                  <div className="flex flex-1 items-center justify-center text-center text-muted text-sm">
                    Select a request on the left to view or submit generic-formula
                    offers.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                      <div>
                        <h3 className="text-lg font-extrabold text-ink">
                          {activeRequest.medicineName}
                        </h3>
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-brand-700">
                          <FlaskConical className="h-4 w-4" />
                          Generic Formula:{" "}
                          {activeRequest.genericFormula || "Not specified"}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          Requested by {activeRequest.pharmacyName} (
                          {activeRequest.city}) · {activeRequest.quantity}{" "}
                          {activeRequest.unit}
                        </p>
                        {activeRequest.notes && (
                          <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-700">
                            Note: {activeRequest.notes}
                          </p>
                        )}
                      </div>

                      {isDistributor && activeRequest.status === "open" && (
                        <Button
                          icon={Tag}
                          onClick={() => setShowOfferModal(true)}
                        >
                          Send Formula Offer
                        </Button>
                      )}
                    </div>

                    <div className="mt-4 flex-1 space-y-3">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-muted">
                        Distributor Offers ({offers.length})
                      </h4>

                      {offers.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-muted">
                          No distributor offers submitted yet.{" "}
                          {isDistributor &&
                            "If you stock a medicine with the same generic formula, click 'Send Formula Offer' above."}
                        </div>
                      ) : (
                        offers.map((offer) => (
                          <div
                            key={offer.id}
                            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="font-extrabold text-base text-ink">
                                  {offer.offeredMedicineName}
                                </p>
                                <p className="mt-0.5 text-xs font-bold text-brand-700">
                                  Formula: {offer.genericFormula}
                                </p>
                              </div>
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                  offer.status === "accepted"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : offer.status === "declined"
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {offer.status === "accepted"
                                  ? "Accepted"
                                  : offer.status === "declined"
                                    ? "Declined"
                                    : "Pending"}
                              </span>
                            </div>

                            <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                              <div>
                                <span className="text-muted block">
                                  Available Qty
                                </span>
                                <strong className="text-ink">
                                  {offer.availableQuantity} {offer.unit}
                                </strong>
                              </div>
                              <div>
                                <span className="text-muted block">
                                  Unit Price
                                </span>
                                <strong className="text-ink">
                                  {offer.pricePerUnit
                                    ? `PKR ${offer.pricePerUnit}`
                                    : "Contact in chat"}
                                </strong>
                              </div>
                            </div>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                              <div className="flex items-center gap-1.5">
                                <BadgeCheck className="h-4 w-4 text-sky-600" />
                                <strong className="text-ink">
                                  {offer.distributorName}
                                </strong>
                                {offer.dslLicenseNumber && (
                                  <span className="rounded bg-sky-50 px-1.5 py-0.5 font-mono text-[11px] text-sky-800">
                                    DSL: {offer.dslLicenseNumber}
                                  </span>
                                )}
                                {offer.city && <span>· {offer.city}</span>}
                              </div>
                              <span>
                                {timeAgo(offer.createdAt || offer.createdAtIso)}
                              </span>
                            </div>

                            {offer.notes && (
                              <p className="mt-2 text-xs text-slate-600">
                                {offer.notes}
                              </p>
                            )}

                            {isPharmacy &&
                              activeRequest.postedBy === userProfile?.uid &&
                              offer.status === "pending" && (
                                <div className="mt-3 flex gap-2 border-t border-slate-100 pt-3">
                                  <Button
                                    icon={CheckCircle2}
                                    onClick={() =>
                                      handleOfferDecision(offer, "accepted")
                                    }
                                  >
                                    Accept Offer
                                  </Button>
                                  <Button
                                    icon={XCircle}
                                    onClick={() =>
                                      handleOfferDecision(offer, "declined")
                                    }
                                    variant="secondary"
                                  >
                                    Decline
                                  </Button>
                                </div>
                              )}

                            {isPharmacy &&
                              activeRequest.postedBy === userProfile?.uid &&
                              offer.status === "accepted" &&
                              (offer.receivedAtIso ? (
                                <p className="mt-3 flex items-center gap-1.5 border-t border-slate-100 pt-3 text-xs font-bold text-emerald-800">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Received into your catalogue
                                </p>
                              ) : (
                                <div className="mt-3 border-t border-slate-100 pt-3">
                                  <Button
                                    icon={CheckCircle2}
                                    isLoading={receivingOfferId === offer.id}
                                    onClick={() => handleReceiveOffer(offer)}
                                  >
                                    Stock received: add to my catalogue
                                  </Button>
                                  <p className="mt-1 text-[11px] text-muted">
                                    Adds the quantity to your catalogue and
                                    closes this request.
                                  </p>
                                </div>
                              ))}
                          </div>
                        ))
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Column 3: Request Chat */}
              <div className="flex flex-col max-h-[620px]">
                <div className="border-b border-slate-200 px-4 py-3.5">
                  <h3 className="flex items-center gap-2 text-sm font-extrabold text-ink">
                    <MessageSquare className="h-4 w-4 text-brand-600" />
                    Distributor ↔ Pharmacy Chat
                  </h3>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Confirm Form 2A warranty, batch expiry & dispatch details.
                  </p>
                </div>

                {!activeRequest ? (
                  <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted">
                    Select a request to open its chat channel.
                  </div>
                ) : (
                  <>
                    <div className="flex-1 space-y-3 overflow-y-auto p-4">
                      {messages.length === 0 ? (
                        <p className="py-8 text-center text-xs text-muted">
                          No messages yet. Start coordinating stock & Form 2A
                          warranty here.
                        </p>
                      ) : (
                        messages.map((m) => {
                          const mine = m.senderId === userProfile?.uid;
                          return (
                            <div
                              key={m.id}
                              className={`flex flex-col ${
                                mine ? "items-end" : "items-start"
                              }`}
                            >
                              <span className="mb-1 text-[11px] text-muted">
                                {m.senderName}{" "}
                                {m.senderRole === "distributor"
                                  ? "(Distributor)"
                                  : "(Pharmacy)"}{" "}
                                · {timeAgo(m.createdAt)}
                              </span>
                              <div
                                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-5 ${
                                  mine
                                    ? "bg-brand-600 text-white"
                                    : "bg-slate-100 text-ink"
                                }`}
                              >
                                {m.text}
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={chatBottomRef} />
                    </div>

                    {activeRequest.status === "open" && (
                      <form
                        className="flex gap-2 border-t border-slate-200 p-3"
                        onSubmit={handleSendChat}
                      >
                        <input
                          className="app-input flex-1 py-2 text-xs"
                          disabled={sendingChat}
                          onChange={(e) => setChatText(e.target.value)}
                          placeholder="Write message to coordinate..."
                          value={chatText}
                        />
                        <Button
                          disabled={!chatText.trim() || sendingChat}
                          icon={Send}
                          type="submit"
                        >
                          Send
                        </Button>
                      </form>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      <PostRequestModal
        isOpen={showPostModal}
        onClose={() => setShowPostModal(false)}
        user={userProfile || {}}
      />

      <SubmitOfferModal
        distributor={userProfile || {}}
        isOpen={showOfferModal}
        onClose={() => setShowOfferModal(false)}
        request={activeRequest}
      />
    </div>
  );
}
