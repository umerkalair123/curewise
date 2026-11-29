import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UserManagement from "@/features/admin/pages/UserManagement.jsx";

const mocks = vi.hoisted(() => ({
  getAdminUsers: vi.fn(),
  removeAdminUser: vi.fn(),
  setAdminUserStatus: vi.fn(),
  showToast: vi.fn(),
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => ({ currentUser: { uid: "admin-1" } }),
}));

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useToast: () => ({ showToast: mocks.showToast }),
}));

vi.mock("@/features/admin/services/adminService.js", () => ({
  getAdminUsers: mocks.getAdminUsers,
  removeAdminUser: mocks.removeAdminUser,
  setAdminUserStatus: mocks.setAdminUserStatus,
}));

const users = [
  {
    id: "user-1",
    fullName: "Regular User",
    email: "user@example.com",
    role: "user",
    status: "active",
  },
  {
    id: "user-2",
    fullName: "Suspended User",
    email: "suspended@example.com",
    role: "user",
    status: "suspended",
  },
  {
    id: "admin-1",
    fullName: "Current Admin",
    email: "admin@example.com",
    role: "admin",
    status: "active",
  },
];

describe("UserManagement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getAdminUsers.mockResolvedValue(users);
    mocks.removeAdminUser.mockResolvedValue({ removed: true });
    mocks.setAdminUserStatus.mockResolvedValue({ status: "suspended" });
  });

  it("suspends a regular user after confirmation", async () => {
    render(<UserManagement />);

    fireEvent.click(await screen.findByRole("button", { name: "Suspend" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Suspend user" }));

    await waitFor(() =>
      expect(mocks.setAdminUserStatus).toHaveBeenCalledWith(
        "user-1",
        "suspended",
      ),
    );
    expect(mocks.showToast).toHaveBeenCalledWith(
      "User account suspended.",
      "success",
    );
  });

  it("removes a regular user's CureWise access after confirmation", async () => {
    render(<UserManagement />);

    const removeButtons = await screen.findAllByRole("button", {
      name: "Remove access",
    });
    fireEvent.click(removeButtons[0]);
    fireEvent.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "Remove access",
      }),
    );

    await waitFor(() =>
      expect(mocks.removeAdminUser).toHaveBeenCalledWith("user-1"),
    );
    expect(screen.queryByText("Regular User")).not.toBeInTheDocument();
    expect(mocks.showToast).toHaveBeenCalledWith(
      "User access removed from CureWise.",
      "success",
    );
  });

  it("protects administrator accounts from management actions", async () => {
    render(<UserManagement />);

    expect(await screen.findByText("Current Admin")).toBeInTheDocument();
    expect(screen.getByText("Protected account")).toBeInTheDocument();
  });
});
