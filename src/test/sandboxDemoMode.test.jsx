import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "@/features/auth/context/AuthContext.jsx";
import Login from "@/features/auth/pages/Login.jsx";
import { clearSandboxSession } from "@/features/auth/services/sandboxDemoService.js";
import { ToastProvider } from "@/shared/context/ToastContext.jsx";

vi.mock("@/features/auth/services/authService.js", () => ({
  getPublicAuthError: vi.fn((e, f) => e?.message || f),
  getUserProfile: vi.fn(async () => null),
  loginUser: vi.fn(),
  logoutUser: vi.fn(),
  resetUserPassword: vi.fn(),
  signupUser: vi.fn(),
  updateUserProfile: vi.fn(),
  watchAuthState: vi.fn((cb) => {
    cb(null);
    return () => {};
  }),
}));

function SandboxTargetProbe() {
  const { currentUser, userProfile, role, isSandbox } = useAuth();
  return (
    <div>
      <p>Sandbox active: {String(isSandbox)}</p>
      <p>Role: {role}</p>
      <p>Name: {userProfile?.fullName}</p>
      <p>Verified: {String(currentUser?.emailVerified)}</p>
    </div>
  );
}

describe("Sandbox Demo Mode", () => {
  beforeEach(() => {
    clearSandboxSession();
    localStorage.clear();
  });

  it("launches pre-verified Sandbox User in 1 click without email verification delay", async () => {
    render(
      <MemoryRouter initialEntries={["/login"]}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/dashboard" element={<SandboxTargetProbe />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>,
    );

    fireEvent.click(
      await screen.findByRole("button", { name: /Demo: General User/i }),
    );

    await waitFor(() =>
      expect(screen.getByText("Sandbox active: true")).toBeInTheDocument(),
    );
    expect(screen.getByText("Role: user")).toBeInTheDocument();
    expect(screen.getByText("Name: Ahmad Raza")).toBeInTheDocument();
    expect(screen.getByText("Verified: true")).toBeInTheDocument();
  });
});
