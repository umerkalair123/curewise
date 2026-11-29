import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import MedicineSearch from "@/features/medicines/pages/MedicineSearch.jsx";

const {
  alternativesMock,
  searchMock,
  suggestionsMock,
  brufenMedicine,
  brufenAlternative,
  pakistanMedicine,
} = vi.hoisted(() => {
  const brufen = {
    id: "PKM-0100",
    name: "BRUFEN 400MG TABLET",
    brandName: "BRUFEN 400MG TABLET",
    normalizedName: "brufen 400mg tablet",
    genericName: "IBUPROFEN",
    manufacturer: "ABBOTT LABORATORIES",
    strength: "400MG",
    dosageForm: "tablet",
    ingredients: [{ name: "IBUPROFEN", amount: 400, unit: "mg" }],
    uses: ["Pain relief", "NA", "Pain relief"],
    sideEffects: ["Nausea"],
  };
  const alternative = {
    id: "PKM-0101",
    name: "IBUFLAMAR 400MG TABLET",
    normalizedName: "ibuflamar 400mg tablet",
    genericName: "IBUPROFEN",
    manufacturer: "SEARLE",
    strength: "400MG",
    dosageForm: "tablet",
    ingredients: [{ name: "IBUPROFEN", amount: 400, unit: "mg" }],
    matchIndicators: [
      "Same active ingredient",
      "Same strength",
      "Same dosage form",
    ],
  };

  return {
    alternativesMock: vi.fn(),
    searchMock: vi.fn(),
    suggestionsMock: vi.fn(),
    brufenMedicine: brufen,
    brufenAlternative: alternative,
    pakistanMedicine: {
      id: "PKM-0001",
      name: "PANADOL 500MG TABLET",
      brandName: "PANADOL 500MG TABLET",
      normalizedName: "panadol 500mg tablet",
      genericName: "PARACETAMOL",
      manufacturer: "GSK PAKISTAN",
      strength: "500MG",
      dosageForm: "tablet",
      ingredients: [{ name: "PARACETAMOL", amount: 500, unit: "mg" }],
      uses: ["Fever", "Mild to moderate pain"],
      sideEffects: ["Nausea", "Skin rash (uncommon)"],
    },
  };
});

vi.mock("@/features/medicines/services/medicineRepository.js", () => ({
  getMedicineSuggestions: suggestionsMock,
  searchMedicinesPage: searchMock,
}));

vi.mock("@/features/medicines/services/medicineAlternativeService.js", () => ({
  getMedicineAlternatives: alternativesMock,
}));

function renderSearch(initialEntries = ["/search-medicine"]) {
  return render(
    <MemoryRouter
      future={{ v7_relativeSplatPath: true, v7_startTransition: true }}
      initialEntries={initialEntries}
    >
      <MedicineSearch />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  searchMock.mockReset();
  alternativesMock.mockReset();
  suggestionsMock.mockReset();

  searchMock.mockImplementation(async (query) => ({
    medicines: query.toLowerCase().startsWith("para")
      ? [pakistanMedicine]
      : [brufenMedicine],
    cursor: null,
    hasMore: false,
  }));
  alternativesMock.mockResolvedValue([
    { ...brufenMedicine, id: "duplicate-selected" },
    brufenAlternative,
    { ...brufenAlternative, id: "duplicate-alternative" },
  ]);
  suggestionsMock.mockResolvedValue([]);
});

describe("medicine search", () => {
  it("does not display medicine records before the user searches", () => {
    renderSearch();

    expect(screen.queryByText(/brufen 400 mg tablet/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/enter a medicine name to begin/i),
    ).toBeInTheDocument();
  });

  it("shows one selected medicine followed by deduplicated alternatives", async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.type(screen.getByPlaceholderText(/search by brand/i), "brufen");
    await user.click(screen.getByRole("button", { name: /^search$/i }));

    expect(
      await screen.findByRole("heading", { name: /selected medicine/i }),
    ).toBeInTheDocument();
    const selectedHeading = screen.getByRole("heading", {
      name: /brufen 400 mg tablet/i,
    });
    const selectedCard = selectedHeading.closest("article");
    expect(selectedHeading).toBeInTheDocument();
    expect(selectedCard).not.toHaveClass("h-full");
    expect(
      within(selectedCard).getAllByText("Ibuprofen").length,
    ).toBeGreaterThan(0);
    expect(
      within(selectedCard).getByText("Abbott Laboratories"),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", {
        name: /alternatives with the same composition/i,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("heading", { name: /ibuflamar 400 mg tablet/i }),
    ).toHaveLength(1);
    expect(
      screen
        .getByRole("heading", { name: /ibuflamar 400 mg tablet/i })
        .closest("article"),
    ).toHaveClass("h-full");
    expect(
      screen.getAllByRole("heading", { name: /brufen 400 mg tablet/i }),
    ).toHaveLength(1);
    expect(screen.getByText(/same active ingredient/i)).toBeInTheDocument();
    expect(
      screen.getByText(/side-effect information available/i),
    ).toBeInTheDocument();
    expect(alternativeHeadingGrid()).toHaveClass(
      "md:grid-cols-2",
      "xl:grid-cols-3",
    );
    expect(document.body.textContent).not.toMatch(/Rs\.\s*\d/i);
    expect(searchMock).toHaveBeenCalledTimes(1);

    const publicText = document.body.textContent.toLowerCase();
    expect(publicText).not.toContain("firestore");
    expect(publicText).not.toContain("firebase");
    expect(publicText).not.toContain("dataset");
    expect(publicText).not.toContain("csv");
  });

  it("restores a searched medicine from the page URL", async () => {
    renderSearch(["/search-medicine?q=brufen"]);

    expect(
      await screen.findByRole("heading", { name: /brufen 400 mg tablet/i }),
    ).toBeInTheDocument();
    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock).toHaveBeenCalledWith("brufen");
  });

  it("opens alternative details in an accessible dialog and closes with Escape", async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.type(screen.getByPlaceholderText(/search by brand/i), "brufen");
    await user.click(screen.getByRole("button", { name: /^search$/i }));

    const alternativeHeading = await screen.findByRole("heading", {
      name: /ibuflamar 400 mg tablet/i,
    });
    const alternativeCard = alternativeHeading.closest("article");
    await user.click(
      within(alternativeCard).getByRole("button", {
        name: /view alternative/i,
      }),
    );

    expect(
      screen.getByRole("dialog", { name: /ibuflamar 400 mg tablet/i }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("dialog")).getByText(/^possible alternative$/i),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("renders ingredient search results with awareness information", async () => {
    const user = userEvent.setup();
    renderSearch();

    await user.type(
      screen.getByPlaceholderText(/search by brand/i),
      "Paracetamol",
    );
    await user.click(screen.getByRole("button", { name: /^search$/i }));

    expect(
      await screen.findByRole("heading", { name: /panadol 500 mg tablet/i }),
    ).toBeInTheDocument();
    expect(screen.getByText("Paracetamol")).toBeInTheDocument();
    expect(screen.getByText("Gsk Pakistan")).toBeInTheDocument();
    expect(screen.getByText(/mild to moderate pain/i)).toBeInTheDocument();
  });

  it("shows a friendly error without exposing service details", async () => {
    const user = userEvent.setup();
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    searchMock.mockRejectedValueOnce(
      new Error("FirebaseError: Missing or insufficient permissions"),
    );
    renderSearch();

    await user.type(screen.getByPlaceholderText(/search by brand/i), "calpol");
    await user.click(screen.getByRole("button", { name: /^search$/i }));

    expect(
      await screen.findByText(/something went wrong while loading medicines/i),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/insufficient permissions/i),
    ).not.toBeInTheDocument();
    consoleError.mockRestore();
  });
});

function alternativeHeadingGrid() {
  return screen
    .getByRole("heading", { name: /ibuflamar 400 mg tablet/i })
    .closest("article").parentElement;
}
