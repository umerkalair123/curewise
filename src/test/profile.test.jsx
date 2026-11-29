import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Profile from "@/features/patient/pages/Profile.jsx";

const { logoutMock, saveUserProfileMock, showToastMock } = vi.hoisted(() => ({
  logoutMock: vi.fn(),
  saveUserProfileMock: vi.fn(),
  showToastMock: vi.fn(),
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => ({
    currentUser: {
      uid: "user-1",
      displayName: "Malik Arshad Hussain",
      email: "malik@example.com",
    },
    logout: logoutMock,
    saveUserProfile: saveUserProfileMock,
    userProfile: {
      fullName: "Malik Arshad Hussain",
      email: "malik@example.com",
      city: "Lahore",
      role: "user",
    },
  }),
}));

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useToast: () => ({ showToast: showToastMock }),
}));

function renderProfile() {
  return render(
    <MemoryRouter>
      <Profile />
    </MemoryRouter>,
  );
}

describe("Profile", () => {
  beforeEach(() => {
    logoutMock.mockReset();
    saveUserProfileMock.mockReset();
    showToastMock.mockReset();
  });

  it("lets the signed-in user edit and save their profile", async () => {
    saveUserProfileMock.mockResolvedValueOnce({
      fullName: "Malik Hussain",
      city: "Karachi",
    });
    renderProfile();

    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "  Malik   Hussain  " },
    });
    fireEvent.change(screen.getByLabelText("City"), {
      target: { value: " Karachi " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(saveUserProfileMock).toHaveBeenCalledWith({
        fullName: "Malik Hussain",
        city: "Karachi",
      }),
    );
    expect(showToastMock).toHaveBeenCalledWith(
      "Your profile has been updated.",
      "success",
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("rejects an empty full name before saving", () => {
    renderProfile();

    fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: " " },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Save changes" }));

    expect(
      screen.getByText("Enter a full name with at least 2 characters."),
    ).toBeInTheDocument();
    expect(saveUserProfileMock).not.toHaveBeenCalled();
  });
});
