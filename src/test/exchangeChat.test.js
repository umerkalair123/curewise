import { beforeEach, describe, expect, it, vi } from "vitest";

const databaseMocks = vi.hoisted(() => ({
  get: vi.fn(),
  ref: vi.fn((_database, path = "") => ({ path })),
  set: vi.fn(),
  update: vi.fn(),
}));

vi.mock("firebase/database", () => ({
  get: databaseMocks.get,
  onValue: vi.fn(),
  push: vi.fn(),
  ref: databaseMocks.ref,
  serverTimestamp: vi.fn(() => 12345),
  set: databaseMocks.set,
  update: databaseMocks.update,
}));

vi.mock("@/config/firebaseRealtime.js", () => ({ realtimeDb: {} }));
vi.mock("@/features/marketplace/services/notificationService.js", () => ({
  createMarketplaceNotification: vi.fn(async () => undefined),
}));

import {
  getConversationId,
  openMarketplaceConversation,
} from "@/features/marketplace/services/chatService.js";

describe("exchange direct chat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    databaseMocks.get.mockResolvedValue({ exists: () => false });
  });

  it("creates one listing-linked conversation for the two users", async () => {
    const conversationId = await openMarketplaceConversation({
      currentUser: { uid: "user-2", displayName: "Current user" },
      currentProfile: { fullName: "Malik" },
      otherUserId: "user-1",
      otherUser: { displayName: "Listing owner" },
      context: {
        id: "listing-1",
        type: "medicine_offer",
        title: "Brufen 400mg",
        image: "",
        offerType: "free",
        ownerId: "user-1",
        interestedUserId: "user-2",
      },
    });

    expect(conversationId).toBe(
      getConversationId("user-1", "user-2", "listing-1"),
    );
    expect(databaseMocks.set).toHaveBeenCalledWith(
      expect.objectContaining({
        path: `marketplaceConversations/${conversationId}`,
      }),
      expect.objectContaining({
        context: expect.objectContaining({
          id: "listing-1",
          offerType: "free",
          ownerId: "user-1",
          interestedUserId: "user-2",
          path: "/marketplace/listing/listing-1",
        }),
        participants: { "user-1": true, "user-2": true },
      }),
    );
    expect(databaseMocks.update).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        [`userConversations/user-1/${conversationId}`]: expect.any(Object),
        [`userConversations/user-2/${conversationId}`]: expect.any(Object),
      }),
    );
  });

  it("does not duplicate an existing conversation", async () => {
    databaseMocks.get.mockResolvedValue({ exists: () => true });
    await openMarketplaceConversation({
      currentUser: { uid: "user-1" },
      otherUserId: "user-2",
      context: { id: "listing-1", type: "medicine_offer", title: "Calpol" },
    });

    expect(databaseMocks.set).not.toHaveBeenCalled();
    expect(databaseMocks.update).not.toHaveBeenCalled();
  });
});
