import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PharmacyVerification from "@/features/admin/pages/PharmacyVerification.jsx";
import {
  getAllPharmacies,
  rejectPharmacy,
  verifyPharmacy,
} from "@/features/admin/services/adminService.js";

const sandboxAdmin = {
  user: {
    uid: "sandbox-admin-pk",
    isSandbox: true,
  },
  profile: {
    uid: "sandbox-admin-pk",
    role: "admin",
    isSandbox: true,
    city: "Islamabad",
  },
};

vi.mock("@/features/auth/services/sandboxDemoService.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    getStoredSandboxSession: () => sandboxAdmin,
    getSandboxSession: () => sandboxAdmin,
  };
});

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useOptionalToast: () => ({ showToast: vi.fn() }),
  useToast: () => ({ showToast: vi.fn() }),
}));

describe("Admin Manual Verification for Pharmacies & Distributors", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("verifies a pending DSL distributor and rejects a pharmacy with review notes via adminService", async () => {
    const initial = await getAllPharmacies();
    const pendingDistributor = initial.find(
      (p) => p.role === "distributor" && !p.verified && !p.verificationRejected,
    );
    const pendingPharmacy = initial.find(
      (p) => p.role === "pharmacy" && !p.verified && !p.verificationRejected,
    );

    expect(pendingDistributor).toBeDefined();
    expect(pendingPharmacy).toBeDefined();

    await verifyPharmacy(pendingDistributor.id, "DSL-ISB certificate verified");
    await rejectPharmacy(pendingPharmacy.id, "DRAP renewal pending");

    const updated = await getAllPharmacies();
    const verifiedDist = updated.find((p) => p.id === pendingDistributor.id);
    const rejectedPharm = updated.find((p) => p.id === pendingPharmacy.id);

    expect(verifiedDist.verified).toBe(true);
    expect(verifiedDist.verificationRejected).toBe(false);
    expect(verifiedDist.verificationNote).toBe("DSL-ISB certificate verified");

    expect(rejectedPharm.verified).toBe(false);
    expect(rejectedPharm.verificationRejected).toBe(true);
    expect(rejectedPharm.verificationNote).toBe("DRAP renewal pending");
  });

  it("allows Admin to filter, manually verify a distributor, and reject a pharmacy in PharmacyVerification UI", async () => {
    render(
      <MemoryRouter>
        <PharmacyVerification />
      </MemoryRouter>,
    );

    const roleSelect = await screen.findByLabelText(/Account type/i);
    fireEvent.change(roleSelect, { target: { value: "distributor" } });

    const statusSelect = screen.getByLabelText(/Verification status/i);
    fireEvent.change(statusSelect, { target: { value: "pending" } });

    const verifyButtons = await screen.findAllByRole("button", { name: /^Verify$/i });
    expect(verifyButtons.length).toBeGreaterThan(0);

    fireEvent.click(verifyButtons[0]);

    const dialog = await screen.findByRole("dialog");
    const noteInput = within(dialog).getByLabelText(/Review note/i);
    fireEvent.change(noteInput, {
      target: { value: "Approved after Islamabad DSL inspection" },
    });

    fireEvent.click(within(dialog).getByRole("button", { name: /Verify account/i }));

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    fireEvent.change(statusSelect, { target: { value: "verified" } });
    expect(
      await screen.findByText(/Approved after Islamabad DSL inspection/i),
    ).toBeInTheDocument();

    // Now test rejecting a pending pharmacy
    fireEvent.change(roleSelect, { target: { value: "pharmacy" } });
    fireEvent.change(statusSelect, { target: { value: "pending" } });

    const rejectButtons = await screen.findAllByRole("button", { name: /^Reject$/i });
    expect(rejectButtons.length).toBeGreaterThan(0);

    fireEvent.click(rejectButtons[0]);

    const rejectDialog = await screen.findByRole("dialog");
    const rejectNoteInput = within(rejectDialog).getByLabelText(/Review note/i);
    fireEvent.change(rejectNoteInput, {
      target: { value: "Missing valid DRAP Form-6" },
    });

    fireEvent.click(
      within(rejectDialog).getByRole("button", { name: /Reject account/i }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    fireEvent.change(statusSelect, { target: { value: "rejected" } });
    expect(
      await screen.findByText(/Missing valid DRAP Form-6/i),
    ).toBeInTheDocument();
  });
});
