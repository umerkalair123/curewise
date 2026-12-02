import { beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => ({
  createUserWithEmailAndPassword: vi.fn(),
  deleteUser: vi.fn(),
  onAuthStateChanged: vi.fn(),
  sendEmailVerification: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: vi.fn(),
  signOut: vi.fn(),
  updateProfile: vi.fn(),
}));

const firestoreMocks = vi.hoisted(() => ({
  doc: vi.fn((_db, col, id) => `${col}/${id}`),
  getDoc: vi.fn(),
  serverTimestamp: vi.fn(() => "server-time"),
  setDoc: vi.fn(),
  updateDoc: vi.fn(),
}));

vi.mock("firebase/auth", () => authMocks);
vi.mock("firebase/firestore", () => firestoreMocks);
vi.mock("@/config/firebaseApp.js", () => ({ hasFirebaseConfig: true }));
vi.mock("@/config/firebaseAuth.js", () => ({ auth: {} }));
vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));

import { signupUser } from "@/features/auth/services/authService.js";

describe("signupUser orphan recovery & cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.deleteUser.mockResolvedValue();
    authMocks.signOut.mockResolvedValue();
    authMocks.updateProfile.mockResolvedValue();
    authMocks.sendEmailVerification.mockResolvedValue();
  });

  it("deletes freshly created Auth user if Firestore profile write fails", async () => {
    const fakeUser = { uid: "u-new", emailVerified: false };
    authMocks.createUserWithEmailAndPassword.mockResolvedValueOnce({
      user: fakeUser,
    });
    const permError = Object.assign(new Error("Missing permissions"), {
      code: "permission-denied",
    });
    firestoreMocks.setDoc.mockRejectedValueOnce(permError);

    await expect(
      signupUser({
        fullName: "Arshad",
        email: "arshad1@gmail.com",
        password: "Password123",
        city: "Islamabad",
        role: "distributor",
        distributorName: "M&P",
        dslLicenseNumber: "DSL-LHR-07-2024",
        termsAccepted: true,
      }),
    ).rejects.toThrow("Missing permissions");

    expect(authMocks.deleteUser).toHaveBeenCalledWith(fakeUser);
  });

  it("recovers an orphaned Auth user (email-already-in-use with missing Firestore doc) and writes Distributor profile", async () => {
    const inUseErr = Object.assign(new Error("Email in use"), {
      code: "auth/email-already-in-use",
    });
    authMocks.createUserWithEmailAndPassword.mockRejectedValueOnce(inUseErr);

    const orphanUser = { uid: "u-orphan", emailVerified: false };
    authMocks.signInWithEmailAndPassword.mockResolvedValueOnce({
      user: orphanUser,
    });
    firestoreMocks.getDoc.mockResolvedValueOnce({ exists: () => false });
    firestoreMocks.setDoc.mockResolvedValueOnce();

    const result = await signupUser({
      fullName: "Arshad",
      email: "arshad1@gmail.com",
      password: "Password123",
      city: "Islamabad",
      role: "distributor",
      distributorName: "M&P",
      dslLicenseNumber: "DSL-LHR-07-2024",
      termsAccepted: true,
    });

    expect(result).toBe(orphanUser);
    expect(firestoreMocks.setDoc).toHaveBeenCalledWith(
      "users/u-orphan",
      expect.objectContaining({
        uid: "u-orphan",
        role: "distributor",
        status: "pending",
        verified: false,
        distributorName: "M&P",
        dslLicenseNumber: "DSL-LHR-07-2024",
      }),
    );
    expect(authMocks.sendEmailVerification).toHaveBeenCalledWith(orphanUser);
  });
});
