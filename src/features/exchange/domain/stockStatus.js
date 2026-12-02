import { isExpiredStock } from "./formulaMatching.js";

export const LOW_STOCK_THRESHOLD = 5;
export const EXPIRING_SOON_DAYS = 90;

/** Last valid day of a "2027-06" / "2027-06-30" expiry, or null when unknown. */
export function expiryEnd(expiryDate) {
  const match = /^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(String(expiryDate || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  return match[3]
    ? new Date(year, month, Number(match[3]), 23, 59, 59)
    : new Date(year, month + 1, 0, 23, 59, 59);
}

export const DEFAULT_REORDER_QUANTITY = 20;

/** The pharmacy's own reorder level for an item, or the default threshold. */
export function reorderLevelOf(item) {
  const value = item?.reorderLevel;
  return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value))
    ? Number(value)
    : LOW_STOCK_THRESHOLD;
}

export function reorderQuantityOf(item) {
  const value = Number(item?.reorderQuantity);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : DEFAULT_REORDER_QUANTITY;
}

/** "expired" | "out_of_stock" | "low_stock" | "expiring_soon" | "ok" */
export function stockStatusOf(item, now = new Date()) {
  if (isExpiredStock(item?.expiryDate, now)) return "expired";
  const quantity = Number(item?.quantity ?? 0);
  if (quantity <= 0) return "out_of_stock";
  if (quantity <= reorderLevelOf(item)) return "low_stock";
  const end = expiryEnd(item?.expiryDate);
  if (end && end - now <= EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000) {
    return "expiring_soon";
  }
  return "ok";
}

export function classifyStock(items, now = new Date()) {
  const groups = {
    out_of_stock: [],
    low_stock: [],
    expiring_soon: [],
    expired: [],
  };
  (items || []).forEach((item) => {
    const status = stockStatusOf(item, now);
    if (groups[status]) groups[status].push(item);
  });
  return groups;
}
