import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { askMedicineQuestion } from "./awarenessService.js";
beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});
function reply(overrides = {}) {
  return {
    status: "information",
    message: "Source fact",
    conversation_id: "safe-session",
    sources: [
      {
        title: "NHS",
        url: "https://www.nhs.uk/medicines/paracetamol-for-adults/",
      },
    ],
    ...overrides,
  };
}
it("sends only the question and conversation, without client system instructions", async () => {
  fetch.mockResolvedValue({ ok: true, json: async () => reply() });
  await askMedicineQuestion("What is paracetamol?", null);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({
    question: "What is paracetamol?",
    conversation_id: null,
  });
});
it("rejects untrusted source links", async () => {
  fetch.mockResolvedValue({
    ok: true,
    json: async () =>
      reply({ sources: [{ title: "fake", url: "javascript:alert(1)" }] }),
  });
  await expect(
    askMedicineQuestion("What is paracetamol?", null),
  ).rejects.toThrow("unsupported source link");
});
it("rejects an unrecognized response status", async () => {
  fetch.mockResolvedValue({
    ok: true,
    json: async () => reply({ status: "prescription" }),
  });
  await expect(
    askMedicineQuestion("What is paracetamol?", null),
  ).rejects.toThrow("invalid response");
});
it("preserves cancellation without inventing a medical response", async () => {
  fetch.mockRejectedValue(new DOMException("Aborted", "AbortError"));
  await expect(
    askMedicineQuestion("What is paracetamol?", null),
  ).rejects.toMatchObject({ name: "AbortError" });
});

it("explains a stopped backend instead of reporting a safety refusal", async () => {
  fetch.mockResolvedValue({
    ok: false,
    status: 500,
    headers: new Headers({ "content-type": "text/plain" }),
    json: async () => {
      throw new Error("Proxy error");
    },
  });
  await expect(
    askMedicineQuestion("What is paracetamol?", null),
  ).rejects.toThrow("npm run ocr");
});
