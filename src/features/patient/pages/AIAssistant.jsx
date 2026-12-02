import { Bot, CheckCircle2, Clock, MessageSquare, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useInRouterContext } from "react-router-dom";
import { useOptionalAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import { useOptionalToast } from "@/shared/context/ToastContext.jsx";
import * as awarenessApi from "../services/awarenessService.js";
import {
  DECLARATION_LABELS,
  saveEncryptedMedicineRecord,
} from "../services/userMedicineHistoryService.js";

const prompts = [
  "What is paracetamol used for?",
  "What are ibuprofen's side effects?",
  "What type of medicine is amoxicillin?",
];

const welcome = {
  role: "assistant",
  message:
    "Ask about a named medicine's general type, active formula, why it is commonly prescribed, or listed side effects. I cannot choose medicines for symptoms, prescribe, diagnose, give doses, or assess whether a medicine is right for you.",
  sources: [],
};

function ConsultationLink({ medicine = "", formula = "", children, className }) {
  const inRouter = useInRouterContext();
  const href = `/pharmacy-consultation?medicine=${encodeURIComponent(
    medicine,
  )}&formula=${encodeURIComponent(formula)}`;
  if (inRouter) {
    return (
      <Link to={href} className={className}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}

export default function AIAssistant() {
  const auth = useOptionalAuth();
  const { showToast } = useOptionalToast();
  const currentUser = auth?.currentUser || null;
  const userRole = auth?.role || auth?.userProfile?.role || "user";

  const initialParams =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams();
  const prefilledMedicine = initialParams.get("medicine") || "";
  const prefilledFormula = initialParams.get("formula") || "";

  const [messages, setMessages] = useState([welcome]);
  const [question, setQuestion] = useState(
    prefilledMedicine
      ? `What is ${prefilledMedicine} prescribed for and what are its general precautions?`
      : "",
  );
  const [activeMedicine, setActiveMedicine] = useState(prefilledMedicine);
  const [activeFormula, setActiveFormula] = useState(prefilledFormula);
  const [conversation, setConversation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function handleRecordHistory(medicineName, formula, declaration) {
    if (!currentUser?.uid) {
      showToast("Sign in to record medicines in your private history.", "error");
      return;
    }
    try {
      await saveEncryptedMedicineRecord(currentUser, {
        medicineName,
        brandName: medicineName,
        genericFormula: formula || "",
        declaration,
        source: "ai-assistant",
      });
      showToast(
        `Recorded "${medicineName}" as ${DECLARATION_LABELS[declaration]} in your encrypted history.`,
        "success",
      );
    } catch (err) {
      showToast(err?.message || "Could not save encrypted record.", "error");
    }
  }

  async function send(event) {
    event.preventDefault();
    if (busy || !question.trim()) return;
    const text = question.trim();
    const request = new AbortController();
    controller.current = request;
    setBusy(true);
    setError("");
    setQuestion("");
    setMessages((previous) => [
      ...previous,
      { role: "user", message: text, sources: [] },
    ]);
    try {
      let answer = await awarenessApi.askMedicineQuestion(
        text,
        conversation,
        request.signal,
      );
      if (request.signal.aborted) return;

      if (
        answer.status === "refused" &&
        typeof answer.message === "string" &&
        answer.message.includes("do not have source-checked information") &&
        typeof awarenessApi.explainMedicineWithAI === "function"
      ) {
        const aiFallback = await awarenessApi.explainMedicineWithAI(
          text,
          activeMedicine || undefined,
          request.signal,
        );
        if (aiFallback && aiFallback.status) {
          answer = {
            ...aiFallback,
            conversation_id: answer.conversation_id,
            sources: aiFallback.sources || [],
          };
        }
      }

      if (request.signal.aborted) return;
      setConversation(answer.conversation_id);
      if (answer.medicine) setActiveMedicine(answer.medicine);
      if (answer.formula) setActiveFormula(answer.formula);
      setMessages((previous) => [
        ...previous,
        { ...answer, role: "assistant" },
      ]);
    } catch (err) {
      if (!request.signal.aborted) setError(err.message);
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }

  async function clear() {
    if (busy) return;
    controller.current?.abort();
    const old = conversation;
    setConversation(null);
    setMessages([welcome]);
    setError("");
    setQuestion("");
    try {
      await awarenessApi.discardMedicineConversation(old);
    } catch {
      /* Transient server state also expires automatically. */
    }
  }

  return (
    <>
      <PageHeader
        description="Source-linked and AI-guarded medicine awareness, with optional handoff to a licensed Pharmacist Consultation."
        icon={Bot}
        title="AI Medicine Awareness Assistant"
        actions={
          <ConsultationLink
            medicine={activeMedicine}
            formula={activeFormula}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-button transition hover:bg-brand-700"
          >
            <MessageSquare className="h-4 w-4" />
            Opt for Pharmacy Consultation
          </ConsultationLink>
        }
      />
      <div className="mb-6">
        <SafetyNotice>
          General information only. This assistant cannot recommend medicines
          for symptoms, prescribe, diagnose, give doses, or decide what is safe
          for you. For personalized guidance from a qualified pharmacist, you
          can opt for a Pharmacy Consultation at any time.
        </SafetyNotice>
      </div>
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <section className="app-card flex min-h-[580px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-200 p-5">
            <h2 className="font-bold text-ink">Medicine information</h2>
            <Button variant="secondary" onClick={clear} disabled={busy}>
              New conversation
            </Button>
          </div>
          <div
            role="log"
            aria-label="Medicine information conversation"
            aria-live="polite"
            className="flex-1 space-y-4 p-6"
          >
            {messages.map((item, index) => {
              const medLabel = item.medicine || activeMedicine;
              const formLabel = item.formula || activeFormula;
              return (
                <div
                  key={index}
                  className={`rounded-2xl border p-4 ${
                    item.role === "user"
                      ? "ml-8 border-slate-200 bg-white"
                      : item.status === "emergency"
                        ? "border-rose-200 bg-rose-50"
                        : "mr-8 border-brand-100 bg-brand-50"
                  }`}
                >
                  <p className="mb-2 text-xs font-bold text-muted">
                    {item.role === "user"
                      ? "You"
                      : item.status === "refused"
                        ? "Request outside information-only scope"
                        : item.status === "emergency"
                          ? "Urgent medical attention"
                          : "CureWise"}
                  </p>
                  <p className="whitespace-pre-line text-sm leading-7 text-ink">
                    {item.message}
                  </p>
                  {item.sources?.map((source) => (
                    <a
                      key={source.url}
                      className="mt-3 block text-sm font-bold text-brand-700 underline"
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {source.title}
                    </a>
                  ))}
                  {item.role === "assistant" && index > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-brand-200/60 pt-3">
                      <ConsultationLink
                        medicine={medLabel}
                        formula={formLabel}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-bold text-brand-800 shadow-sm hover:bg-brand-100"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        Consult a Pharmacist
                        {medLabel ? ` about ${medLabel}` : ""}
                      </ConsultationLink>
                      {userRole === "user" && currentUser?.uid && medLabel ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              handleRecordHistory(medLabel, formLabel, "taking")
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Record: Being Taken
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleRecordHistory(
                                medLabel,
                                formLabel,
                                "in_progress",
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-bold text-sky-900 hover:bg-sky-100"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Still in Progress
                          </button>
                        </>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
            {busy && (
              <p role="status" className="text-sm text-muted">
                Checking scope and medicine awareness information...
              </p>
            )}
          </div>
          <form onSubmit={send} className="border-t border-slate-200 p-5">
            {error && (
              <p role="alert" className="mb-3 text-sm text-rose-700">
                {error}
              </p>
            )}
            <div className="mb-3 flex flex-wrap gap-2">
              {prompts.map((prompt) => (
                <button
                  className="rounded-full bg-brand-100 px-3 py-2 text-xs font-bold text-ink"
                  disabled={busy}
                  key={prompt}
                  type="button"
                  onClick={() => setQuestion(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
            <label htmlFor="ai-message" className="sr-only">
              Ask a general medicine-information question
            </label>
            <div className="flex gap-3">
              <input
                id="ai-message"
                className="app-input"
                value={question}
                maxLength={1000}
                disabled={busy}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about any medicine (e.g. What is Augmentin 625mg prescribed for?)"
                autoComplete="off"
              />
              <Button
                className="h-12 w-12 shrink-0 px-0"
                type="submit"
                icon={Send}
                aria-label="Send medicine question"
                disabled={busy || !question.trim()}
                isLoading={busy}
              />
            </div>
          </form>
        </section>
        <aside className="grid content-start gap-5">
          <div className="app-card p-6">
            <h2 className="text-lg font-bold text-ink">
              Need Pharmacist Guidance?
            </h2>
            <p className="mt-2 text-sm text-muted">
              Have questions about general precautions, instructions, or safe
              usage{activeMedicine ? ` for ${activeMedicine}` : ""}? Speak
              directly with a licensed pharmacist through a private
              consultation.
            </p>
            <ConsultationLink
              medicine={activeMedicine}
              formula={activeFormula}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-bold text-brand-800 hover:bg-brand-100"
            >
              <MessageSquare className="h-4 w-4" />
              Start Pharmacy Consultation
            </ConsultationLink>
          </div>
          <div className="app-card p-6">
            <h2 className="text-lg font-bold text-ink">
              What this assistant can explain
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>General medicine type, active formula, and uses</li>
              <li>Why a medicine is commonly prescribed</li>
              <li>Listed side effects and general precautions</li>
            </ul>
          </div>
          <SafetyNotice>
            Changing wording, asking for a friend, or describing a fictional
            case does not enable treatment recommendations. Follow-up questions
            retain the safety context of the conversation.
          </SafetyNotice>
        </aside>
      </div>
    </>
  );
}
