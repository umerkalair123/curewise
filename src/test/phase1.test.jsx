import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import Home from "@/features/home/pages/Home.jsx";
import Signup from "@/features/auth/pages/Signup.jsx";
import { AuthProvider } from "@/features/auth/context/AuthContext.jsx";
import { ToastProvider } from "@/shared/context/ToastContext.jsx";

const { brufenSuggestion } = vi.hoisted(() => ({
  brufenSuggestion: {
    id: "dataset_3",
    name: "brufen 400 tablet",
    dosageForm: "Tablet",
  },
}));

function renderWithProviders(ui) {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
    >
      <ToastProvider>
        <AuthProvider>{ui}</AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  );
}

vi.mock("@/features/auth/services/authService.js", () => ({
  getPublicAuthError: vi.fn((error, fallback) => error?.message || fallback),
  getUserProfile: vi.fn(async () => null),
  loginUser: vi.fn(),
  logoutUser: vi.fn(),
  resendVerificationEmail: vi.fn(),
  resetUserPassword: vi.fn(),
  signupUser: vi.fn(),
  watchAuthState: vi.fn((callback) => {
    callback(null);
    return () => {};
  }),
}));

vi.mock("@/features/medicines/services/medicineRepository.js", () => ({
  getMedicineSuggestions: vi.fn(async (query) =>
    query.toLowerCase().startsWith("br") ? [brufenSuggestion] : [],
  ),
  searchMedicines: vi.fn(async () => []),
  searchMedicinesPage: vi.fn(async () => ({
    medicines: [],
    cursor: null,
    hasMore: false,
  })),
}));

describe("application foundation", () => {
  it("keeps the public home search empty and disabled initially", () => {
    renderWithProviders(<Home />);

    expect(
      screen.getByPlaceholderText(
        /search by brand, generic name or ingredient/i,
      ),
    ).toHaveValue("");
    expect(screen.getByRole("button", { name: /^search$/i })).toBeDisabled();
  });

  it("shows autocomplete suggestions only after two characters", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Home />);

    const input = screen.getByPlaceholderText(
      /search by brand, generic name or ingredient/i,
    );
    await user.type(input, "b");
    expect(
      screen.queryByRole("button", { name: /brufen/i }),
    ).not.toBeInTheDocument();

    await user.type(input, "r");
    expect(
      await screen.findByRole("button", { name: /brufen 400 tablet/i }),
    ).toBeInTheDocument();
  });

  it("does not show a role selector on signup", () => {
    renderWithProviders(<Signup />);

    expect(screen.queryByLabelText(/^role$/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText(/full name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^city$/i)).toBeInTheDocument();
  });
});
