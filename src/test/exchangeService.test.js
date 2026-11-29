import { beforeEach, describe, expect, it, vi } from "vitest";

const firestoreMocks = vi.hoisted(() => ({
  deleteDoc: vi.fn(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  addDoc: vi.fn(),
  collection: vi.fn((_database, name) => ({ name })),
  deleteDoc: firestoreMocks.deleteDoc,
  doc: vi.fn((...parts) =>
    parts.length === 1 ? { id: "generated-listing-id" } : { id: parts.at(-1) },
  ),
  getDoc: firestoreMocks.getDoc,
  getDocs: firestoreMocks.getDocs,
  limit: vi.fn(),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  serverTimestamp: vi.fn(() => "server-time"),
  setDoc: firestoreMocks.setDoc,
  updateDoc: firestoreMocks.updateDoc,
  where: vi.fn(),
}));

vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));
vi.mock("@/features/marketplace/services/storageService.js", () => ({
  deleteMarketplaceImage: vi.fn(),
  uploadMarketplaceImage: vi.fn(),
}));

import {
  createMarketplaceListing,
  deleteMarketplaceListing,
  findMedicineOfferMatches,
  findMedicineRequestMatches,
  marketplaceListingData,
  updateListingStatus,
  updateMarketplaceListing,
} from "@/features/marketplace/services/marketplaceService.js";
import { reportExchangeListing } from "@/features/marketplace/services/exchangeService.js";

const offer = {
  postCategory: "medicine_offer",
  itemName: "Brufen 400mg",
  quantity: "20",
  expiryDate: "2030-12-31",
  condition: "sealed",
  offerType: "free",
  price: "",
  location: "Lahore",
  note: "Box is in good condition.",
};

describe("marketplace Firestore service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firestoreMocks.getDocs.mockResolvedValue({ docs: [] });
  });

  it.each(["sealed", "opened_partially_used"])(
    "publishes a %s medicine without requiring Storage",
    async (condition) => {
      await createMarketplaceListing({
        values: { ...offer, condition },
        file: null,
        ownerId: "owner-1",
      });

      expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
        expect.objectContaining({ id: "generated-listing-id" }),
        expect.objectContaining({
          postCategory: "medicine_offer",
          condition,
          imagePath: "",
          imageUrl: "",
          ownerId: "owner-1",
          status: "active",
        }),
      );
    },
  );

  it.each([
    ["free", "", null],
    ["exchange", "", null],
    ["sell", "550", 550],
  ])(
    "maps a medicine %s offer without exchange fields",
    (offerType, price, storedPrice) => {
      expect(
        marketplaceListingData({ ...offer, offerType, price }, "owner-1"),
      ).toMatchObject({
        offerType,
        price: storedPrice,
        rentPrice: null,
        rentPeriod: "",
      });
    },
  );

  it("maps a medicine request without offer-only fields", () => {
    expect(
      marketplaceListingData(
        {
          postCategory: "medicine_request",
          itemName: "Dolo",
          quantity: "10",
          neededByDate: "2030-01-01",
          location: "Islamabad",
          note: "",
        },
        "owner-2",
      ),
    ).toMatchObject({
      postCategory: "medicine_request",
      offerType: "",
      condition: "",
      expiryDate: null,
      price: null,
    });
  });

  it("maps an equipment rental", () => {
    expect(
      marketplaceListingData(
        {
          postCategory: "equipment",
          itemName: "Wheelchair",
          quantity: "",
          equipmentCategory: "wheelchair",
          condition: "good",
          offerType: "rent",
          rentPrice: "800",
          rentPeriod: "week",
          location: "Lahore",
          note: "",
        },
        "owner-1",
      ),
    ).toMatchObject({
      postCategory: "equipment",
      quantity: null,
      rentPrice: 800,
      rentPeriod: "week",
      price: null,
    });
  });

  it("edits an existing listing and preserves ownership", async () => {
    await updateMarketplaceListing({
      listing: {
        id: "listing-1",
        ownerId: "owner-1",
        postCategory: "medicine_offer",
        status: "active",
        imagePath: "",
      },
      values: { ...offer, itemName: "Calpol" },
      file: null,
    });

    expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: "listing-1" }),
      expect.objectContaining({
        itemName: "Calpol",
        normalizedItemName: "calpol",
        ownerId: "owner-1",
      }),
    );
  });

  it.each(["paused", "active", "reserved", "completed"])(
    "marks a listing %s",
    async (status) => {
      await updateListingStatus(
        { id: "listing-1", ownerId: "owner-1", itemName: "Calpol" },
        status,
      );
      expect(firestoreMocks.updateDoc).toHaveBeenCalledWith(
        expect.objectContaining({ id: "listing-1" }),
        expect.objectContaining({ status }),
      );
    },
  );

  it("deletes a text-only listing", async () => {
    await deleteMarketplaceListing({ id: "listing-1", imagePath: "" });
    expect(firestoreMocks.deleteDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: "listing-1" }),
    );
  });

  it("matches a request only with another user's active medicine offers", async () => {
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => false });
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [
        {
          id: "own-offer",
          data: () => ({
            ownerId: "owner-1",
            postCategory: "medicine_offer",
            normalizedItemName: "calpol",
            status: "active",
            expiryDate: "2030-12-31",
          }),
        },
        {
          id: "other-offer",
          data: () => ({
            ownerId: "owner-2",
            postCategory: "medicine_offer",
            normalizedItemName: "calpol",
            status: "active",
            expiryDate: "2030-12-31",
          }),
        },
      ],
    });

    const matches = await findMedicineOfferMatches({
      id: "request-1",
      ownerId: "owner-1",
      normalizedItemName: "calpol",
      normalizedLocation: "lahore",
    });

    expect(matches.map((match) => match.id)).toEqual(["other-offer"]);
  });

  it("matches an offer only with another user's medicine requests", async () => {
    firestoreMocks.getDoc.mockResolvedValue({ exists: () => false });
    firestoreMocks.getDocs.mockResolvedValue({
      docs: [
        {
          id: "own-request",
          data: () => ({
            ownerId: "owner-1",
            postCategory: "medicine_request",
            normalizedItemName: "dolo",
            status: "active",
          }),
        },
        {
          id: "other-request",
          data: () => ({
            ownerId: "owner-2",
            postCategory: "medicine_request",
            normalizedItemName: "dolo",
            status: "active",
          }),
        },
      ],
    });

    const matches = await findMedicineRequestMatches({
      id: "offer-1",
      ownerId: "owner-1",
      normalizedItemName: "dolo",
    });

    expect(matches.map((match) => match.id)).toEqual(["other-request"]);
  });
});

describe("marketplace report service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("submits a private report without reading the protected report collection", async () => {
    await reportExchangeListing({
      listing: { id: "listing-1", ownerId: "owner-1" },
      reporterId: "reporter-1",
      reason: "suspicious_item",
      details: "The packaging looks suspicious.",
    });

    expect(firestoreMocks.getDoc).not.toHaveBeenCalled();
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      expect.objectContaining({ id: "listing-1_reporter-1" }),
      expect.objectContaining({
        listingId: "listing-1",
        listingOwnerId: "owner-1",
        reporterId: "reporter-1",
        reason: "suspicious_item",
        status: "open",
      }),
    );
  });

  it("does not allow an owner to report their own listing", async () => {
    await expect(
      reportExchangeListing({
        listing: { id: "listing-1", ownerId: "owner-1" },
        reporterId: "owner-1",
        reason: "other",
        details: "",
      }),
    ).rejects.toThrow("You cannot report your own listing.");

    expect(firestoreMocks.setDoc).not.toHaveBeenCalled();
  });
});
