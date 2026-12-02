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
  formulasMatch,
  postRequest,
  submitDistributorOffer,
  subscribeChat,
  subscribeRequests,
} from "@/features/exchange/services/exchangeService.js";

describe("pharmacy & distributor exchange service", () => {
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

  it("publishes generic formula, owner, and server timestamp on request creation", async () => {
    const values = {
      medicineName: "Augmentin 625mg",
      genericFormula: "Amoxicillin + Clavulanic Acid",
      quantity: "10",
      unit: "boxes",
      notes: "",
      postedBy: "pharmacy-1",
      pharmacyName: "Test Pharmacy",
      city: "Lahore",
    };
    await postRequest(values);
    expect(addDoc).toHaveBeenCalledWith("pharmacyRequests", {
      ...values,
      normalizedFormula: "amoxicillin clavulanic acid",
      urgency: "normal",
      status: "open",
      createdAt: "server-time",
    });
  });

  it("rejects non-numeric or zero quantities before writing a request", async () => {
    const base = {
      medicineName: "Augmentin 625mg",
      genericFormula: "Amoxicillin + Clavulanic Acid",
      unit: "boxes",
      postedBy: "pharmacy-1",
      pharmacyName: "Test Pharmacy",
      city: "Islamabad",
    };
    addDoc.mockClear();
    for (const quantity of ["abc", "0", "-3", "2.5", ""]) {
      await expect(postRequest({ ...base, quantity })).rejects.toThrow(
        /whole-number quantity/,
      );
    }
    expect(addDoc).not.toHaveBeenCalled();
  });

  it("matches identical and salt-equivalent generic formulas while rejecting unrelated salts", () => {
    expect(formulasMatch("Paracetamol 500mg", "Paracetamol")).toBe(true);
    expect(
      formulasMatch(
        "Amoxicillin + Clavulanic Acid",
        "Amoxicillin / Clavulanic Acid 625mg",
      ),
    ).toBe(true);
    expect(formulasMatch("Paracetamol 500mg", "Ibuprofen 400mg")).toBe(false);
  });

  it("never treats a single ingredient or a different strength as the same formula", () => {
    expect(formulasMatch("Amoxicillin", "Amoxicillin + Clavulanic Acid")).toBe(false);
    expect(formulasMatch("Salbutamol 100mcg", "Salbutamol 200mcg")).toBe(false);
    expect(formulasMatch("Salbutamol 100 mcg", "Salbutamol 100mcg")).toBe(true);
    expect(
      formulasMatch(
        "Human Insulin Isophane 70% + Regular 30% 100IU/ml",
        "Human Insulin Isophane 70% + Regular 30%",
      ),
    ).toBe(true);
  });

  it("allows distributor offers only when generic formula matches", async () => {
    await expect(
      submitDistributorOffer("req-1", {
        offeredMedicineName: "Brufen 400mg",
        genericFormula: "Ibuprofen 400mg",
        requestGenericFormula: "Paracetamol 500mg",
        availableQuantity: "15",
        unit: "boxes",
        pricePerUnit: "45",
        distributorId: "dist-1",
        distributorName: "Premier Distributors",
        dslLicenseNumber: "DSL-LHR-07-111",
      }),
    ).rejects.toThrow(/must match the requested formula/i);

    await submitDistributorOffer("req-1", {
      offeredMedicineName: "Disprol 500mg",
      genericFormula: "Paracetamol 500mg",
      requestGenericFormula: "Paracetamol 500mg",
      availableQuantity: "15",
      unit: "boxes",
      pricePerUnit: "25",
      distributorId: "dist-1",
      distributorName: "Premier Distributors",
      dslLicenseNumber: "DSL-LHR-07-111",
      city: "Lahore",
    });

    expect(addDoc).toHaveBeenCalledWith(
      "pharmacyRequests/req-1/offers",
      expect.objectContaining({
        offeredMedicineName: "Disprol 500mg",
        genericFormula: "Paracetamol 500mg",
        dslLicenseNumber: "DSL-LHR-07-111",
        status: "pending",
      }),
    );
  });

  it("closes a request without changing its other fields", async () => {
    await closeRequest("request-1");
    expect(updateDoc).toHaveBeenCalledWith("pharmacyRequests/request-1", {
      status: "closed",
    });
  });
});
