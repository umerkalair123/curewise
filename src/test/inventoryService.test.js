import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  parseInventoryCSV,
  uploadPharmacyInventory,
} from "@/features/exchange/services/inventoryService.js";

vi.mock("firebase/firestore", () => {
  const mockBatch = {
    set: vi.fn(),
    delete: vi.fn(),
    commit: vi.fn().mockResolvedValue(undefined),
  };
  return {
    collection: vi.fn((...parts) => parts.slice(1).join("/")),
    doc: vi.fn((...parts) => parts.slice(1).join("/")),
    getDocs: vi.fn().mockResolvedValue({ empty: true, docs: [] }),
    limit: vi.fn(),
    orderBy: vi.fn(),
    query: vi.fn(() => "query"),
    serverTimestamp: vi.fn(() => "server-time"),
    where: vi.fn(),
    writeBatch: vi.fn(() => mockBatch),
  };
});
vi.mock("@/config/firebaseFirestore.js", () => ({ db: {} }));

import { writeBatch } from "firebase/firestore";

describe("Pharmacy Inventory Service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("parseInventoryCSV", () => {
    it("parses a standard CSV with canonical column headers", () => {
      const csv = `Medicine Name,Generic Name,Dosage Form,Available Quantity,Price (PKR),Expiry Date,Batch No
Panadol 500mg,Paracetamol,Tablet,150,45.00,2026-12,B-9021
Augmentin 625mg,Co-Amoxiclav,Tablet,40,320.00,2026-09,AUG-44`;

      const result = parseInventoryCSV(csv);
      expect(result.items).toHaveLength(2);
      expect(result.items[0]).toEqual({
        medicineName: "Panadol 500mg",
        genericName: "Paracetamol",
        form: "Tablet",
        quantity: 150,
        price: 45,
        expiryDate: "2026-12",
        batchNo: "B-9021",
      });
      expect(result.items[1].medicineName).toBe("Augmentin 625mg");
      expect(result.items[1].quantity).toBe(40);
    });

    it("parses local pharmacy POS aliases (e.g. Candela / MediStore format)", () => {
      const posCsv = `Item,Formula,Pack,Bal,MRP,Exp
Brufen 400mg,Ibuprofen,Tab,85,110,2027-01
Risek 20mg,Omeprazole,Cap,60,290,2026-11`;

      const result = parseInventoryCSV(posCsv);
      expect(result.items).toHaveLength(2);
      expect(result.items[0].medicineName).toBe("Brufen 400mg");
      expect(result.items[0].genericName).toBe("Ibuprofen");
      expect(result.items[0].quantity).toBe(85);
      expect(result.items[0].price).toBe(110);
      expect(result.items[1].medicineName).toBe("Risek 20mg");
    });

    it("handles quotes and commas inside cells cleanly", () => {
      const csv = `Product Name,Generic,Qty,Rate
"Augmentin (Amoxicillin, Clavulanate)",Co-Amox,25,350.50
"Ventolin 2mg (Inhaler)",Salbutamol,10,220`;

      const result = parseInventoryCSV(csv);
      expect(result.items).toHaveLength(2);
      expect(result.items[0].medicineName).toBe("Augmentin (Amoxicillin, Clavulanate)");
      expect(result.items[0].quantity).toBe(25);
      expect(result.items[0].price).toBe(350.5);
    });

    it("throws an error when no medicine name header is detected", () => {
      const invalidCsv = `Category,Quantity,Price
Antibiotics,10,200`;

      expect(() => parseInventoryCSV(invalidCsv)).toThrow(
        /Could not find a 'Medicine Name' or 'Item' column/,
      );
    });

    it("throws an error when file is empty or missing data rows", () => {
      expect(() => parseInventoryCSV("")).toThrow(/Empty or invalid/);
      expect(() => parseInventoryCSV("Medicine Name,Qty")).toThrow(
        /must have a header row and at least one item row/,
      );
    });
  });

  describe("uploadPharmacyInventory", () => {
    it("batches items and sets ownership fields", async () => {
      const user = {
        uid: "pharm-101",
        pharmacyName: "Shaheen Chemist",
        city: "Islamabad",
      };
      const items = [
        {
          medicineName: "Panadol",
          genericName: "Paracetamol",
          form: "Tablet",
          quantity: 100,
          price: 50,
          expiryDate: "2026-12",
          batchNo: "LOT-1",
        },
      ];

      const count = await uploadPharmacyInventory(user, items);
      expect(count).toBe(1);
      const batchInstance = writeBatch.mock.results[0].value;
      expect(batchInstance.set).toHaveBeenCalledTimes(1);
      const setCallArgs = batchInstance.set.mock.calls[0][1];
      expect(setCallArgs).toMatchObject({
        medicineName: "Panadol",
        pharmacyId: "pharm-101",
        pharmacyName: "Shaheen Chemist",
        city: "Islamabad",
        quantity: 100,
        price: 50,
      });
      expect(batchInstance.commit).toHaveBeenCalled();
    });
  });
});
