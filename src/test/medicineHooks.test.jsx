import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import useMedicineSearch from "@/features/medicines/hooks/useMedicineSearch.js";

const { searchMock } = vi.hoisted(() => ({ searchMock: vi.fn() }));

vi.mock("@/features/medicines/services/medicineRepository.js", () => ({
  searchMedicinesPage: searchMock,
}));

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

describe("useMedicineSearch", () => {
  it("ignores a stale response after a newer search completes", async () => {
    const first = deferred();
    const second = deferred();
    searchMock
      .mockReset()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { result } = renderHook(() => useMedicineSearch());

    let firstRequest;
    let secondRequest;
    act(() => {
      firstRequest = result.current.search("brufen");
      secondRequest = result.current.search("calpol");
    });

    await act(async () => {
      second.resolve({
        medicines: [{ id: "calpol", name: "Calpol" }],
        cursor: null,
        hasMore: false,
      });
      await secondRequest;
    });
    expect(result.current.medicine?.id).toBe("calpol");

    await act(async () => {
      first.resolve({
        medicines: [{ id: "brufen", name: "Brufen" }],
        cursor: null,
        hasMore: false,
      });
      await firstRequest;
    });
    expect(result.current.medicine?.id).toBe("calpol");
  });

  it("deduplicates matching medicines when loading another page", async () => {
    searchMock
      .mockReset()
      .mockResolvedValueOnce({
        medicines: [
          {
            id: "v004",
            normalizedName: "cw test diclofenac potassium 50 mg tablet v004",
            normalizedGenericName: "diclofenac potassium",
            strength: "50 mg",
            dosageForm: "Tablet",
            administrationRoute: "Oral",
            ingredients: [
              { name: "Diclofenac Potassium", amount: 50, unit: "mg" },
            ],
            isSynthetic: true,
          },
        ],
        cursor: { id: "page-1" },
        hasMore: true,
      })
      .mockResolvedValueOnce({
        medicines: [
          {
            id: "v005",
            normalizedName: "cw test diclofenac potassium 50 mg tablet v005",
            normalizedGenericName: "diclofenac potassium",
            strength: "50 mg",
            dosageForm: "Tablet",
            administrationRoute: "Oral",
            ingredients: [
              { name: "Diclofenac Potassium", amount: 50, unit: "mg" },
            ],
            isSynthetic: true,
          },
        ],
        cursor: null,
        hasMore: false,
      });

    const { result } = renderHook(() => useMedicineSearch());

    await act(async () => {
      await result.current.search("diclofenac");
    });
    await act(async () => {
      await result.current.loadMore();
    });

    expect(result.current.medicines.map((medicine) => medicine.id)).toEqual([
      "v004",
    ]);
  });
});
