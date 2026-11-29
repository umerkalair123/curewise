import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import BranchListPanel from "@/features/exchange/components/BranchListPanel.jsx";
import CatalogueColumn from "@/features/exchange/components/CatalogueColumn.jsx";
import ShareCatalogueModal from "@/features/exchange/components/ShareCatalogueModal.jsx";
import PharmacyExchangePage from "@/features/exchange/pages/PharmacyExchangePage.jsx";

const mocks = vi.hoisted(() => ({
  showToast: vi.fn(),
  askMedicineQuestion: vi.fn().mockResolvedValue({
    status: "information",
    message: "Yes, this catalogue contains Amoxil 250mg (30 units) with expiry 2026-08.",
    conversation_id: "conv-123",
    sources: [],
  }),
  subscribeSharedCatalogues: vi.fn((uid, cb) => {
    cb({
      received: [],
      sent: [],
    });
    return () => {};
  }),
  getPartnerPharmacies: vi.fn().mockResolvedValue([
    {
      id: "pharm-f10",
      pharmacyName: "D.Watson (F-10 Branch)",
      fullName: "D.Watson F-10",
      city: "Islamabad",
      email: "f10@dwatson.pk",
    },
    {
      id: "pharm-shaheen",
      pharmacyName: "Shaheen Chemist",
      fullName: "Shaheen G-9",
      city: "Islamabad",
      email: "g9@shaheen.pk",
    },
  ]),
  shareDirectCatalogue: vi.fn(),
  deleteSharedCatalogue: vi.fn(),
  subscribeRequests: vi.fn((cb) => {
    cb([]);
    return () => {};
  }),
  subscribeDirectChat: vi.fn((convId, cb) => {
    cb([
      {
        id: "msg-1",
        text: "Shared Stock Catalogue: D.Watson F-10 Stock",
        senderName: "D.Watson (F-10 Branch)",
        senderId: "pharm-f10",
        type: "catalogue",
        catalogue: {
          title: "D.Watson F-10 Stock",
          senderName: "D.Watson (F-10 Branch)",
          senderCity: "Islamabad",
          note: "Here is our current inventory update",
          itemCount: 2,
          items: [
            {
              medicineName: "Panadol 500mg",
              genericName: "Paracetamol",
              form: "Tablet",
              quantity: 120,
              price: 50,
              expiryDate: "2026-12",
              batchNo: "PND-1",
            },
            {
              medicineName: "Amoxil 250mg",
              genericName: "Amoxicillin",
              form: "Capsule",
              quantity: 30,
              price: 180,
              expiryDate: "2026-08",
              batchNo: "AMX-2",
            },
          ],
        },
      },
    ]);
    return () => {};
  }),
  sendDirectMessage: vi.fn(),
}));

vi.mock("@/shared/context/ToastContext.jsx", () => ({
  useToast: () => ({ showToast: mocks.showToast }),
}));

vi.mock("@/features/auth/context/AuthContext.jsx", () => ({
  useAuth: () => ({
    userProfile: {
      uid: "pharm-current",
      role: "pharmacy",
      status: "active",
      pharmacyName: "D.Watson (Blue Area)",
      city: "Islamabad",
    },
  }),
}));

vi.mock("@/features/patient/services/awarenessService.js", () => ({
  askMedicineQuestion: mocks.askMedicineQuestion,
}));

vi.mock("@/features/exchange/services/inventoryService.js", async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    subscribeSharedCatalogues: mocks.subscribeSharedCatalogues,
    getPartnerPharmacies: mocks.getPartnerPharmacies,
    getUserBranches: mocks.getPartnerPharmacies,
    addUserBranch: vi.fn((uid, p) => Promise.resolve(p)),
    removeUserBranch: vi.fn(),
    shareDirectCatalogue: mocks.shareDirectCatalogue,
    deleteSharedCatalogue: mocks.deleteSharedCatalogue,
  };
});

vi.mock("@/features/exchange/services/exchangeService.js", () => ({
  subscribeRequests: mocks.subscribeRequests,
  closeRequest: vi.fn(),
  subscribeChat: vi.fn(() => () => {}),
  sendMessage: vi.fn(),
  getDirectConversationId: vi.fn((a, b) => [a, b].sort().join("_")),
  subscribeDirectChat: mocks.subscribeDirectChat,
  sendDirectMessage: mocks.sendDirectMessage,
}));

describe("3-Column Architecture: Branches | Chat | Catalogue & AI Search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const sampleCat = {
    id: "cat-1",
    title: "D.Watson F-10 Stock",
    note: "Antibiotics and pain relief stock",
    senderName: "D.Watson (F-10 Branch)",
    senderCity: "Islamabad",
    items: [
      {
        medicineName: "Panadol 500mg",
        genericName: "Paracetamol",
        form: "Tablet",
        quantity: 120,
        price: 50,
        expiryDate: "2026-12",
        batchNo: "PND-1",
      },
      {
        medicineName: "Amoxil 250mg",
        genericName: "Amoxicillin",
        form: "Capsule",
        quantity: 30,
        price: 180,
        expiryDate: "2026-08",
        batchNo: "AMX-2",
      },
    ],
  };

  describe("Column 3: CatalogueColumn", () => {
    it("displays Share Catalogue button at top, medicine list in middle, and search/AI at bottom", async () => {
      const handleOpenShare = vi.fn();

      render(
        <CatalogueColumn
          catalogue={sampleCat}
          activeBranch={{ pharmacyName: "D.Watson (F-10 Branch)", city: "Islamabad" }}
          onOpenShareModal={handleOpenShare}
        />,
      );

      // Top area
      expect(screen.getByRole("button", { name: /Share Catalogue/i })).toBeInTheDocument();
      expect(screen.getByText("D.Watson F-10 Stock")).toBeInTheDocument();

      // Center area (medicine list)
      expect(screen.getByText("Panadol 500mg")).toBeInTheDocument();
      expect(screen.getByText("120 units")).toBeInTheDocument();
      expect(screen.getByText("Amoxil 250mg")).toBeInTheDocument();

      // Bottom area: "search medicine from catalogue" (Matching user prototype)
      const searchBox = screen.getByPlaceholderText(/search medicine from catalogue…/i);
      expect(searchBox).toBeInTheDocument();

      // Type question and ask AI
      fireEvent.change(searchBox, { target: { value: "Do you have Amoxil in stock?" } });
      const askAiBtn = screen.getByRole("button", { name: /Ask AI/i });
      fireEvent.click(askAiBtn);

      await waitFor(() => {
        expect(mocks.askMedicineQuestion).toHaveBeenCalled();
        expect(screen.getByText(/Yes, this catalogue contains Amoxil 250mg/i)).toBeInTheDocument();
      });
    });
  });

  describe("BranchListPanel: 3 Columns Side-by-Side", () => {
    it("renders Column 1 (branches + add branch button), Column 2 (chat), and Column 3 (catalogue)", async () => {
      render(
        <BranchListPanel
          currentUser={{
            uid: "pharm-current",
            pharmacyName: "D.Watson (Blue Area)",
          }}
        />,
      );

      // Column 1: verify branch list and "add pharmacy to your pharmacy branches" button
      await waitFor(() => {
        expect(screen.getAllByText(/D.Watson \(F-10 Branch\)/i).length).toBeGreaterThan(0);
      });
      const addBranchBtn = screen.getByRole("button", {
        name: /add pharmacy to your pharmacy branches/i,
      });
      expect(addBranchBtn).toBeInTheDocument();

      // Column 2: verify chat message is present
      await waitFor(() => {
        expect(screen.getByText(/Shared Catalogue/i)).toBeInTheDocument();
      });

      // Column 3: verify Column 3 elements are visible side-by-side
      expect(screen.getByRole("button", { name: /Share Catalogue/i })).toBeInTheDocument();
      expect(screen.getByPlaceholderText(/search medicine from catalogue…/i)).toBeInTheDocument();
    });

    it("opens AddBranchModal when 'add pharmacy to your pharmacy branches' is clicked", async () => {
      render(
        <BranchListPanel
          currentUser={{
            uid: "pharm-current",
            pharmacyName: "D.Watson (Blue Area)",
          }}
        />,
      );

      const addBranchBtn = await screen.findByRole("button", {
        name: /add pharmacy to your pharmacy branches/i,
      });
      fireEvent.click(addBranchBtn);

      // Verify modal opens with search input and pharmacy directory
      await waitFor(() => {
        expect(screen.getByRole("heading", { name: /Add Pharmacy to Your Pharmacy Branches/i })).toBeInTheDocument();
        expect(screen.getByPlaceholderText(/Search by pharmacy name or city/i)).toBeInTheDocument();
      });
    });
  });

  describe("PharmacyExchangePage", () => {
    it("defaults to Branch Chat & Stock Sharing tab with the 3-column layout", async () => {
      render(<PharmacyExchangePage />);

      // Branch Chat is default tab
      expect(screen.getByText(/Branch Chat & Stock Sharing/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /add pharmacy to your pharmacy branches/i })).toBeInTheDocument();
    });
  });
});
