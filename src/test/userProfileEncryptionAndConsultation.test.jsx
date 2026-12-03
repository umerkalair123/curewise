import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import UploadPrescription from "@/features/patient/pages/UploadPrescription.jsx";
import {
  decryptMedicinePayload,
  encryptMedicinePayload,
  sha256Hex,
} from "@/features/patient/services/userMedicineHistoryService.js";
import { extractPrescription } from "@/features/medicines/services/prescriptionOcrService.js";
import { getWorkspaceNavigation } from "@/shared/constants/appConstants.js";

vi.mock("@/features/medicines/services/prescriptionOcrService.js", () => ({
  extractPrescription: vi.fn(),
  cropRequest: vi.fn(),
}));

describe("User Profile Encryption, OCR+Gemini Pipeline & Pharmacy Connection", () => {
  it("encrypts user medicine history with AES-256-GCM + SHA-256 and blocks external roles from decrypting", async () => {
    const ownerUser = { uid: "patient-uid-101", email: "ahmad@example.com" };
    const pharmacyUser = {
      uid: "pharmacy-uid-999",
      email: "pharmacy@example.com",
    };
    const distributorUser = {
      uid: "distributor-uid-555",
      email: "dist@example.com",
    };

    const record = {
      medicineName: "Augmentin 625mg",
      genericFormula: "Amoxicillin + Clavulanic Acid",
      dosageForm: "Tablet",
      declaration: "taking",
      notes: "Morning dose",
    };

    const encrypted = await encryptMedicinePayload(ownerUser, record);

    // Ciphertext never leaks plaintext medicine name or formula
    expect(encrypted.ciphertext).toBeTruthy();
    expect(encrypted.ciphertext).not.toContain("Augmentin");
    expect(encrypted.ciphertext).not.toContain("Amoxicillin");
    expect(encrypted.sha256Hash).toMatch(/^[a-f0-9]{64}$/);
    expect(encrypted.sha256Hash).toBe(
      await sha256Hex("patient-uid-101:augmentin 625mg:taking"),
    );

    // Owner decrypts cleanly
    const decrypted = await decryptMedicinePayload(ownerUser, encrypted);
    expect(decrypted.medicineName).toBe("Augmentin 625mg");
    expect(decrypted.declaration).toBe("taking");

    // Pharmacy and Distributor keys fail cryptographic authentication
    await expect(
      decryptMedicinePayload(pharmacyUser, encrypted),
    ).rejects.toThrow();
    await expect(
      decryptMedicinePayload(distributorUser, encrypted),
    ).rejects.toThrow();
  });

  it("renders OCR text-layer stats, Gemini translation details, and direct AI / Pharmacy Consultation actions", async () => {
    URL.createObjectURL = vi.fn(() => "blob:rx-preview");
    URL.revokeObjectURL = vi.fn();

    extractPrescription.mockResolvedValueOnce({
      pipeline: "ocr-layers+gemini",
      ocr_stage: {
        total_layers_detected: 7,
        relevant_layers_count: 1,
        ocr_ms: 42.5,
        annotated_image: "data:image/jpeg;base64,abc",
        layers: [],
      },
      prescription_summary:
        "Prescription lists 1 oral antibiotic for bacterial infection.",
      regions: [
        {
          name: "Augmentin 625mg",
          text: "Augmentin 625mg",
          generic_formula: "Amoxicillin + Clavulanic Acid",
          dosage_form: "Tablet",
          translated_line: "Tab Augmentin 625mg",
          what_it_is_for: "Treats bacterial infections.",
          why_prescribed:
            "Commonly prescribed when broad-spectrum antibacterial coverage is needed.",
          general_precautions: "Complete the prescribed course and check penicillin allergy.",
          is_candidate: true,
          reader: "OCR-Layers + Gemini",
        },
      ],
    });

    const { container } = render(
      <MemoryRouter>
        <UploadPrescription />
      </MemoryRouter>,
    );

    fireEvent.change(container.querySelector('input[type="file"]'), {
      target: {
        files: [new File(["img"], "rx.jpg", { type: "image/jpeg" })],
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Extract Medicine Names" }),
    );

    await waitFor(() =>
      expect(
        screen.getByDisplayValue("Augmentin 625mg"),
      ).toBeInTheDocument(),
    );

    // Only the medicines are extracted; the prescription itself is shown uncropped.
    expect(screen.getByText(/Read 1 medicine in/i)).toBeInTheDocument();
    expect(screen.getByAltText("Prescription preview")).toHaveAttribute(
      "src",
      "blob:rx-preview",
    );
    expect(
      screen.getByText(/Treats bacterial infections\./i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /AI Assistant Chat/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Consult Pharmacy Directly/i }),
    ).toBeInTheDocument();
  });

  it("connects general users to Pharmacy Consultation while strictly excluding Distributor navigation", () => {
    const userNav = getWorkspaceNavigation("user");
    const paths = userNav.map((item) => item.path);

    expect(paths).toContain("/pharmacy-consultation");
    expect(paths).not.toContain("/distributor-requests");
    expect(paths).not.toContain("/exchange");
    expect(paths).not.toContain("/catalogue");
  });
});
