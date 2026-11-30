import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/features/auth/context/AuthContext.jsx";

const { profileMock } = vi.hoisted(() => ({ profileMock: vi.fn() }));

vi.mock("@/features/auth/services/authService.js", () => ({
  getUserProfile: profileMock,
  loginUser: vi.fn(),
  logoutUser: vi.fn(),
  resendVerificationEmail: vi.fn(),
  resetUserPassword: vi.fn(),
  signupUser: vi.fn(),
  updateUserProfile: vi.fn(),
  watchAuthState: vi.fn((callback) => {
    callback({ uid: "user-1", email: "user@example.com" });
    return () => {};
  }),
}));

function AuthStateProbe() {
  const { currentUser, loading, profileError, userProfile } = useAuth();
  return (
    <div>
      <span>{loading ? "loading" : "ready"}</span>
      <span>{currentUser?.uid || "no-user"}</span>
      <span>{userProfile?.role || "no-profile"}</span>
      <span>{profileError || "no-error"}</span>
    </div>
  );
}

describe("AuthProvider", () => {
  it("finishes session restoration when the profile request fails", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    profileMock.mockRejectedValueOnce(new Error("permission denied"));

    render(
      <AuthProvider>
        <AuthStateProbe />
      </AuthProvider>,
    );

    expect(await screen.findByText("ready")).toBeInTheDocument();
    expect(screen.getByText("user-1")).toBeInTheDocument();
    expect(screen.getByText("no-profile")).toBeInTheDocument();
    expect(
      screen.getByText("Your profile could not be loaded."),
    ).toBeInTheDocument();
    consoleError.mockRestore();
  });
});
