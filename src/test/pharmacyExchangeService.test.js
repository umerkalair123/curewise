import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn().mockResolvedValue({ id: "request-1" }),
  collection: vi.fn((...parts) => parts.slice(1).join("/")),
  doc: vi.fn((...parts) => parts.slice(1).join("/")),
  onSnapshot: vi.fn(() => vi.fn()),
  orderBy: vi.fn(),
  query: vi.fn(() => "query"),
  serverTimestamp: vi.fn(() => "server-time"),
  updateDoc: vi.fn(),
  where: vi.fn(),
}));
vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));

import { addDoc, onSnapshot, updateDoc } from "firebase/firestore";
import {
  closeRequest,
  postRequest,
  subscribeChat,
  subscribeRequests,
} from "@/features/exchange/services/exchangeService.js";

describe("pharmacy exchange service", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["requests", (success, failure) => subscribeRequests(success, failure)],
    [
      "chat",
      (success, failure) => subscribeChat("request-1", success, failure),
    ],
  ])(
    "forwards %s listener failures and returns cleanup",
    (_name, subscribe) => {
      const success = vi.fn();
      const failure = vi.fn();
      const cleanup = subscribe(success, failure);
      const [, receive, reject] = onSnapshot.mock.calls[0];
      receive({ docs: [{ id: "item-1", data: () => ({ text: "hello" }) }] });
      expect(success).toHaveBeenCalledWith([{ id: "item-1", text: "hello" }]);
      const error = { code: "permission-denied" };
      reject(error);
      expect(failure).toHaveBeenCalledWith(error);
      expect(cleanup).toBe(onSnapshot.mock.results[0].value);
    },
  );

  it("publishes the owner and server timestamp required by the rules", async () => {
    const values = {
      medicineName: "Panadol",
      quantity: "10",
      unit: "strips",
      notes: "",
      postedBy: "pharmacy-1",
      pharmacyName: "Test Pharmacy",
      city: "Lahore",
    };
    await postRequest(values);
    expect(addDoc).toHaveBeenCalledWith("pharmacyRequests", {
      ...values,
      status: "open",
      createdAt: "server-time",
    });
  });

  it("closes a request without changing its other fields", async () => {
    await closeRequest("request-1");
    expect(updateDoc).toHaveBeenCalledWith("pharmacyRequests/request-1", {
      status: "closed",
    });
  });
});
