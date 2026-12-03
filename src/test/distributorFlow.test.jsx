import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import Signup from "@/features/auth/pages/Signup.jsx";
import DistributorRequestsPage from "@/features/exchange/pages/DistributorRequestsPage.jsx";

const mocks = vi.hoisted(() => ({
  signup: vi.fn(),
  showToast: vi.fn(),
  authUserProfile: {
    uid: "dist-1",
    role: "distributor",
    status: "active",
    distributorName: "Premier Pharma Distributors",
    dslLicenseNumber: "DSL-LHR-07-999",
    city: "Lahore",
  },
  subscribeRequests: vi.fn((cb) => {
    cb([
      {
        id: "req-101",
        medicineName: "Panadol 500mg",
        genericFormula: "Paracetamol 500mg",
        quantity: "25",
        unit: "boxes",
        pharmacyName: "Al-Shifa Pharmacy",
        city: "Lahore",
        status: "open",
      },
    ]);
    return () => {};
  }),
  subscribeMyPharmacyRequests: vi.fn((_uid, cb) => {
    cb([]);
    return () => {};
  }),
  subscribeOffers: vi.fn((_id, cb) => {
    cb([]);
    return () => {};
  }),
  subscribeChat: vi.fn((_id, cb) => {
    cb([]);
    return () => {};
  }),
  submitDistributorOffer: vi.fn().mockResolvedValue(),
  sendMessage: vi.fn().mockResolvedValue(),
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => ({
    signup: mocks.signup,
    userProfile: mocks.authUserProfile,
  }),
}));

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useToast: () => ({ showToast: mocks.showToast }),
  useOptionalToast: () => ({ showToast: mocks.showToast }),
}));

vi.mock("@/features/exchange/services/exchangeService.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    subscribeRequests: mocks.subscribeRequests,
    subscribeMyPharmacyRequests: mocks.subscribeMyPharmacyRequests,
    subscribeOffers: mocks.subscribeOffers,
    subscribeChat: mocks.subscribeChat,
    submitDistributorOffer: mocks.submitDistributorOffer,
    sendMessage: mocks.sendMessage,
  };
});

describe("Distributor DSL Signup & Generic-Formula Offer Workflow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authUserProfile = {
      uid: "dist-1",
      role: "distributor",
      status: "active",
      distributorName: "Premier Pharma Distributors",
      dslLicenseNumber: "DSL-LHR-07-999",
      city: "Lahore",
    };
  });

  it("shows Distributor account option on Signup and asks for DSL license number", () => {
    render(
      <MemoryRouter
        future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      >
        <Signup />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: /distributor/i }));
    expect(
      screen.getByLabelText(/distributor \/ company name/i),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(/dsl license number \(drug sale license\)/i),
    ).toBeInTheDocument();
  });

  it("shows pharmacy requests with generic formula to verified Distributors and lets them send matching offers", async () => {
    render(<DistributorRequestsPage />);

    expect(mocks.subscribeRequests).toHaveBeenCalled();
    expect(mocks.subscribeMyPharmacyRequests).not.toHaveBeenCalled();

    expect(screen.getAllByText(/Panadol 500mg/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Paracetamol 500mg/i).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole("button", { name: /send formula offer/i }));

    fireEvent.change(
      screen.getByLabelText(/offered medicine \/ brand name/i),
      { target: { value: "Disprol 500mg" } },
    );
    fireEvent.change(screen.getByLabelText(/unit price \(pkr\)/i), {
      target: { value: "24" },
    });

    fireEvent.click(screen.getByRole("button", { name: /^send offer$/i }));

    await waitFor(() => {
      expect(mocks.submitDistributorOffer).toHaveBeenCalledWith(
        "req-101",
        expect.objectContaining({
          offeredMedicineName: "Disprol 500mg",
          genericFormula: "Paracetamol 500mg",
          dslLicenseNumber: "DSL-LHR-07-999",
        }),
      );
    });
  });

  it("isolates pharmacy view so pharmacies only subscribe to their own requests", () => {
    mocks.authUserProfile = {
      uid: "pharm-1",
      role: "pharmacy",
      status: "active",
      pharmacyName: "Al-Shifa Pharmacy",
      city: "Lahore",
    };

    render(<DistributorRequestsPage />);

    expect(mocks.subscribeMyPharmacyRequests).toHaveBeenCalledWith(
      "pharm-1",
      expect.any(Function),
      expect.any(Function),
    );
    expect(mocks.subscribeRequests).not.toHaveBeenCalled();
  });
});
