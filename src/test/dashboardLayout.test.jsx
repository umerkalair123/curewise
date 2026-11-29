import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import DashboardLayout from "@/shared/components/layout/DashboardLayout.jsx";

const { logoutMock, showToastMock } = vi.hoisted(() => ({
  logoutMock: vi.fn(),
  showToastMock: vi.fn(),
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => ({ logout: logoutMock }),
}));

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useToast: () => ({ showToast: showToastMock }),
}));

function renderLayout() {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      initialEntries={["/dashboard"]}
    >
      <Routes>
        <Route
          element={
            <DashboardLayout
              ariaLabel="User navigation"
              footer="User workspace"
              homePath="/dashboard"
              menuTitle="User menu"
              navigation={[]}
              sectionTitle="Main"
            />
          }
        >
          <Route path="/dashboard" element={<p>Dashboard content</p>} />
        </Route>
        <Route path="/login" element={<p>Login screen</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("DashboardLayout", () => {
  beforeEach(() => {
    logoutMock.mockReset();
    showToastMock.mockReset();
  });

  it("logs out and redirects to the login screen", async () => {
    logoutMock.mockResolvedValueOnce();
    renderLayout();

    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() => expect(logoutMock).toHaveBeenCalledOnce());
    expect(await screen.findByText("Login screen")).toBeInTheDocument();
  });

  it("keeps the session screen visible and reports logout failures", async () => {
    logoutMock.mockRejectedValueOnce(new Error("network unavailable"));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    renderLayout();

    fireEvent.click(screen.getByRole("button", { name: "Log out" }));

    await waitFor(() =>
      expect(showToastMock).toHaveBeenCalledWith(
        "You could not be logged out. Please try again.",
        "error",
      ),
    );
    expect(screen.getByText("Dashboard content")).toBeInTheDocument();
    consoleError.mockRestore();
  });
});
