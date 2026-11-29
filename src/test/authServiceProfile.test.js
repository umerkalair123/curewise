import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  authUpdateProfile: vi.fn(),
  doc: vi.fn(),
  getDoc: vi.fn(),
  serverTimestamp: vi.fn(),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock("firebase/auth", () => ({
  createUserWithEmailAndPassword: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  updateProfile: mocks.authUpdateProfile,
}));

vi.mock("firebase/firestore", () => ({
  doc: mocks.doc,
  getDoc: mocks.getDoc,
  serverTimestamp: mocks.serverTimestamp,
  setDoc: mocks.setDoc,
  updateDoc: mocks.updateDoc,
}));

vi.mock("@/config/firebaseAuth.js", () => ({ auth: {} }));
vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));
vi.mock("@/config/firebaseApp.js", () => ({ hasFirebaseConfig: true }));

import { updateUserProfile } from "@/features/auth/services/authService.js";

describe("updateUserProfile", () => {
  const user = {
    uid: "user-1",
    email: "user@example.com",
    displayName: "Old Name",
  };
  const userReference = { path: "users/user-1" };
  const timestamp = { type: "server-timestamp" };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.doc.mockReturnValue(userReference);
    mocks.serverTimestamp.mockReturnValue(timestamp);
    mocks.authUpdateProfile.mockResolvedValue();
    mocks.setDoc.mockResolvedValue();
    mocks.updateDoc.mockResolvedValue();
  });

  it("creates a complete profile when the Auth user has no Firestore document", async () => {
    mocks.getDoc.mockResolvedValue({ exists: () => false });

    const result = await updateUserProfile(user, {
      fullName: "  New   Name ",
      city: " Lahore ",
    });

    expect(mocks.setDoc).toHaveBeenCalledWith(userReference, {
      uid: "user-1",
      email: "user@example.com",
      role: "user",
      status: "active",
      fullName: "New Name",
      city: "Lahore",
      createdAt: timestamp,
      updatedAt: timestamp,
    });
    expect(mocks.updateDoc).not.toHaveBeenCalled();
    expect(mocks.authUpdateProfile).toHaveBeenCalledWith(user, {
      displayName: "New Name",
    });
    expect(result).toMatchObject({
      uid: "user-1",
      role: "user",
      fullName: "New Name",
      city: "Lahore",
    });
  });

  it("updates the existing profile without replacing protected fields", async () => {
    mocks.getDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        uid: "user-1",
        email: "user@example.com",
        role: "admin",
        status: "active",
      }),
    });

    const result = await updateUserProfile(user, {
      fullName: "New Name",
      city: "Karachi",
    });

    expect(mocks.updateDoc).toHaveBeenCalledWith(userReference, {
      fullName: "New Name",
      city: "Karachi",
      updatedAt: timestamp,
    });
    expect(mocks.setDoc).not.toHaveBeenCalled();
    expect(result.role).toBe("admin");
  });
});
