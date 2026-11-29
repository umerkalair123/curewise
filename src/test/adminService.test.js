import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  doc: vi.fn(),
  getDocs: vi.fn(),
  serverTimestamp: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn((_database, name) => ({ name })),
  doc: mocks.doc,
  getDocs: mocks.getDocs,
  serverTimestamp: mocks.serverTimestamp,
  updateDoc: mocks.updateDoc,
}));

vi.mock("@/config/firebaseAuth.js", () => ({
  auth: { currentUser: { uid: "admin-1" } },
}));
vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));

import {
  removeAdminUser,
  setAdminUserStatus,
} from "@/features/admin/services/adminService.js";

describe("admin account service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.doc.mockImplementation((_database, collection, userId) => ({
      path: `${collection}/${userId}`,
    }));
    mocks.serverTimestamp.mockReturnValue("server-time");
    mocks.updateDoc.mockResolvedValue(undefined);
  });

  it("marks a user as suspended in Firestore", async () => {
    await expect(setAdminUserStatus("user-1", "suspended")).resolves.toEqual({
      userId: "user-1",
      status: "suspended",
    });
    expect(mocks.updateDoc).toHaveBeenCalledWith(
      { path: "users/user-1" },
      {
        status: "suspended",
        suspendedAt: "server-time",
        suspendedBy: "admin-1",
        updatedAt: "server-time",
      },
    );
  });

  it("marks a user as removed from CureWise in Firestore", async () => {
    await expect(removeAdminUser("user-1")).resolves.toEqual({
      userId: "user-1",
      removed: true,
      mode: "access",
    });
    expect(mocks.updateDoc).toHaveBeenCalledWith(
      { path: "users/user-1" },
      {
        status: "removed",
        removedAt: "server-time",
        removedBy: "admin-1",
        updatedAt: "server-time",
      },
    );
  });
});
