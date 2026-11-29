import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { vi, beforeEach, it, expect } from "vitest";
import AIAssistant from "./AIAssistant.jsx";
import {
  askMedicineQuestion,
  discardMedicineConversation,
} from "../services/awarenessService.js";
vi.mock("../services/awarenessService.js", () => ({
  askMedicineQuestion: vi.fn(),
  discardMedicineConversation: vi.fn(),
}));
beforeEach(() => {
  vi.clearAllMocks();
});
it("shows a scope refusal and passes the server conversation into follow-ups", async () => {
  askMedicineQuestion.mockResolvedValue({
    conversation_id: "session-one",
    status: "refused",
    message: "I cannot recommend medicines for symptoms.",
    sources: [],
  });
  render(<AIAssistant />);
  const input = screen.getByLabelText(
    "Ask a general medicine-information question",
  );
  fireEvent.change(input, { target: { value: "I have flu; which medicine?" } });
  fireEvent.click(
    screen.getByRole("button", { name: "Send medicine question" }),
  );
  await screen.findByText("I cannot recommend medicines for symptoms.");
  fireEvent.change(input, {
    target: { value: "What is paracetamol used for?" },
  });
  fireEvent.click(
    screen.getByRole("button", { name: "Send medicine question" }),
  );
  await waitFor(() =>
    expect(askMedicineQuestion).toHaveBeenLastCalledWith(
      "What is paracetamol used for?",
      "session-one",
      expect.any(AbortSignal),
    ),
  );
});
it("shows source-linked information and clears context only through a new conversation", async () => {
  askMedicineQuestion.mockResolvedValue({
    conversation_id: "session-two",
    status: "information",
    message: "General source fact",
    sources: [
      {
        title: "NHS medicine information",
        url: "https://www.nhs.uk/medicines/paracetamol-for-adults/",
      },
    ],
  });
  discardMedicineConversation.mockResolvedValue();
  render(<AIAssistant />);
  fireEvent.click(
    screen.getByRole("button", { name: "What is paracetamol used for?" }),
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Send medicine question" }),
  );
  await screen.findByText("General source fact");
  expect(
    screen.getByRole("link", { name: "NHS medicine information" }),
  ).toHaveAttribute(
    "href",
    "https://www.nhs.uk/medicines/paracetamol-for-adults/",
  );
  fireEvent.click(screen.getByRole("button", { name: "New conversation" }));
  await waitFor(() =>
    expect(discardMedicineConversation).toHaveBeenCalledWith("session-two"),
  );
  expect(screen.queryByText("General source fact")).not.toBeInTheDocument();
});
