import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getSandboxCatalogueItems,
  saveSandboxCatalogueItems,
} from "@/features/auth/services/sandboxDemoService.js";
import MedicineAvailabilityPanel from "@/features/medicines/components/MedicineAvailabilityPanel.jsx";
import PharmacyStockPage from "@/features/exchange/pages/PharmacyStockPage.jsx";
import { postRequest } from "@/features/exchange/services/exchangeService.js";
import { receiveStockIntoCatalogue } from "@/features/exchange/services/inventoryService.js";
import {
  getMedicineAvailability,
  refreshAvailabilityUpdates,
  requestMedicineAvailabilityUpdate,
} from "@/features/patient/services/pharmacyConsultationService.js";

const pharmacyProfile = {
  uid: "sandbox-pharmacy-pk",
  role: "pharmacy",
  status: "active",
  pharmacyName: "Shaheen Health Care Pharmacy (F-10 Markaz)",
  city: "Islamabad",
  isSandbox: true,
};

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => ({
    userProfile: pharmacyProfile,
    currentUser: pharmacyProfile,
  }),
}));

const patient = { uid: "sandbox-user-pk", isSandbox: true };

function monthFromNow(months) {
  const date = new Date();
  date.setMonth(date.getMonth() + months);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
}

beforeEach(() => {
  localStorage.clear();
});

describe("where a medicine is available", () => {
  it("lists pharmacies stocking the brand without exposing stock counts or prices", async () => {
    const result = await getMedicineAvailability({
      currentUser: patient,
      medicineName: "Panadol 500mg Tablet",
      genericFormula: "Paracetamol 500mg",
    });
    const names = result.brandPharmacies.map((p) => p.pharmacyName);
    expect(names).toEqual(
      expect.arrayContaining([
        "D.Watson Chemist (Blue Area)",
        "Shaheen Health Care Pharmacy (F-10 Markaz)",
      ]),
    );
    expect(result.networkSize).toBe(5);
    for (const pharmacy of result.brandPharmacies) {
      expect(pharmacy).not.toHaveProperty("quantity");
      expect(pharmacy).not.toHaveProperty("price");
    }
  });

  it("points to same-formula alternatives and where to find them when the brand is out", async () => {
    // Calpol is not stocked anywhere, but Panadol (same Paracetamol 500mg) is.
    const result = await getMedicineAvailability({
      currentUser: patient,
      medicineName: "Calpol 500mg Tablet",
      genericFormula: "Paracetamol 500mg",
    });
    expect(result.brandPharmacies).toEqual([]);
    expect(result.alternatives.map((a) => a.medicineName)).toEqual([
      "Panadol 500mg Tablet",
    ]);
    expect(result.alternatives[0].pharmacies.length).toBe(2);
  });

  it("never offers a different composition or out-of-date stock", async () => {
    const amoxicillinOnly = await getMedicineAvailability({
      currentUser: patient,
      medicineName: "Amoxil 500mg Capsule",
      genericFormula: "Amoxicillin 500mg",
    });
    expect(amoxicillinOnly.alternatives).toEqual([]); // co-amoxiclav is not a substitute

    saveSandboxCatalogueItems([
      {
        id: "x1",
        medicineName: "Panadol 500mg Tablet",
        genericName: "Paracetamol",
        quantity: 40,
        expiryDate: "2020-01",
        pharmacyId: "sandbox-pharmacy-pk",
        pharmacyName: "Shaheen Health Care Pharmacy (F-10 Markaz)",
      },
    ]);
    const result = await getMedicineAvailability({
      currentUser: patient,
      medicineName: "Panadol 500mg Tablet",
      genericFormula: "Paracetamol 500mg",
    });
    expect(result.brandPharmacies.map((p) => p.pharmacyId)).toEqual([
      "isb-pharm-dwatson",
    ]);
  });

  it("shows the alternatives panel and opens a consultation with the chosen pharmacy", async () => {
    render(
      <MemoryRouter initialEntries={["/search-medicine"]}>
        <Routes>
          <Route
            path="/search-medicine"
            element={
              <MedicineAvailabilityPanel
                medicineName="Calpol 500mg Tablet"
                genericFormula="Paracetamol 500mg"
                currentUser={patient}
                canConsult
              />
            }
          />
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(
      await screen.findByText(/not in stock at any network pharmacy/i),
    ).toBeInTheDocument();
    const alternatives = screen
      .getByText(/Alternatives with the same formula/i)
      .closest("div");
    expect(
      within(alternatives).getByText("Panadol 500mg Tablet"),
    ).toBeInTheDocument();
    fireEvent.click(
      within(alternatives).getAllByRole("button", {
        name: /Ask this pharmacy/,
      })[0],
    );
    expect(screen.getByTestId("location")).toHaveTextContent(
      /\/pharmacy-consultation\?medicine=Panadol%20500mg%20Tablet&formula=Paracetamol&pharmacy=/,
    );
  });
});

describe("pharmacy stock alerts and lawful sourcing", () => {
  it("groups the pharmacy's own stock and prefills a distributor request", async () => {
    saveSandboxCatalogueItems([
      {
        id: "a",
        medicineName: "Ventolin Evohaler 100mcg Inhaler",
        genericName: "Salbutamol",
        quantity: 0,
        expiryDate: monthFromNow(12),
      },
      {
        id: "b",
        medicineName: "Humulin 70/30 100IU/ml Vial",
        genericName: "Human Insulin Isophane 70% + Regular 30%",
        quantity: 2,
        expiryDate: monthFromNow(12),
      },
      {
        id: "c",
        medicineName: "Risek 20mg Capsule",
        genericName: "Omeprazole",
        quantity: 40,
        expiryDate: monthFromNow(1),
      },
      {
        id: "d",
        medicineName: "Flagyl 400mg Tablet",
        genericName: "Metronidazole",
        quantity: 30,
        expiryDate: "2020-05",
      },
      {
        id: "e",
        medicineName: "Panadol 500mg Tablet",
        genericName: "Paracetamol",
        quantity: 200,
        expiryDate: monthFromNow(18),
      },
    ]);
    render(
      <MemoryRouter initialEntries={["/pharmacy-stock"]}>
        <Routes>
          <Route path="/pharmacy-stock" element={<PharmacyStockPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(
      await screen.findByRole("heading", { name: "Out of stock (1)" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /At or below reorder level \(1\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Expiring within 90 days \(1\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Expired (1)" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Panadol 500mg Tablet")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /transferring medicines between pharmacies is not supported/i,
      ),
    ).toBeInTheDocument();

    const outSection = screen
      .getByRole("heading", { name: "Out of stock (1)" })
      .closest("section");
    fireEvent.click(
      within(outSection).getByRole("button", {
        name: /Request from distributor/,
      }),
    );
    expect(
      await screen.findByDisplayValue("Ventolin Evohaler 100mcg Inhaler"),
    ).toBeInTheDocument();
    expect(screen.getByDisplayValue(/Critical/)).toBeInTheDocument();
  });

  it("receives distributor stock into the catalogue and alerts waiting patients", async () => {
    // A patient asks for Ventolin while the only Ventolin stock is elsewhere.
    saveSandboxCatalogueItems(
      getSandboxCatalogueItems().filter(
        (i) => !/Ventolin/.test(i.medicineName),
      ),
    );
    const before = await requestMedicineAvailabilityUpdate({
      currentUser: patient,
      userProfile: { city: "Islamabad" },
      medicineName: "Ventolin Evohaler 100mcg Inhaler",
      genericFormula: "Salbutamol 100mcg",
    });
    expect(before.relevantPharmacies.map((p) => p.pharmacyId)).not.toContain(
      "sandbox-pharmacy-pk",
    );

    const received = await receiveStockIntoCatalogue(pharmacyProfile, {
      medicineName: "Ventolin Evohaler 100mcg Inhaler (GSK)",
      genericName: "Salbutamol",
      form: "Inhaler",
      quantity: "30",
    });
    expect(received).toMatchObject({ quantity: 30, merged: false });
    const again = await receiveStockIntoCatalogue(pharmacyProfile, {
      medicineName: "Ventolin Evohaler 100mcg Inhaler",
      form: "Inhaler",
      quantity: "5",
    });
    expect(again).toMatchObject({ quantity: 35, merged: true });
    await expect(
      receiveStockIntoCatalogue(pharmacyProfile, {
        medicineName: "Ventolin",
        quantity: "0",
      }),
    ).rejects.toThrow(/at least 1/);

    const [refreshed] = await refreshAvailabilityUpdates({
      currentUser: patient,
      userProfile: { city: "Islamabad" },
    });
    expect(refreshed.relevantPharmacies.map((p) => p.pharmacyId)).toContain(
      "sandbox-pharmacy-pk",
    );
  });

  it("blocks duplicate open requests and makes realistic demo distributor offers", async () => {
    // The seeded data already has an open Ventolin (Salbutamol 100mcg) request.
    await expect(
      postRequest({
        medicineName: "Salbo 100mcg Inhaler",
        genericFormula: "Salbutamol 100mcg",
        quantity: "10",
        unit: "units",
        postedBy: "sandbox-pharmacy-pk",
        pharmacyName: "Shaheen",
        city: "Islamabad",
      }),
    ).rejects.toMatchObject({ code: "duplicate-request" });

    const id = await postRequest({
      medicineName: "Norvasc 5mg Tablet",
      genericFormula: "Amlodipine 5mg",
      quantity: "12",
      unit: "boxes",
      urgency: "urgent",
      postedBy: "sandbox-pharmacy-pk",
      pharmacyName: "Shaheen",
      city: "Islamabad",
    });
    const offers = JSON.parse(localStorage.getItem("curewise_isb_offers_v1"))[
      id
    ];
    expect(offers[0]).toMatchObject({
      offeredMedicineName: expect.stringMatching(/^Sofvasc 5mg Tablet/),
      genericFormula: "Amlodipine 5mg",
      availableQuantity: "12",
      isDemoOffer: true,
    });
    expect(Number(offers[0].pricePerUnit)).toBe(Math.round(165 * 0.82));
    const saved = JSON.parse(
      localStorage.getItem("curewise_isb_requests_v1"),
    ).find((r) => r.id === id);
    expect(saved.urgency).toBe("urgent");
  });
});
