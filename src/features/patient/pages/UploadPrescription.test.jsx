import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi, it, expect, beforeEach } from "vitest";
import UploadPrescription from "./UploadPrescription.jsx";
import { extractPrescription } from "@/features/medicines/services/prescriptionOcrService.js";
vi.mock("@/features/medicines/services/prescriptionOcrService.js", () => ({
  extractPrescription: vi.fn(),
  cropRequest: vi.fn(),
}));
beforeEach(() => {
  vi.clearAllMocks();
  URL.createObjectURL = vi.fn(() => "blob:preview");
  URL.revokeObjectURL = vi.fn();
});
function upload(container) {
  fireEvent.change(container.querySelector('input[type="file"]'), {
    target: { files: [new File(["image"], "rx.jpg", { type: "image/jpeg" })] },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Extract Medicine Names" }),
  );
}
it("requires explicit review before search and clears review when text changes", async () => {
  extractPrescription.mockResolvedValue({
    regions: [{ text: "Ketoral", crop: "", is_candidate: true }],
  });
  const { container } = render(
    <MemoryRouter>
      <UploadPrescription />
    </MemoryRouter>,
  );
  upload(container);
  const input = await screen.findByLabelText("Extracted text 1");
  const search = screen.getByRole("button", { name: "Search First Medicine" });
  expect(search).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  expect(search).toBeEnabled();
  fireEvent.change(input, { target: { value: "Corrected name" } });
  expect(search).toBeDisabled();
});
it("discards results when an image is removed during recognition", async () => {
  let finish;
  extractPrescription.mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const { container } = render(
    <MemoryRouter>
      <UploadPrescription />
    </MemoryRouter>,
  );
  upload(container);
  fireEvent.click(
    screen.getByRole("button", { name: "Remove prescription image" }),
  );
  finish({ regions: [{ text: "Stale result" }] });
  await waitFor(() =>
    expect(screen.queryByDisplayValue("Stale result")).not.toBeInTheDocument(),
  );
});

it("hides clinic text by default and keeps it accessible for review", async () => {
  extractPrescription.mockResolvedValue({
    regions: [
      { text: "Doctors Urgent Care", is_candidate: false },
      { text: "Paracetamol", is_candidate: true },
    ],
  });
  const { container } = render(
    <MemoryRouter>
      <UploadPrescription />
    </MemoryRouter>,
  );
  upload(container);
  await screen.findByDisplayValue("Paracetamol");
  expect(
    screen.queryByDisplayValue("Doctors Urgent Care"),
  ).not.toBeInTheDocument();
  fireEvent.click(
    screen.getByRole("button", { name: /Show other detected text/ }),
  );
  expect(screen.getByDisplayValue("Doctors Urgent Care")).toBeInTheDocument();
});

it("opens CameraCaptureModal when Use Camera is clicked instead of opening OS file picker", async () => {
  // Mock navigator.mediaDevices.getUserMedia
  const mockTrack = { stop: vi.fn() };
  const mockStream = {
    getTracks: () => [mockTrack],
  };
  Object.defineProperty(global.navigator, "mediaDevices", {
    value: {
      getUserMedia: vi.fn().mockResolvedValue(mockStream),
      enumerateDevices: vi.fn().mockResolvedValue([]),
    },
    writable: true,
    configurable: true,
  });

  render(
    <MemoryRouter>
      <UploadPrescription />
    </MemoryRouter>,
  );

  const useCameraBtn = screen.getByRole("button", { name: "Use Camera" });
  fireEvent.click(useCameraBtn);

  // Expect Camera modal to open with viewfinder and Capture Photo button
  expect(await screen.findByRole("heading", { name: "Capture Prescription" })).toBeInTheDocument();
  expect(screen.getByText(/Position prescription here/i)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Capture Photo" })).toBeInTheDocument();

  // Closing the modal stops the camera tracks
  fireEvent.click(screen.getByRole("button", { name: "Close camera" }));
  await waitFor(() => {
    expect(screen.queryByRole("heading", { name: "Capture Prescription" })).not.toBeInTheDocument();
  });
  expect(mockTrack.stop).toHaveBeenCalled();
});
