import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AIAssistant from "@/features/patient/pages/AIAssistant.jsx";
import UploadPrescription from "@/features/patient/pages/UploadPrescription.jsx";

describe("interface-only feature states", () => {
  it("labels the AI assistant as unavailable instead of inventing answers", () => {
    render(<AIAssistant />);
    expect(
      screen.getByText(/AI assistant is not connected/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/recommended dose/i)).not.toBeInTheDocument();
  });

  it("labels prescription OCR as unavailable instead of extracting fake data", () => {
    render(<UploadPrescription />);
    expect(
      screen.getByText(/Prescription upload and OCR are not connected/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/extracted medicine/i)).not.toBeInTheDocument();
  });
});
