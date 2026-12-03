import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import UploadPrescription from "@/features/patient/pages/UploadPrescription.jsx";
import { extractPrescription } from "@/features/medicines/services/prescriptionOcrService.js";
import { sendOcrFeedback } from "@/features/medicines/services/prescriptionFeedbackService.js";
import { checkMedicineInCatalog } from "@/features/medicines/services/prescriptionCatalogCheck.js";
import {
  clearSearchHistory,
  deletePrescriptionScan,
  getPrescriptionHistory,
  getSearchHistory,
  markScanMedicineAction,
  recordMedicineSearch,
  savePrescriptionScan,
  scanProgress,
} from "@/features/patient/services/prescriptionHistoryService.js";

// Each encrypted save/list runs PBKDF2 (100k iterations), which is slow under a loaded test run.
const SLOW = { timeout: 8000 };

const patient = {
  uid: "rx-patient-1",
  email: "patient@example.com",
  isSandbox: true,
};

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useOptionalAuth: () => ({ currentUser: patient, role: "user" }),
}));
vi.mock("@/features/medicines/services/prescriptionOcrService.js", () => ({
  extractPrescription: vi.fn(),
  cropRequest: vi.fn(),
}));
vi.mock("@/features/medicines/services/prescriptionFeedbackService.js", () => ({
  sendOcrFeedback: vi.fn(() => Promise.resolve(true)),
}));
vi.mock("@/features/medicines/services/prescriptionCatalogCheck.js", () => ({
  checkMedicineInCatalog: vi.fn(() =>
    Promise.resolve({
      status: "found",
      matches: [{ name: "Vertin 16mg Tablet", formula: "Betahistine" }],
    }),
  ),
}));

function LocationProbe() {
  const location = useLocation();
  return <p data-testid="location">{location.pathname + location.search}</p>;
}

function renderUpload(path = "/upload-prescription") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/upload-prescription" element={<UploadPrescription />} />
        <Route path="*" element={<LocationProbe />} />
      </Routes>
    </MemoryRouter>,
  );
}

const ocrResult = {
  provider_model: "gemini-2.5-flash",
  is_prescription: true,
  ocr_stage: {
    total_layers_detected: 11,
    relevant_layers_count: 2,
    ocr_ms: 190.4,
    annotated_image: "data:image/jpeg;base64,abc",
    layers: [],
  },
  refine_pass: { attempted: 1, updated: 1 },
  prescription_summary: "Two medicines for dizziness and nausea.",
  regions: [
    {
      number: 1,
      name: "Vertim 16",
      text: "Vertim 16",
      raw_text: "T. Vertim 16 1+1+1 x 10d",
      generic_formula: "Betahistine",
      dosage_form: "Tablet",
      frequency: "1 tablet three times a day",
      duration: "10 days",
      translated_line: "Vertim 16, one tablet three times a day for 10 days.",
      what_it_is_for: "Helps manage vertigo.",
      confidence: "low",
      alternative_readings: ["Vertin 16"],
      crop: "data:image/jpeg;base64,crop1",
      is_candidate: true,
      reader: "CureWise OCR + Gemini",
    },
    {
      number: 2,
      name: "Motilium 10",
      text: "Motilium 10",
      raw_text: "T. Motilium 10 1+0+1",
      confidence: "high",
      alternative_readings: [],
      is_candidate: true,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  URL.createObjectURL = vi.fn(() => "blob:rx");
  URL.revokeObjectURL = vi.fn();
});

describe("encrypted prescription & search history", () => {
  it("stores scans encrypted, tracks follow-up actions, and deletes them", async () => {
    await savePrescriptionScan(patient, {
      id: "rx-1",
      summary: "One antibiotic.",
      medicines: [
        {
          key: "a",
          name: "Augmentin 625mg",
          candidate: true,
          crop: "data:image/jpeg;base64,big",
        },
        { key: "b", name: "", candidate: true },
      ],
    });
    const raw = Object.values({ ...localStorage }).join(" ");
    expect(raw).not.toContain("Augmentin");

    await markScanMedicineAction(patient, "rx-1", "a", "search");
    const [scan] = await getPrescriptionHistory(patient);
    expect(scan.medicines).toHaveLength(1); // blank rows are not kept
    expect(scan.medicines[0].crop).toBeUndefined(); // crops stay out of history
    expect(scan.medicines[0].actions.search).toBeTruthy();
    expect(scanProgress(scan)).toEqual({
      total: 1,
      searched: 1,
      followedUp: 1,
    });

    expect(
      await getPrescriptionHistory({ uid: "someone-else", isSandbox: true }),
    ).toEqual([]);

    await deletePrescriptionScan(patient, "rx-1");
    expect(await getPrescriptionHistory(patient)).toEqual([]);
  });

  it("counts repeat searches once per medicine and remembers where they came from", async () => {
    await recordMedicineSearch(patient, { term: "Panadol", source: "search" });
    await recordMedicineSearch(patient, {
      term: " panadol ",
      source: "prescription",
      scanId: "rx-9",
    });
    await recordMedicineSearch(patient, {
      term: "Brufen",
      source: "unknown-source",
    });
    const history = await getSearchHistory(patient);
    const panadol = history.find((entry) => entry.normalizedTerm === "panadol");
    expect(history).toHaveLength(2);
    expect(panadol.count).toBe(2);
    expect(panadol.sources).toEqual(["prescription", "search"]);
    expect(panadol.scanIds).toEqual(["rx-9"]);
    expect(history.find((e) => e.term === "Brufen").sources).toEqual([
      "search",
    ]);

    await clearSearchHistory(patient);
    expect(await getSearchHistory(patient)).toEqual([]);
  });
});

describe("prescription reader user flow", () => {
  it("shows reading confidence, learns from confirmations, and records the scan in history", async () => {
    extractPrescription.mockResolvedValue(ocrResult);
    const { container } = renderUpload();
    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: { files: [new File(["img"], "rx.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Extract Medicine Names" }),
    );

    const input = await screen.findByLabelText("Extracted text 1");
    expect(screen.getByText("T. Vertim 16 1+1+1 x 10d")).toBeInTheDocument();
    expect(screen.getByText("Unclear handwriting")).toBeInTheDocument();
    expect(
      screen.getByText(/Double-checked 1 unclear name and corrected 1/),
    ).toBeInTheDocument();
    // The prescription is shown whole; no cropped snippets of it appear.
    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByAltText("Prescription preview")).toHaveAttribute(
      "src",
      "blob:rx",
    );
    expect(screen.getByText(/1 tablet three times a day/)).toBeInTheDocument();
    await waitFor(() =>
      expect(checkMedicineInCatalog).toHaveBeenCalledWith("Vertim 16"),
    );

    // Pick the better reading, then confirm it: the correction is sent back to the reader.
    fireEvent.click(screen.getByRole("button", { name: "Vertin 16" }));
    expect(input).toHaveValue("Vertin 16");
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    expect(sendOcrFeedback).toHaveBeenCalledWith({
      original: "Vertim 16",
      corrected: "Vertin 16",
      rawText: "T. Vertim 16 1+1+1 x 10d",
      crop: "data:image/jpeg;base64,crop1",
    });
    // Unchecking and re-checking the same name does not resend it.
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    fireEvent.click(screen.getAllByRole("checkbox")[0]);
    expect(sendOcrFeedback).toHaveBeenCalledTimes(1);

    // The scan appears in the private history, one click away at the top.
    fireEvent.click(screen.getByRole("tab", { name: /My history/ }));
    const tab = await screen.findByRole(
      "tab",
      { name: "Prescriptions (1)" },
      SLOW,
    );
    const panel = tab.closest("section");
    await waitFor(
      () =>
        expect(
          within(panel).getByRole("button", { name: /Vertin 16/ }),
        ).toBeInTheDocument(),
      SLOW,
    );

    // Searching marks the medicine as searched in this prescription's history.
    fireEvent.click(screen.getByRole("tab", { name: "Scan prescription" }));
    fireEvent.click(screen.getAllByTitle("Search formula & alternatives")[0]);
    expect(screen.getByTestId("location")).toHaveTextContent(
      /\/search-medicine\?q=Vertin%2016&from=prescription&scan=rx-/,
    );
    await waitFor(async () => {
      const [scan] = await getPrescriptionHistory(patient);
      expect(scan.medicines[0]).toMatchObject({
        name: "Vertin 16",
        reviewed: true,
      });
      expect(scan.medicines[0].actions.search).toBeTruthy();
    }, SLOW);
  }, 30000);

  it("reopens a saved prescription from the URL with its confirmations and follow-ups", async () => {
    await savePrescriptionScan(patient, {
      id: "rx-saved",
      createdAtIso: "2026-11-30T09:00:00.000Z",
      summary: "Saved summary text.",
      medicines: [
        {
          key: "k1",
          name: "Risek 20mg",
          original: "Risek 20",
          candidate: true,
          reviewed: true,
          actions: { consult: "2026-11-30T09:05:00.000Z" },
        },
      ],
    });
    renderUpload("/upload-prescription?scan=rx-saved");
    expect(
      await screen.findByDisplayValue("Risek 20mg", {}, SLOW),
    ).toBeInTheDocument();
    expect(screen.getByText(/Saved prescription, scanned/)).toBeInTheDocument();
    expect(screen.getAllByText("Saved summary text.").length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText("Pharmacy consult")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox")[0]).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Search First Medicine" }),
    ).toBeEnabled();
  });
});
