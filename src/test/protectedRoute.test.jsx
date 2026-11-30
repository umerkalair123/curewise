import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ProtectedRoute from "@/app/ProtectedRoute.jsx";

const { authState } = vi.hoisted(() => ({
  authState: { currentUser: null, loading: false, role: null },
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => authState,
}));

function LoginDestination() {
  const location = useLocation();
  return <p>Login destination: {location.state?.from?.pathname || "none"}</p>;
}

function renderGuard(allowedRoles = []) {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      initialEntries={["/private"]}
    >
      <Routes>
        <Route element={<ProtectedRoute allowedRoles={allowedRoles} />}>
          <Route path="/private" element={<p>Protected content</p>} />
        </Route>
        <Route path="/login" element={<LoginDestination />} />
        <Route path="/access-denied" element={<p>Access denied</p>} />
        <Route path="/verify-email" element={<p>Verify email</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ProtectedRoute", () => {
  beforeEach(() => {
    Object.assign(authState, {
      currentUser: null,
      loading: false,
      role: null,
      userProfile: null,
    });
  });

  it("preserves the attempted route for unauthenticated users", () => {
    renderGuard();
    expect(screen.getByText("Login destination: /private")).toBeInTheDocument();
  });

  it("redirects an unverified user to verify-email", () => {
    Object.assign(authState, {
      currentUser: { uid: "user-1", emailVerified: false },
      role: "user",
    });
    renderGuard();
    expect(screen.getByText("Verify email")).toBeInTheDocument();
  });

  it("blocks a signed-in user without an allowed role", () => {
    Object.assign(authState, {
      currentUser: { uid: "user-1", emailVerified: true },
      role: "user",
    });
    renderGuard(["admin"]);
    expect(screen.getByText("Access denied")).toBeInTheDocument();
  });

  it("renders protected content for an allowed role", () => {
    Object.assign(authState, {
      currentUser: { uid: "admin-1", emailVerified: true },
      role: "admin",
    });
    renderGuard(["admin"]);
    expect(screen.getByText("Protected content")).toBeInTheDocument();
  });

  it("blocks a suspended signed-in user", () => {
    Object.assign(authState, {
      currentUser: { uid: "user-1", emailVerified: true },
      role: "user",
      userProfile: { status: "suspended" },
    });
    renderGuard();
    expect(screen.getByText("Access denied")).toBeInTheDocument();
  });

  it("blocks a removed signed-in user", () => {
    Object.assign(authState, {
      currentUser: { uid: "user-1", emailVerified: true },
      role: "user",
      userProfile: { status: "removed" },
    });
    renderGuard();
    expect(screen.getByText("Access denied")).toBeInTheDocument();
  });

  it("waits for authentication restoration", () => {
    authState.loading = true;
    renderGuard();
    expect(screen.getByText("Restoring session")).toBeInTheDocument();
  });
});
