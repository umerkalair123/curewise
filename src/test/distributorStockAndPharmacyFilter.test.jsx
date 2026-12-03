import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addDistributorMedicine,
  getDistributorCatalogue,
  getSupplierCatalogue,
  updateDistributorStockLine,
} from "@/features/exchange/data/islamabadDistributorsData.js";
import SupplierCataloguePage from "@/features/exchange/pages/SupplierCataloguePage.jsx";

const authState = vi.hoisted(() => ({
  userProfile: {
    uid: "sandbox-distributor-pk",
    role: "distributor",
    status: "active",
    isSandbox: true,
    distributorName: "Premier Pharma Distribution (I-9 Islamabad)",
    dslLicenseNumber: "DSL-ISB-44210",
    city: "Islamabad",
  },
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => authState,
}));

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useOptionalToast: () => ({ showToast: vi.fn() }),
  useToast: () => ({ showToast: vi.fn() }),
}));

describe("Distributor Stock Management & Pharmacy Distributor-Based Availability", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("persists distributor stock additions & updates and reflects them in the pharmacy supplier catalogue", () => {
    const added = addDistributorMedicine(authState.userProfile, {
      medicineName: "Nexum 40mg IV Vial",
      genericName: "Esomeprazole",
      strengthText: "40mg",
      dosageForm: "Injection",
      category: "Gastro",
      manufacturerName: "Getz Pharma",
      wholesalePrice: 410,
      stockUnits: 85,
    });

    const distStock = getDistributorCatalogue("sandbox-distributor-pk");
    expect(distStock.some((l) => l.medicineId === added.medicineId)).toBe(true);

    updateDistributorStockLine("sandbox-distributor-pk", added.medicineId, {
      stockUnits: 120,
    });

    const pharmacyCatalogue = getSupplierCatalogue();
    const entry = pharmacyCatalogue.find((p) => p.id === added.medicineId);
    expect(entry).toBeDefined();
    expect(entry.offers[0].stockUnits).toBe(120);
    expect(entry.offers[0].wholesalePrice).toBe(410);
    expect(entry.offers[0].inStock).toBe(true);
  });

  it("allows a distributor to add a new medicine from the Supplier Catalogue UI", () => {
    authState.userProfile = {
      uid: "sandbox-distributor-pk",
      role: "distributor",
      status: "active",
      isSandbox: true,
      distributorName: "Premier Pharma Distribution (I-9 Islamabad)",
      dslLicenseNumber: "DSL-ISB-44210",
      city: "Islamabad",
    };

    render(<SupplierCataloguePage />);

    fireEvent.click(
      screen.getByRole("button", { name: /Add Medicine to Stock/i }),
    );

    fireEvent.change(screen.getByLabelText("Medicine / Brand name"), {
      target: { value: "Cefspan 400mg Capsule" },
    });
    fireEvent.change(screen.getByLabelText("Generic formula"), {
      target: { value: "Cefixime" },
    });
    fireEvent.change(screen.getByLabelText("Wholesale price (PKR)"), {
      target: { value: "365" },
    });
    fireEvent.change(screen.getByLabelText("Available stock (units)"), {
      target: { value: "75" },
    });

    fireEvent.click(screen.getByRole("button", { name: /Save to My Stock/i }));

    const cefspanCard = screen.getByText("Cefspan 400mg Capsule").closest("li");
    expect(cefspanCard).toBeInTheDocument();
    expect(
      within(cefspanCard).getByText(/You stock this:\s*75\s*units/i),
    ).toBeInTheDocument();
  });

  it("shows distributor-based catalogues and availability filters for pharmacies", () => {
    authState.userProfile = {
      uid: "sandbox-pharmacy-pk",
      role: "pharmacy",
      status: "active",
      isSandbox: true,
      pharmacyName: "Shaheen Health Care Pharmacy (F-10 Markaz)",
      city: "Islamabad",
    };

    render(<SupplierCataloguePage />);

    expect(
      screen.getByRole("button", { name: /All Distributors \(3\)/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: /M&P Pharmaceutical Depot \(Humak, Islamabad\)/i,
      }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /Capital Medisource Distributors \(I-10, Islamabad\)/i,
      }),
    );

    expect(
      screen.getByText(/Viewing Capital Medisource Distributors/i),
    ).toBeInTheDocument();
  });
});
