import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import VerifyEmail from "@/features/auth/pages/VerifyEmail.jsx";

const { authState, mockResendVerificationEmail } = vi.hoisted(() => ({
  authState: {
    currentUser: {
      email: "test@example.com",
      emailVerified: false,
      reload: vi.fn(),
    },
    loading: false,
    logout: vi.fn(),
  },
  mockResendVerificationEmail: vi.fn(),
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => authState,
}));

vi.mock("@/features/auth/services/authService.js", () => ({
  resendVerificationEmail: () => mockResendVerificationEmail(),
  getPublicAuthError: vi.fn((err, fallback) => fallback),
}));

const mockNavigate = vi.fn();
vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual("react-router-dom");
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

function renderPage() {
  return render(
    <MemoryRouter>
      <VerifyEmail />
    </MemoryRouter>,
  );
}

describe("VerifyEmail page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.currentUser = {
      email: "test@example.com",
      emailVerified: false,
      reload: vi.fn().mockResolvedValue(undefined),
    };
    authState.loading = false;
  });

  it("renders user email and verification prompt", () => {
    renderPage();
    expect(screen.getByText("Verify your email")).toBeInTheDocument();
    expect(screen.getByText("test@example.com")).toBeInTheDocument();
  });

  it("calls resendVerificationEmail when clicking Resend button", async () => {
    mockResendVerificationEmail.mockResolvedValueOnce();
    renderPage();

    const resendBtn = screen.getByRole("button", {
      name: /resend verification email/i,
    });
    fireEvent.click(resendBtn);

    await waitFor(() => {
      expect(mockResendVerificationEmail).toHaveBeenCalled();
      expect(
        screen.getByText(/verification email sent! check your inbox/i),
      ).toBeInTheDocument();
    });
  });

  it("reloads user and navigates to dashboard when email is verified", async () => {
    authState.currentUser.reload = vi.fn().mockImplementation(async () => {
      authState.currentUser.emailVerified = true;
    });

    renderPage();
    const checkBtn = screen.getByRole("button", {
      name: /i've verified/i,
    });
    fireEvent.click(checkBtn);

    await waitFor(() => {
      expect(authState.currentUser.reload).toHaveBeenCalled();
      expect(mockNavigate).toHaveBeenCalledWith("/dashboard", { replace: true });
    });
  });

  it("shows an error message if email is still not verified", async () => {
    renderPage();
    const checkBtn = screen.getByRole("button", {
      name: /i've verified/i,
    });
    fireEvent.click(checkBtn);

    await waitFor(() => {
      expect(authState.currentUser.reload).toHaveBeenCalled();
      expect(
        screen.getByText(/email not verified yet/i),
      ).toBeInTheDocument();
    });
  });
});
