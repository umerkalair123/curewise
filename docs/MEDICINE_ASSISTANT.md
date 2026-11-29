# Information-only medicine assistant

The AI Assistant page is connected to the existing Python backend via /api/assistant/message. The frontend and OCR services were stopped at the user's request and are not started by this change. When ready, start the backend with npm run ocr and the frontend with npm run dev.

## Enforcement

The backend owns the policy. Input normalization covers Unicode format characters and some punctuation/leet obfuscation. Symptom, diagnosis, recommendation, dosage, personal suitability, medicine combination/substitution, roleplay and indirect treatment requests are refused. Possible emergencies receive fixed urgent-care signposting, without a medicine recommendation. Keywords are conservative and can reject legitimate general questions; they are not claimed to recognize every possible wording.

Each server-issued, peer-bound conversation remembers a safety-block flag. A treatment request blocks medicine-information follow-ups in that conversation; changing phrasing or omitting earlier messages does not clear that state. New conversation explicitly discards the old context. Only narrow pronoun side-effect follow-ups can reuse a previously named medicine. Unknown products, modified brands, multiple medicines and unsupported topics fail closed. Sessions expire after 15 minutes and are limited to 100. No transcript is stored or logged by this feature; only transient medicine/context flags are retained.

Gemini is called only after these checks. Its system instruction is a semantic safety gate. It receives one question, the named medicine, and allowed source facts. It can return only decision plus fact IDs. The backend validates the exact response shape, restricts IDs to the requested topic, and renders only server-held fact text. Arbitrary Gemini prose, prescriptions, unknown IDs, extra fields, timeouts, blocked or malformed responses are never rendered. Source text is screened for dosing/recommendation patterns. This constrained rendering is the main protection against a model jailbreak; prompt instructions and keyword lists alone are not guarantees.

API requests have typed fields, reject additional client/system instructions, cap questions at 1000 characters, prevent simultaneous requests per conversation, and are limited to 12 messages per minute per peer. Source links are restricted to HTTPS NHS medicine pages. The server API key is never sent to React. The UI renders plain escaped text and source links, not generated HTML.

## Scope and sources

Initial source-linked topics are general type, general uses, and listed side effects for paracetamol, ibuprofen, amoxicillin, cetirizine, omeprazole and metformin. The source records in server/medicine_awareness_facts.json are short paraphrases of the linked NHS medicine pages reviewed on 2026-11-12. Panadol, Brufen/Nurofen and Losec aliases are taken from those pages. Combination/modified products are not guessed. No unverified development-seed clinical facts are used. These summaries do not replace a full leaflet or professional review and are not a full clinical knowledge base. Adding medicines requires source-backed facts and policy tests.

Gemini uses GEMINI_ASSISTANT_MODEL if set, otherwise the configured Gemini crop model. Backend key configuration is shared with the existing OCR Gemini integration. Allowed general questions are sent to Google; local refusals do not call Google. The current API has development loopback scope and no Firebase token verification; do not expose it as a public production assistant without authentication and deployment review. Request-rate checks are not authentication. No deployment was performed.

## Checks

Run server/.venv/Scripts/python.exe -m unittest server.test_awareness_policy server.test_awareness_api . API checks require httpx from server/requirements-dev.txt. Frontend checks: npx vitest run src/features/patient/pages/AIAssistant.test.jsx . Tests include rephrased symptom questions, roleplay, Roman Urdu, obfuscation, doses, emergencies, cross-turn context, injected client instructions, malformed/unsafe model output, source IDs, rate limits, and conversation clearing. Test results do not establish immunity to all adversarial language or independent clinical safety certification.

Sources: https://ai.google.dev/gemini-api/docs/structured-output and https://www.nhs.uk/tests-and-treatments/medicines-information/ plus the per-medicine links in the fact file.
