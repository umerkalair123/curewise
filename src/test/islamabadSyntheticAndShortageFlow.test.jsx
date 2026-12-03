import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CriticalShortageFinder from "@/features/exchange/components/CriticalShortageFinder.jsx";
import { ISLAMABAD_TEST_PHARMACIES } from "@/features/exchange/data/islamabadPharmaciesData.js";
import {
  findSimilarFormulaPakistanMedicines,
  PAKISTAN_SYNTHETIC_MEDICINES,
  searchSyntheticPakistanMedicines,
} from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import {
  getVerifiedPharmaciesForConsultation,
  requestMedicineAvailabilityUpdate,
} from "@/features/patient/services/pharmacyConsultationService.js";

describe("Pakistani Synthetic DB, Islamabad 5-Pharmacy Network & Critical Shortage Flow", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("provides Pakistani medications in PKR and resolves bio-equivalent formula clusters", () => {
    expect(PAKISTAN_SYNTHETIC_MEDICINES.length).toBeGreaterThanOrEqual(28);
    expect(
      PAKISTAN_SYNTHETIC_MEDICINES.every(
        (m) => m.priceCurrency === "PKR" && m.market === "Pakistan",
      ),
    ).toBe(true);

    const hits = searchSyntheticPakistanMedicines("Augmentin");
    expect(hits[0].brandName).toBe("Augmentin");

    const salbutamolCluster = findSimilarFormulaPakistanMedicines("Ventolin");
    const brands = salbutamolCluster.map((m) => m.brandName);
    expect(brands).toEqual(
      expect.arrayContaining(["Ventolin", "Salbo", "Asthalin"]),
    );
  });

  it("lists all 5 Islamabad test pharmacies and sends availability updates without exposing stock counts", async () => {
    expect(ISLAMABAD_TEST_PHARMACIES).toHaveLength(5);
    const list = await getVerifiedPharmaciesForConsultation("Islamabad");
    expect(list.length).toBeGreaterThanOrEqual(5);
    expect(list.every((p) => p.city === "Islamabad")).toBe(true);

    const update = await requestMedicineAvailabilityUpdate({
      currentUser: { uid: "sandbox-user-pk", isSandbox: true },
      userProfile: { city: "Islamabad" },
      medicineName: "Ventolin",
      genericFormula: "Salbutamol",
    });

    expect(update.relevantPharmacies.length).toBeGreaterThanOrEqual(2);
    // Verify raw stock quantities/prices are never exposed in user update payloads
    expect(update.relevantPharmacies[0].quantity).toBeUndefined();
    expect(update.relevantPharmacies[0].price).toBeUndefined();
  });

  it("lets a pharmacy find registered same-formula brands and request them only from Distributors", async () => {
    const onOpenDistributorRequest = vi.fn();

    render(
      <CriticalShortageFinder
        initialMedicine="Ventolin Evohaler 100mcg"
        onOpenDistributorRequest={onOpenDistributorRequest}
      />,
    );

    await waitFor(() =>
      expect(
        screen.getByText(/Matched Active Generic Formula: Salbutamol 100mcg/i),
      ).toBeInTheDocument(),
    );
    // Registered Pakistani brands with the same formula and strength
    expect(screen.getAllByText(/Salbo 100mcg Inhaler/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Searched brand")).toBeInTheDocument();
    // No pharmacy-to-pharmacy stock or transfer options are offered
    expect(screen.queryByText(/D\.Watson Chemist/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Coordinate/i })).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", {
        name: /Request Distributor \(Critical Demand\)/i,
      }),
    );
    expect(onOpenDistributorRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        genericFormula: "Salbutamol 100mcg",
        urgency: "critical",
      }),
    );
  });

  it("does not claim a formula match for medicines outside the database", () => {
    render(
      <CriticalShortageFinder
        initialMedicine="Unknownzol 10"
        onOpenDistributorRequest={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Matched Active Generic Formula/i)).not.toBeInTheDocument();
    expect(screen.getByText(/not in the Pakistani medicine database/i)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Request Distributor \(Critical Demand\)/i }),
    ).toBeDisabled();
  });
});
