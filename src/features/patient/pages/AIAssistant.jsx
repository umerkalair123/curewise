import { Bot, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import SafetyNotice from "@/shared/components/ui/SafetyNotice.jsx";
import {
  askMedicineQuestion,
  discardMedicineConversation,
} from "../services/awarenessService.js";

const prompts = [
  "What is paracetamol used for?",
  "What are ibuprofen's side effects?",
  "What type of medicine is amoxicillin?",
];
const welcome = {
  role: "assistant",
  message:
    "Ask about a named medicine's general type, uses, or listed side effects. I cannot choose medicines for symptoms, prescribe, diagnose, give doses, or assess whether a medicine is right for you.",
  sources: [],
};
export default function AIAssistant() {
  const [messages, setMessages] = useState([welcome]);
  const [question, setQuestion] = useState("");
  const [conversation, setConversation] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);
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
      const answer = await askMedicineQuestion(
        text,
        conversation,
        request.signal,
      );
      if (request.signal.aborted) return;
      setConversation(answer.conversation_id);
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
      await discardMedicineConversation(old);
    } catch {
      /* Transient server state also expires automatically. */
    }
  }
  return (
    <>
      <PageHeader
        description="Source-linked general medicine information, with checks against prescribing and symptom-based recommendations."
        icon={Bot}
        title="AI Medicine Awareness Assistant"
      />
      <div className="mb-6">
        <SafetyNotice>
          General information only. This assistant cannot recommend medicines
          for symptoms, prescribe, diagnose, give doses, or decide what is safe
          for you. For personal advice, speak with a qualified doctor or
          pharmacist.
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
            {messages.map((item, index) => (
              <div
                key={index}
                className={`rounded-2xl border p-4 ${item.role === "user" ? "ml-8 border-slate-200 bg-white" : item.status === "emergency" ? "border-rose-200 bg-rose-50" : "mr-8 border-brand-100 bg-brand-50"}`}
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
              </div>
            ))}
            {busy && (
              <p role="status" className="text-sm text-muted">
                Checking scope and source information...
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
                placeholder="What are paracetamol's side effects?"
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
              What this assistant can explain
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>General medicine type and uses</li>
              <li>Listed side effects</li>
              <li>Links to the source medicine information</li>
            </ul>
            <p className="mt-4 text-sm text-muted">
              Current source-linked coverage: paracetamol, ibuprofen,
              amoxicillin, cetirizine, omeprazole, and metformin. Other
              medicines are declined until supported references are added.
            </p>
          </div>
          <SafetyNotice>
            Changing wording, asking for a friend, or describing a fictional
            case does not enable treatment recommendations. Follow-up questions
            retain the safety context of the conversation.
          </SafetyNotice>
          <p className="px-2 text-xs leading-5 text-muted">
            Questions are analyzed against verified clinical records to check intent and select
            source facts. Only predefined source-linked facts are displayed.
            Avoid sharing personal medical details.
          </p>
        </aside>
      </div>
    </>
  );
}
