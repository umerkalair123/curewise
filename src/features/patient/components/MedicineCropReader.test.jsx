import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi, expect, it } from "vitest";
import MedicineCropReader from "./MedicineCropReader.jsx";
import { cropRequest } from "@/features/medicines/services/prescriptionOcrService.js";
vi.mock("@/features/medicines/services/prescriptionOcrService.js", () => ({
  cropRequest: vi.fn(),
}));
it("detects first, then sends only the selected medicine crop for recognition", async () => {
  const boxes = [
    [0.1, 0.1, 0.8, 0.2],
    [0.1, 0.5, 0.6, 0.6],
  ];
  const result = {
    regions: [{ text: "Paracetamol", crop: "data:image/jpeg;base64,test" }],
  };
  cropRequest
    .mockResolvedValueOnce({ image: "data:image/jpeg;base64,test", boxes })
    .mockResolvedValueOnce(result);
  const onResults = vi.fn();
  const file = new File(["image"], "rx.jpg", { type: "image/jpeg" });
  render(<MedicineCropReader file={file} onResults={onResults} />);
  fireEvent.click(screen.getByRole("button", { name: "1. Find text regions" }));
  const crop = await screen.findByRole("button", { name: "Select crop 2" });
  const read = screen.getByRole("button", {
    name: "2. Read selected medicine crops",
  });
  expect(read).toBeDisabled();
  expect(onResults).not.toHaveBeenCalled();
  fireEvent.click(crop);
  expect(read).toBeEnabled();
  fireEvent.click(read);
  await waitFor(() => expect(onResults).toHaveBeenCalledWith(result));
  expect(cropRequest).toHaveBeenNthCalledWith(
    2,
    "recognize-crops",
    file,
    [boxes[1]],
    expect.any(AbortSignal),
  );
});

it("preselects Gemini boxes and uses the trained-model crop endpoint for readings", async () => {
  const boxes = [[0.1, 0.2, 0.5, 0.3]];
  cropRequest
    .mockResolvedValueOnce({
      image: "data:image/jpeg;base64,test",
      boxes,
      source: "gemini",
    })
    .mockResolvedValueOnce({ regions: [{ text: "Model reading" }] });
  const onResults = vi.fn();
  const file = new File(["image"], "demo.jpg", { type: "image/jpeg" });
  render(<MedicineCropReader file={file} onResults={onResults} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Gemini: find medicine crops" }),
  );
  const box = await screen.findByRole("button", { name: "Select crop 1" });
  expect(box).toHaveAttribute("aria-pressed", "true");
  expect(onResults).not.toHaveBeenCalled();
  fireEvent.click(
    screen.getByRole("button", { name: "2. Read selected medicine crops" }),
  );
  await waitFor(() =>
    expect(onResults).toHaveBeenCalledWith({
      regions: [{ text: "Model reading" }],
    }),
  );
  expect(cropRequest).toHaveBeenLastCalledWith(
    "recognize-crops",
    file,
    boxes,
    expect.any(AbortSignal),
  );
});
