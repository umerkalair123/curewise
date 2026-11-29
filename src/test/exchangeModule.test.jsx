import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import MarketplaceCard from "@/features/marketplace/components/MarketplaceCard.jsx";
import MarketplaceListingForm from "@/features/marketplace/components/MarketplaceListingForm.jsx";
import OwnerMarketplaceCard from "@/features/marketplace/components/OwnerMarketplaceCard.jsx";
import {
  normalizeMarketplaceListing,
  marketplaceOfferLabel,
} from "@/features/marketplace/domain/marketplaceFormatting.js";
import { validateMarketplaceListing } from "@/features/marketplace/domain/marketplaceValidation.js";

const medicineOffer = {
  postCategory: "medicine_offer",
  itemName: "Brufen 400mg",
  quantity: "20",
  expiryDate: "2030-12-31",
  condition: "sealed",
  offerType: "free",
  price: "",
  location: "Lahore",
  note: "",
};

describe("marketplace validation", () => {
  it.each(["sealed", "opened_partially_used"])(
    "accepts the %s medicine condition",
    (condition) => {
      expect(
        validateMarketplaceListing({ ...medicineOffer, condition }),
      ).toEqual({});
    },
  );

  it("keeps medicine Exchange simple", () => {
    expect(
      validateMarketplaceListing({
        ...medicineOffer,
        offerType: "exchange",
      }),
    ).toEqual({});
  });

  it("requires a sale price only when selling", () => {
    expect(
      validateMarketplaceListing({
        ...medicineOffer,
        offerType: "sell",
      }).price,
    ).toMatch(/required/i);
    expect(
      validateMarketplaceListing({
        ...medicineOffer,
        offerType: "sell",
        price: "450",
      }),
    ).toEqual({});
  });

  it("uses the exact future-expiry validation", () => {
    expect(
      validateMarketplaceListing({
        ...medicineOffer,
        expiryDate: "2020-01-01",
      }).expiryDate,
    ).toBe("Please enter a valid future expiry date.");
  });

  it("validates the short medicine request", () => {
    expect(
      validateMarketplaceListing({
        postCategory: "medicine_request",
        itemName: "Calpol",
        quantity: "2",
        location: "Karachi",
        note: "",
      }),
    ).toEqual({});
  });

  it("requires rent details for equipment only", () => {
    const equipment = {
      postCategory: "equipment",
      itemName: "Wheelchair",
      quantity: "",
      equipmentCategory: "wheelchair",
      condition: "good",
      offerType: "rent",
      rentPrice: "",
      rentPeriod: "",
      location: "Lahore",
      note: "",
    };
    expect(validateMarketplaceListing(equipment)).toMatchObject({
      rentPrice: expect.any(String),
      rentPeriod: "Required",
    });
    expect(
      validateMarketplaceListing({
        ...equipment,
        rentPrice: "900",
        rentPeriod: "week",
      }),
    ).toEqual({});
  });
});

describe("marketplace forms", () => {
  it("does not show Rent or exchange calculation fields for medicine", () => {
    render(
      <MarketplaceListingForm
        onSubmit={vi.fn()}
        postCategory="medicine_offer"
      />,
    );
    expect(screen.queryByLabelText("Rent")).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Exchange"));
    expect(screen.queryByLabelText(/price/i)).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/preferred exchange/i),
    ).not.toBeInTheDocument();
  });

  it("shows the opened medicine notice without a checklist", () => {
    render(
      <MarketplaceListingForm
        onSubmit={vi.fn()}
        postCategory="medicine_offer"
      />,
    );
    fireEvent.change(screen.getByLabelText(/medicine condition/i), {
      target: { value: "opened_partially_used" },
    });
    expect(
      screen.getByText(
        "Opened medicine. The receiver should verify its condition before accepting it.",
      ),
    ).toBeInTheDocument();
  });

  it("shows rent price and period only for equipment Rent", () => {
    render(
      <MarketplaceListingForm onSubmit={vi.fn()} postCategory="equipment" />,
    );
    fireEvent.click(screen.getByLabelText("Rent"));
    expect(screen.getByLabelText(/rent price/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/rent period/i)).toBeInTheDocument();
  });

  it("keeps the request form free of offer and expiry fields", () => {
    render(
      <MarketplaceListingForm
        onSubmit={vi.fn()}
        postCategory="medicine_request"
      />,
    );
    expect(screen.queryByText("Offer Type")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Expiry Date")).not.toBeInTheDocument();
    expect(screen.getByLabelText(/needed by date/i)).toBeInTheDocument();
  });
});

describe("marketplace cards and compatibility", () => {
  const listing = {
    id: "listing-1",
    ownerId: "owner-1",
    ownerName: "Ayesha K.",
    postCategory: "medicine_request",
    itemName: "Calpol",
    normalizedItemName: "calpol",
    quantity: 12,
    neededByDate: new Date("2030-12-31"),
    location: "Karachi",
    normalizedLocation: "karachi",
    status: "active",
    createdAt: new Date(),
    imageUrl: "",
    note: "Needed for the community clinic.",
  };

  it("renders a request with details and Chat actions", () => {
    render(
      <MemoryRouter>
        <MarketplaceCard listing={listing} onChat={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText("Medicine Request")).toBeInTheDocument();
    expect(screen.getByText("Calpol")).toBeInTheDocument();
    expect(screen.getByText("Ayesha K.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chat" })).toBeEnabled();
    expect(screen.getByRole("link", { name: "View Details" })).toHaveAttribute(
      "href",
      "/marketplace/listing/listing-1",
    );
  });

  it("shows owner management instead of Chat with yourself", () => {
    render(
      <MemoryRouter>
        <MarketplaceCard isOwner listing={listing} onChat={vi.fn()} />
      </MemoryRouter>,
    );
    expect(
      screen.queryByRole("button", { name: "Chat" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Manage Post" })).toBeEnabled();
  });

  it("shows pause, reserve, complete, edit, view and delete owner actions", () => {
    render(
      <MemoryRouter>
        <OwnerMarketplaceCard
          listing={listing}
          onDelete={vi.fn()}
          onEdit={vi.fn()}
          onStatus={vi.fn()}
        />
      </MemoryRouter>,
    );
    for (const name of ["View", "Edit", "Pause", "Reserve", "Complete"]) {
      expect(
        screen.getByRole(name === "View" ? "link" : "button", { name }),
      ).toBeEnabled();
    }
    expect(screen.getByRole("button", { name: "Delete Calpol" })).toBeEnabled();
  });

  it("normalizes existing medicine-only documents without migration", () => {
    expect(
      normalizeMarketplaceListing({
        id: "old-1",
        medicineName: "Brufen",
        normalizedMedicineName: "brufen",
        condition: "partially_used",
        status: "available",
      }),
    ).toMatchObject({
      postCategory: "medicine_offer",
      itemName: "Brufen",
      condition: "opened_partially_used",
      status: "active",
    });
    expect(marketplaceOfferLabel("rent")).toBe("For Rent");
  });
});
