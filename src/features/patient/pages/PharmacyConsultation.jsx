import {
  AlertTriangle,
  BadgeCheck,
  Bell,
  Bot,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  MessageSquare,
  PackageSearch,
  Pill,
  Send,
  ShieldCheck,
  Store,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import {
  checkOwnCatalogueForTopic,
  getUserAvailabilityUpdates,
  getVerifiedPharmaciesForConsultation,
  refreshAvailabilityUpdates,
  removeAvailabilityUpdate,
  requestMedicineAvailabilityUpdate,
  sendConsultationMessage,
  startOrOpenConsultation,
  subscribeConsultationMessages,
  subscribeConsultations,
} from "../services/pharmacyConsultationService.js";

const TOPIC_STATUS = {
  in_stock: { label: "In your stock", tone: "bg-emerald-50 text-emerald-800" },
  low_stock: { label: "Low in your stock", tone: "bg-amber-50 text-amber-900" },
  out_of_stock: {
    label: "Out of stock in your catalogue",
    tone: "bg-rose-50 text-rose-800",
  },
  not_listed: { label: "Not in your catalogue", tone: "bg-slate-100 text-slate-700" },
};

/** Pharmacist-only: how the consultation's medicine stands in their own catalogue. */
function TopicStockCheck({ pharmacyId, medicineName, genericFormula }) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    let active = true;
    setResult(null);
    checkOwnCatalogueForTopic({ pharmacyId, medicineName, genericFormula })
      .then((value) => {
        if (active) setResult(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [genericFormula, medicineName, pharmacyId]);

  const status = result && TOPIC_STATUS[result.status];
  if (!status) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-6 py-2.5 text-xs">
      <span className={`rounded-full px-2.5 py-0.5 font-bold ${status.tone}`}>
        {status.label}
      </span>
      {result.formulaItems.length ? (
        <span className="text-muted">
          Same-formula brands you stock:{" "}
          <strong className="text-ink">
            {result.formulaItems.map((i) => i.medicineName).join(", ")}
          </strong>
        </span>
      ) : null}
      {result.status !== "in_stock" ? (
        <Link
          to={`/pharmacy-stock?tab=shortage&medicine=${encodeURIComponent(
            medicineName,
          )}&formula=${encodeURIComponent(genericFormula || "")}`}
          className="ml-auto inline-flex items-center gap-1 font-bold text-brand-700 hover:underline"
        >
          <PackageSearch className="h-3.5 w-3.5" />
          Source from a distributor
        </Link>
      ) : null}
    </div>
  );
}

const PHARMACIST_QUICK_REPLIES = [
  "Take this medicine strictly according to your doctor's prescription and check food/allergy instructions on the leaflet.",
  "Yes, bio-equivalent brands share the identical active generic salt — please confirm any brand switch with your prescribing doctor.",
  "Store in a cool, dry place away from direct sunlight (or 2°C–8°C if cold-chain insulin) and complete your prescribed course.",
];

export default function PharmacyConsultation() {
  const { currentUser, userProfile, role } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const initialMed = searchParams.get("medicine") || "";
  const initialFormula = searchParams.get("formula") || "";
  const initialPharmacyId = searchParams.get("pharmacy") || "";
  const autoOpenedRef = useRef(false);

  const [medicineInput, setMedicineInput] = useState(initialMed);
  const [formulaInput, setFormulaInput] = useState(initialFormula);
  const [requestingUpdate, setRequestingUpdate] = useState(false);
  const [availabilityUpdates, setAvailabilityUpdates] = useState([]);
  const [verifiedPharmacies, setVerifiedPharmacies] = useState([]);

  const [consultations, setConsultations] = useState([]);
  const [activeConsultation, setActiveConsultation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const isPharmacy = role === "pharmacy";
  const userCity = userProfile?.city || "Islamabad";

  useEffect(() => {
    if (isPharmacy || role === "distributor") return;
    setAvailabilityUpdates(getUserAvailabilityUpdates(currentUser?.uid));
    // Re-check saved alerts: pharmacies may have restocked since the last visit.
    refreshAvailabilityUpdates({ currentUser, userProfile })
      .then((list) => {
        if (list.length) setAvailabilityUpdates(list);
      })
      .catch(() => {});
    getVerifiedPharmaciesForConsultation(userCity, {
      includeSandboxDemos: Boolean(currentUser?.isSandbox),
    })
      .then(setVerifiedPharmacies)
      .catch(() => setVerifiedPharmacies([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, isPharmacy, role, userCity]);

  // "Ask this pharmacy" from medicine search opens that pharmacy's chat directly.
  useEffect(() => {
    if (
      autoOpenedRef.current ||
      !initialPharmacyId ||
      isPharmacy ||
      !currentUser?.uid ||
      !verifiedPharmacies.length
    ) {
      return;
    }
    const pharmacy = verifiedPharmacies.find((p) => p.id === initialPharmacyId);
    if (!pharmacy) return;
    autoOpenedRef.current = true;
    void handleOpenConsultation({
      pharmacyId: pharmacy.id,
      pharmacyName: pharmacy.pharmacyName || pharmacy.fullName || "Pharmacy",
      pharmacyCity: pharmacy.city || "Islamabad",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.uid, initialPharmacyId, isPharmacy, verifiedPharmacies]);

  useEffect(() => {
    if (!currentUser?.uid || role === "distributor") return () => {};
    return subscribeConsultations(currentUser.uid, role, (list) => {
      setConsultations(list);
      setActiveConsultation((prev) => {
        if (prev) {
          return list.find((item) => item.id === prev.id) || prev;
        }
        return list[0] || null;
      });
    });
  }, [currentUser?.uid, role]);

  useEffect(() => {
    if (!activeConsultation?.id) {
      setMessages([]);
      return () => {};
    }
    return subscribeConsultationMessages(activeConsultation.id, setMessages);
  }, [activeConsultation?.id]);

  // Strict legal separation: Users never interact with Distributors
  if (role === "distributor") {
    return <Navigate replace to="/distributor-requests" />;
  }

  const handleRequestAvailabilityUpdate = async (event) => {
    event.preventDefault();
    if (!medicineInput.trim() || requestingUpdate) return;
    setRequestingUpdate(true);
    try {
      const entry = await requestMedicineAvailabilityUpdate({
        currentUser,
        userProfile,
        medicineName: medicineInput.trim(),
        genericFormula: formulaInput.trim(),
      });
      setAvailabilityUpdates(getUserAvailabilityUpdates(currentUser?.uid));
      showToast(
        entry.relevantPharmacies.length > 0
          ? `Islamabad update ready: ${entry.relevantPharmacies.length} relevant pharmacy match(es) confirmed.`
          : "Alert registered. You will be notified as soon as an Islamabad pharmacy lists this medicine.",
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not register update request.", "error");
    } finally {
      setRequestingUpdate(false);
    }
  };

  const handleOpenConsultation = async ({
    pharmacyId,
    pharmacyName,
    pharmacyCity = "Islamabad",
    medName = medicineInput,
    genFormula = formulaInput,
  }) => {
    try {
      const thread = await startOrOpenConsultation({
        currentUser,
        userProfile,
        pharmacyId,
        pharmacyName,
        pharmacyCity,
        medicineName: medName,
        genericFormula: genFormula,
      });
      setActiveConsultation(thread);
      if (medName && !draft.trim()) {
        setDraft(
          `Assalam-o-Alaikum, I would like pharmacist guidance regarding ${medName}${
            genFormula ? ` (Formula: ${genFormula})` : ""
          } — could you share general usage precautions and guidance?`,
        );
      }
      showToast(`Connected to ${pharmacyName}.`, "success");
    } catch (err) {
      showToast(err?.message || "Could not start consultation.", "error");
    }
  };

  const handleSendMessage = async (event) => {
    event.preventDefault();
    if (!activeConsultation || !draft.trim() || sending) return;
    const text = draft.trim();
    setSending(true);
    setDraft("");
    try {
      const recipientId = isPharmacy
        ? activeConsultation.userId
        : activeConsultation.pharmacyId;
      await sendConsultationMessage({
        consultationId: activeConsultation.id,
        senderUser: currentUser,
        senderProfile: userProfile,
        recipientId,
        text,
      });
    } catch {
      setDraft((current) => current || text);
      showToast("Message could not be sent. Your text was kept.", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        icon={MessageSquare}
        title={
          isPharmacy
            ? "Islamabad Patient Pharmacist Consultations"
            : "Islamabad Pharmacy Consultation & Updates"
        }
        description={
          isPharmacy
            ? "Provide clinical pharmacist guidance to Islamabad patients. Your profile catalogue powers automated patient updates without exposing internal stock counts."
            : "Consult 1-to-1 with DRAP-verified Islamabad pharmacists, or subscribe to receive updates from relevant Islamabad pharmacies."
        }
        actions={
          isPharmacy ? (
            <Button as={Link} to="/profile" variant="secondary" icon={Store}>
              Update My Catalogue
            </Button>
          ) : null
        }
      />

      <SafetyNotice>
        {isPharmacy ? (
          "Patient private medicine histories remain encrypted and inaccessible. Internal stock quantities and prices are never exposed to patients."
        ) : (
          <span>
            <strong>Islamabad Region • Privacy & Role Boundaries:</strong> Users
            never directly access pharmacy stock or wholesale distributors. Your
            encrypted medicine history stays strictly private, and CureWise
            updates you automatically when relevant Islamabad pharmacies carry a
            requested medicine.
          </span>
        )}
      </SafetyNotice>

      {/* Normal User View: 5 Verified Islamabad Test Pharmacies + Availability Update Subscription */}
      {!isPharmacy && (
        <div className="space-y-6">
          {/* Section 1: 5 Islamabad Test Pharmacies Directory */}
          <section className="app-card p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-extrabold text-ink">
                  Verified Islamabad Pharmacies ({verifiedPharmacies.length})
                </h2>
                <p className="mt-0.5 text-sm text-muted">
                  Select any DRAP-verified Islamabad pharmacy below to begin a
                  direct 1-to-1 pharmacist consultation.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-extrabold text-brand-800">
                <MapPin className="h-3.5 w-3.5" />
                Active Region: Islamabad (ICT)
              </span>
            </div>

            <div className="mt-4 grid gap-3.5 md:grid-cols-2 xl:grid-cols-3">
              {verifiedPharmacies.slice(0, 6).map((pharm) => (
                <article
                  key={pharm.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-400"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                          <Store className="h-4 w-4" />
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-ink">
                            {pharm.pharmacyName || pharm.fullName}
                          </h3>
                          <p className="text-[11px] font-semibold text-brand-700">
                            {pharm.fullName}
                          </p>
                        </div>
                      </div>
                      <BadgeCheck className="h-4 w-4 shrink-0 text-emerald-600" />
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-muted">
                      <p className="flex items-center gap-1.5 font-semibold text-slate-700">
                        <MapPin className="h-3.5 w-3.5 text-brand-700" />
                        {pharm.sector
                          ? `${pharm.sector}, ${pharm.city || "Islamabad"}`
                          : pharm.city || "Islamabad"}
                      </p>
                      {pharm.specialty ? <p>{pharm.specialty}</p> : null}
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                        {pharm.drapLicenseNumber && (
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono">
                            {pharm.drapLicenseNumber}
                          </span>
                        )}
                        {pharm.hours && (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <Clock className="h-3 w-3" />
                            {pharm.hours}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <Button
                    className="mt-4 w-full text-xs"
                    icon={MessageSquare}
                    onClick={() =>
                      handleOpenConsultation({
                        pharmacyId: pharm.id,
                        pharmacyName:
                          pharm.pharmacyName || pharm.fullName || "Pharmacy",
                        pharmacyCity: pharm.city || "Islamabad",
                      })
                    }
                  >
                    Start Pharmacist Consultation
                  </Button>
                </article>
              ))}
            </div>
          </section>

          {/* Section 2: Automated Medicine Presence Updates (No direct stock exposure) */}
          <section className="app-card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-brand-700" />
              <h2 className="text-lg font-extrabold text-ink">
                Receive Updates on Medicine Presence in Islamabad Pharmacies
              </h2>
            </div>
            <p className="mt-1 text-sm text-muted">
              Enter a Pakistani brand or active formula—CureWise checks
              Islamabad pharmacy profile catalogues privately and updates you on
              relevant pharmacies (without exposing internal pharmacy stock).
            </p>

            <form
              onSubmit={handleRequestAvailabilityUpdate}
              className="mt-4 grid gap-3 sm:grid-cols-[1.2fr_1fr_auto]"
            >
              <input
                className="app-input"
                placeholder="Medicine / Brand (e.g. Ventolin, Augmentin, Norvasc)"
                value={medicineInput}
                onChange={(e) => setMedicineInput(e.target.value)}
                required
              />
              <input
                className="app-input"
                placeholder="Generic formula (optional, e.g. Salbutamol)"
                value={formulaInput}
                onChange={(e) => setFormulaInput(e.target.value)}
              />
              <Button type="submit" icon={Bell} isLoading={requestingUpdate}>
                Subscribe for Updates
              </Button>
            </form>

            {availabilityUpdates.length > 0 && (
              <div className="mt-4 space-y-2.5">
                {availabilityUpdates.slice(0, 4).map((upd) => (
                  <div
                    key={upd.id}
                    className="rounded-2xl border border-slate-200 bg-brand-50/40 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-ink">
                        {upd.medicineName}
                        {upd.genericFormula ? ` (${upd.genericFormula})` : ""}
                      </span>
                      <span className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            upd.relevantPharmacies?.length
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-900"
                          }`}
                        >
                          {upd.relevantPharmacies?.length ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          {upd.status}
                        </span>
                        <button
                          type="button"
                          aria-label={`Stop alerts for ${upd.medicineName}`}
                          onClick={() =>
                            setAvailabilityUpdates(
                              removeAvailabilityUpdate(currentUser?.uid, upd.id),
                            )
                          }
                          className="rounded-full p-1 text-muted hover:bg-slate-100 hover:text-ink"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    </div>
                    {upd.relevantPharmacies?.length > 0 ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-muted">
                          Relevant Islamabad Pharmacies:
                        </span>
                        {upd.relevantPharmacies.map((rp) => (
                          <button
                            key={rp.pharmacyId || rp.pharmacyName}
                            type="button"
                            onClick={() =>
                              handleOpenConsultation({
                                pharmacyId: rp.pharmacyId,
                                pharmacyName: rp.pharmacyName,
                                pharmacyCity: rp.city || "Islamabad",
                                medName: upd.medicineName,
                                genFormula: upd.genericFormula,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-white px-2.5 py-1 font-bold text-brand-800 hover:bg-brand-50"
                          >
                            <span>
                              {rp.pharmacyName}
                              {rp.sector ? ` • ${rp.sector}` : ""}
                            </span>
                            <span className="text-[10px] text-emerald-700">
                              ({rp.matchReason})
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* 2-Column Live Pharmacist Consultation Chat */}
      <section className="app-card grid min-h-[500px] overflow-hidden lg:grid-cols-[320px_1fr]">
        <div className="border-b border-slate-200 bg-brand-50/30 p-4 lg:border-b-0 lg:border-r">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-extrabold uppercase tracking-wide text-muted">
              {isPharmacy ? "Islamabad Patient Queue" : "My Consultations"}
            </h2>
            <span className="rounded-full bg-brand-100 px-2.5 py-0.5 text-xs font-bold text-brand-800">
              {consultations.length}
            </span>
          </div>

          {consultations.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center text-xs text-muted">
              {isPharmacy
                ? "No patient consultations yet."
                : "Select any of the 5 Islamabad pharmacies above to start a consultation."}
            </div>
          ) : (
            <div className="space-y-2">
              {consultations.map((item) => {
                const active = activeConsultation?.id === item.id;
                const counterpart = isPharmacy
                  ? item.userName || "CureWise User"
                  : item.pharmacyName || "Islamabad Pharmacy";
                const cityLabel = isPharmacy
                  ? item.userCity || "Islamabad"
                  : item.pharmacyCity || "Islamabad";
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveConsultation(item)}
                    className={`w-full rounded-2xl border p-3.5 text-left transition ${
                      active
                        ? "border-brand-600 bg-brand-600 text-white shadow-button"
                        : "border-slate-200 bg-white text-ink hover:bg-brand-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-extrabold">
                        {counterpart}
                      </span>
                      <span
                        className={`text-[11px] font-semibold ${
                          active ? "text-brand-100" : "text-muted"
                        }`}
                      >
                        {cityLabel}
                      </span>
                    </div>
                    {item.subjectMedicine ? (
                      <p
                        className={`mt-1 truncate text-xs font-bold ${
                          active ? "text-white" : "text-brand-700"
                        }`}
                      >
                        Topic: {item.subjectMedicine}
                      </p>
                    ) : null}
                    <p
                      className={`mt-1 truncate text-xs ${
                        active ? "text-brand-100" : "text-muted"
                      }`}
                    >
                      {item.lastMessage || "Open consultation"}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-col">
          {activeConsultation ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
                <div>
                  <h3 className="text-base font-extrabold text-ink">
                    {isPharmacy
                      ? `${activeConsultation.userName || "Patient"} (${activeConsultation.userCity || "Islamabad"})`
                      : activeConsultation.pharmacyName}
                  </h3>
                  <p className="text-xs text-muted">
                    {activeConsultation.subjectMedicine
                      ? `Consultation Topic: ${activeConsultation.subjectMedicine}${
                          activeConsultation.subjectFormula
                            ? ` (${activeConsultation.subjectFormula})`
                            : ""
                        }`
                      : "Pharmacist Awareness Consultation"}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-800">
                  <Lock className="h-3.5 w-3.5" />
                  Only you and {isPharmacy ? "this patient" : "this pharmacy"}{" "}
                  can see this chat
                </span>
              </div>

              {isPharmacy &&
              (activeConsultation.subjectMedicine ||
                activeConsultation.subjectFormula) ? (
                <TopicStockCheck
                  pharmacyId={currentUser?.uid}
                  medicineName={activeConsultation.subjectMedicine || ""}
                  genericFormula={activeConsultation.subjectFormula || ""}
                />
              ) : null}

              <div className="flex-1 space-y-3 overflow-y-auto p-6">
                {messages.length === 0 ? (
                  <div className="rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm text-ink">
                    <div className="flex items-center gap-2 font-bold text-brand-800">
                      <ShieldCheck className="h-4 w-4" />
                      Pharmacist Consultation Ready
                    </div>
                    <p className="mt-1 text-xs text-muted">
                      Ask the Islamabad pharmacist about general precautions,
                      storage, or formula awareness for{" "}
                      {activeConsultation.subjectMedicine || "your medicine"}.
                    </p>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const mine = msg.senderId === currentUser?.uid;
                    return (
                      <div
                        key={msg.id || idx}
                        className={`max-w-xl rounded-2xl border p-3.5 ${
                          mine
                            ? "ml-auto border-brand-200 bg-brand-600 text-white"
                            : "mr-auto border-slate-200 bg-brand-50 text-ink"
                        }`}
                      >
                        <p
                          className={`mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold ${
                            mine ? "text-brand-100" : "text-muted"
                          }`}
                        >
                          {mine ? "You" : msg.senderName}
                          {msg.isAutoReply ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white px-1.5 py-0.5 text-[10px] text-slate-600">
                              <Bot className="h-3 w-3" />
                              Automated demo reply
                            </span>
                          ) : null}
                        </p>
                        <p className="whitespace-pre-line text-sm leading-6">
                          {msg.text}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="border-t border-slate-200 p-4">
                {isPharmacy && (
                  <div className="mb-2.5 flex flex-wrap gap-1.5">
                    {PHARMACIST_QUICK_REPLIES.map((tpl, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setDraft(tpl)}
                        className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-800 hover:bg-brand-100"
                      >
                        Quick guidance #{i + 1}
                      </button>
                    ))}
                  </div>
                )}
                <form onSubmit={handleSendMessage} className="flex gap-3">
                  <input
                    className="app-input"
                    placeholder={
                      isPharmacy
                        ? "Reply with licensed pharmacist guidance..."
                        : "Ask the Islamabad pharmacist your medicine question..."
                    }
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    maxLength={2000}
                  />
                  <Button
                    type="submit"
                    icon={Send}
                    isLoading={sending}
                    disabled={!draft.trim() || sending}
                  >
                    Send
                  </Button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <Pill className="h-10 w-10 text-brand-700" />
              <h3 className="mt-3 text-lg font-extrabold text-ink">
                No Active Consultation Selected
              </h3>
              <p className="mt-1 max-w-md text-sm text-muted">
                {isPharmacy
                  ? "Select a patient consultation from the left queue to respond."
                  : "Choose any of the 5 verified Islamabad pharmacies above to begin."}
              </p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
