import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MedicineDetails from "@/features/medicines/pages/MedicineDetails.jsx";

const {
  alternativesMock,
  detailsMock,
  medicine,
  substitute,
  pakistanMedicine,
  pakistanAlternative,
  syntheticMedicine,
} = vi.hoisted(() => ({
  alternativesMock: vi.fn(),
  detailsMock: vi.fn(),
  medicine: {
    id: "dataset_42",
    name: "CALPOL 500MG TABLET",
    normalizedName: "calpol 500mg tablet",
    strengthText: "500MG",
    dosageForm: "tablet",
    substitutes: ["DOLO 500MG TABLET"],
    uses: ["Fever", "Pain relief", "NA"],
    sideEffects: ["Nausea", "Vomiting"],
    chemicalClass: "AMINOPHENOL",
    therapeuticClass: "PAIN RELIEF",
    actionClass: "ANALGESIC",
    habitForming: "No",
  },
  substitute: {
    id: "alternative_dolo_500mg_tablet",
    name: "DOLO 500MG TABLET",
    normalizedName: "dolo 500mg tablet",
    strengthText: "500MG",
    dosageForm: "tablet",
    isPartialAlternative: true,
    matchIndicators: ["Same strength", "Same dosage form"],
  },
  pakistanMedicine: {
    id: "PKM-0001",
    name: "PANADOL 500MG TABLET",
    brandName: "PANADOL 500MG TABLET",
    normalizedName: "panadol 500mg tablet",
    genericName: "PARACETAMOL",
    manufacturer: "GSK PAKISTAN",
    strength: "500MG",
    dosageForm: "tablet",
    administrationRoute: "Oral",
    ingredients: [{ name: "PARACETAMOL", amount: 500, unit: "mg" }],
    alternatives: ["DISPROL 500MG TABLET"],
    uses: ["Fever"],
    sideEffects: ["Nausea"],
    precautions: "Do not exceed the recommended daily dose.",
    contraindications: "Severe liver disease.",
    interactionWarning: "Avoid duplicate paracetamol products.",
    pregnancyWarning: "Use after clinician advice.",
    prescriptionRequired: "No / Pharmacist",
    therapeuticClass: "Pain & Fever",
    habitForming: "No",
  },
  pakistanAlternative: {
    id: "alternative_disprol_500mg_tablet",
    name: "DISPROL 500MG TABLET",
    normalizedName: "disprol 500mg tablet",
    strengthText: "500MG",
    dosageForm: "tablet",
    isPartialAlternative: true,
  },
  syntheticMedicine: {
    id: "PKM-0121",
    name: "CW TEST PARACETAMOL 500MG TABLET V002",
    brandName: "CW TEST PARACETAMOL 500MG TABLET V002",
    normalizedName: "cw test paracetamol 500mg tablet v002",
    genericName: "PARACETAMOL",
    manufacturer: "CUREWISE SYNTHETIC MANUFACTURER",
    strength: "500MG",
    dosageForm: "tablet",
    administrationRoute: "Oral",
    ingredients: [{ name: "PARACETAMOL", amount: 500, unit: "mg" }],
    uses: ["Fever"],
    sideEffects: ["Nausea"],
    isSynthetic: true,
  },
}));

vi.mock("@/features/medicines/services/medicineRepository.js", () => ({
  getMedicineById: detailsMock,
}));

vi.mock("@/features/medicines/services/medicineAlternativeService.js", () => ({
  getMedicineAlternatives: alternativesMock,
}));

function renderDetails(path = "/medicine/dataset_42") {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      initialEntries={[path]}
    >
      <Routes>
        <Route path="/medicine/:id" element={<MedicineDetails />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  detailsMock.mockReset();
  alternativesMock.mockReset();
  detailsMock.mockImplementation(async (id) => {
    if (id === "dataset_42") {
      return medicine;
    }
    if (id === "PKM-0001") return pakistanMedicine;
    return id === "PKM-0121" ? syntheticMedicine : null;
  });
  alternativesMock.mockImplementation(async (record) =>
    record.id === "PKM-0001" ? [pakistanAlternative] : [substitute],
  );
});

describe("medicine details", () => {
  it("renders awareness fields and possible alternatives without technical labels", async () => {
    renderDetails();

    expect(
      await screen.findByRole("heading", { name: /calpol 500 mg tablet/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Fever")).toBeInTheDocument();
    expect(screen.getAllByText("Pain relief").length).toBeGreaterThan(0);
    expect(screen.getByText("Nausea")).toBeInTheDocument();
    expect(screen.getByText("Vomiting")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: /dolo 500 mg tablet/i }),
    ).toBeInTheDocument();
    expect(document.body.textContent.toLowerCase()).not.toContain("dataset");
    expect(document.body.textContent.toLowerCase()).not.toContain("firestore");
  });

  it("uses honest missing values and hides empty optional sections in the dialog", async () => {
    const user = userEvent.setup();
    renderDetails();

    const alternativeHeading = await screen.findByRole("heading", {
      name: /dolo 500 mg tablet/i,
    });
    const alternativeCard = alternativeHeading.closest("article");
    await user.click(
      within(alternativeCard).getByRole("button", {
        name: /view alternative/i,
      }),
    );

    const dialog = screen.getByRole("dialog", { name: /dolo 500 mg tablet/i });
    expect(within(dialog).getAllByText("Not available").length).toBeGreaterThan(
      0,
    );
    expect(
      within(dialog).queryByRole("heading", { name: /safety information/i }),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByRole("heading", { name: /classification/i }),
    ).not.toBeInTheDocument();
  });

  it("shows a not-found state for a missing medicine", async () => {
    renderDetails("/medicine/missing");

    expect(await screen.findByText(/medicine not found/i)).toBeInTheDocument();
  });

  it("renders ingredients, warnings, prescription status and the safety notice", async () => {
    renderDetails("/medicine/PKM-0001");

    expect(
      await screen.findByRole("heading", { name: /panadol 500 mg tablet/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Paracetamol")).toBeInTheDocument();
    expect(screen.getByText("Paracetamol - 500 mg")).toBeInTheDocument();
    expect(
      screen.getByText(/do not exceed the recommended daily dose/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/severe liver disease/i)).toBeInTheDocument();
    expect(
      screen.getByText(/avoid duplicate paracetamol products/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/use after clinician advice/i)).toBeInTheDocument();
    expect(screen.getByText(/no \/ pharmacist/i)).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: /disprol 500 mg tablet/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /consult a qualified doctor or pharmacist before changing or substituting any medicine/i,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /common side effects/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/side effects can vary between individuals/i),
    ).toBeInTheDocument();
  });

  it("shows a friendly loading failure", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    detailsMock.mockRejectedValueOnce(new Error("Missing permissions"));
    renderDetails();

    expect(
      await screen.findByText(/we could not load the medicine information/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/missing permissions/i)).not.toBeInTheDocument();
    consoleError.mockRestore();
  });

  it("shows the synthetic notice without a demo data label", async () => {
    renderDetails("/medicine/PKM-0121");

    expect(
      await screen.findByText(/synthetic demonstration data/i),
    ).toBeInTheDocument();
    expect(screen.queryByText("Demo Data")).not.toBeInTheDocument();
    expect(
      screen.getByText(
        /synthetic demonstration data created for software testing/i,
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("Manufacturer").parentElement).toHaveTextContent(
      "Not available",
    );
  });
});
