import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";

const INVENTORY_COLLECTION = "pharmacyInventories";

/**
 * Standard column aliases recognized from pharmacy POS exports (Candela, MediStore, PharmaPOS, Excel).
 */
const FIELD_ALIASES = {
  medicineName: [
    "medicine",
    "medicinename",
    "item",
    "itemname",
    "product",
    "productname",
    "brand",
    "description",
    "name",
  ],
  genericName: [
    "generic",
    "genericname",
    "formula",
    "composition",
    "molecule",
    "activeingredient",
  ],
  form: ["form", "dosageform", "type", "pack", "packaging"],
  quantity: ["qty", "quantity", "stock", "currentstock", "bal", "balance", "available", "units"],
  price: [
    "price",
    "rate",
    "tp",
    "tradeprice",
    "mrp",
    "retail",
    "retailprice",
    "unitprice",
    "cost",
  ],
  expiryDate: ["expiry", "expirydate", "exp", "expdate", "validthru"],
  batchNo: ["batch", "batchno", "batchnumber", "lot", "lotno"],
};

/**
 * Parses a raw line of CSV handling quotes and delimiters.
 */
function parseCSVLine(line, delimiter = ",") {
  const values = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' || char === "'") {
      if (inQuotes && line[i + 1] === char) {
        current += char;
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      values.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  values.push(current.trim());
  return values;
}

/**
 * Detects whether the delimiter is comma, tab, or semicolon.
 */
function detectDelimiter(headerLine) {
  const commas = (headerLine.match(/,/g) || []).length;
  const tabs = (headerLine.match(/\t/g) || []).length;
  const semis = (headerLine.match(/;/g) || []).length;

  if (tabs > commas && tabs > semis) return "\t";
  if (semis > commas && semis > tabs) return ";";
  return ",";
}

/**
 * Matches a header string to one of our target field keys.
 */
function normalizeHeaderKey(rawHeader) {
  const clean = rawHeader.toLowerCase().replace(/[^a-z0-9]/g, "");

  // Exact alias match first
  for (const [canonicalField, aliases] of Object.entries(FIELD_ALIASES)) {
    if (aliases.includes(clean)) {
      return canonicalField;
    }
  }

  // Substring / smart fallback matching
  if (clean.includes("medicine") || clean.includes("product") || clean.includes("brand") || clean.includes("item")) {
    return "medicineName";
  }
  if (clean.includes("generic") || clean.includes("formula") || clean.includes("molecule")) {
    return "genericName";
  }
  if (clean.includes("qty") || clean.includes("quantity") || clean.includes("stock") || clean.includes("balance")) {
    return "quantity";
  }
  if (clean.includes("price") || clean.includes("rate") || clean.includes("cost") || clean.includes("mrp") || clean.includes("tp")) {
    return "price";
  }
  if (clean.includes("exp")) {
    return "expiryDate";
  }
  if (clean.includes("batch") || clean.includes("lot")) {
    return "batchNo";
  }
  if (clean.includes("form") || clean.includes("pack")) {
    return "form";
  }

  return null;
}

/**
 * Parses raw CSV text into a structured list of pharmacy inventory items.
 */
export function parseInventoryCSV(csvText) {
  if (!csvText || typeof csvText !== "string") {
    throw new Error("Empty or invalid file content.");
  }

  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error("CSV file must have a header row and at least one item row.");
  }

  const delimiter = detectDelimiter(lines[0]);
  const rawHeaders = parseCSVLine(lines[0], delimiter);
  const headerMap = {};

  rawHeaders.forEach((h, index) => {
    const field = normalizeHeaderKey(h);
    if (field) {
      headerMap[index] = field;
    }
  });

  const recognizedFields = Object.values(headerMap);
  if (!recognizedFields.includes("medicineName")) {
    throw new Error(
      "Could not find a 'Medicine Name' or 'Item' column. Please check your file headers.",
    );
  }

  const items = [];
  const warnings = [];

  for (let i = 1; i < lines.length; i++) {
    const rowValues = parseCSVLine(lines[i], delimiter);
    if (rowValues.length === 0 || rowValues.every((v) => !v)) continue;

    const item = {
      medicineName: "",
      genericName: "",
      form: "Tablet",
      quantity: 0,
      price: null,
      expiryDate: "",
      batchNo: "",
    };

    rowValues.forEach((val, idx) => {
      const field = headerMap[idx];
      if (!field) return;

      if (field === "quantity") {
        const parsedQty = parseInt(val.replace(/[^0-9]/g, ""), 10);
        item.quantity = isNaN(parsedQty) ? 1 : parsedQty;
      } else if (field === "price") {
        const parsedPrice = parseFloat(val.replace(/[^0-9.]/g, ""));
        item.price = isNaN(parsedPrice) ? null : parsedPrice;
      } else {
        item[field] = val;
      }
    });

    if (item.medicineName) {
      items.push(item);
    } else {
      warnings.push(`Row ${i + 1} ignored: missing medicine name.`);
    }
  }

  return { items, warnings, totalRows: lines.length - 1 };
}

/**
 * Generates and triggers download of a ready-to-use CSV template.
 */
export function downloadSampleCSVTemplate() {
  const sampleContent =
    `Medicine Name,Generic Name,Dosage Form,Available Quantity,Price (PKR),Expiry Date,Batch No\n` +
    `Panadol 500mg,Paracetamol,Tablet,150,45.00,2026-12,B-9021\n` +
    `Augmentin 625mg,Co-Amoxiclav,Tablet,40,320.00,2026-09,AUG-44\n` +
    `Brufen 400mg,Ibuprofen,Tablet,85,110.00,2027-01,BF-109\n` +
    `Amoxil 250mg/5ml,Amoxicillin,Syrup,25,185.00,2026-07,AMX-8\n` +
    `Risek 20mg,Omeprazole,Capsule,60,290.00,2026-11,RSK-31\n` +
    `Zyrtec 10mg,Cetirizine,Tablet,120,80.00,2027-04,ZYR-77\n`;

  const blob = new Blob([sampleContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "curewise_pharmacy_inventory_template.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Bulk uploads parsed items into Firestore for the current pharmacy.
 */
export async function uploadPharmacyInventory(pharmacyUser, items) {
  if (!pharmacyUser?.uid) {
    throw new Error("Authenticated pharmacy account required.");
  }
  if (!items || items.length === 0) {
    throw new Error("No items provided for upload.");
  }

  // 1. Delete existing inventory for this pharmacy in batches
  const existingQuery = query(
    collection(db, INVENTORY_COLLECTION),
    where("pharmacyId", "==", pharmacyUser.uid),
  );
  const existingSnap = await getDocs(existingQuery);

  if (!existingSnap.empty) {
    const deleteBatch = writeBatch(db);
    existingSnap.docs.forEach((docSnap) => {
      deleteBatch.delete(docSnap.ref);
    });
    await deleteBatch.commit();
  }

  // 2. Insert new inventory items in batches (Firestore limit: 500 ops per batch)
  const BATCH_SIZE = 400;
  for (let i = 0; i < items.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    const chunk = items.slice(i, i + BATCH_SIZE);

    chunk.forEach((item) => {
      const docRef = doc(collection(db, INVENTORY_COLLECTION));
      batch.set(docRef, {
        medicineName: item.medicineName,
        genericName: item.genericName || "",
        form: item.form || "Tablet",
        quantity: Number(item.quantity) || 0,
        price: item.price !== null ? Number(item.price) : null,
        expiryDate: item.expiryDate || "",
        batchNo: item.batchNo || "",
        pharmacyId: pharmacyUser.uid,
        pharmacyName: pharmacyUser.pharmacyName || pharmacyUser.fullName || "Pharmacy",
        city: pharmacyUser.city || "Islamabad",
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  }

  return items.length;
}

/**
 * Fetches all inventory items uploaded by a specific pharmacy.
 */
export async function getPharmacyInventory(pharmacyId) {
  const q = query(
    collection(db, INVENTORY_COLLECTION),
    where("pharmacyId", "==", pharmacyId),
    orderBy("medicineName", "asc"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Clears all uploaded inventory for the given pharmacy.
 */
export async function clearPharmacyInventory(pharmacyId) {
  const q = query(
    collection(db, INVENTORY_COLLECTION),
    where("pharmacyId", "==", pharmacyId),
  );
  const snap = await getDocs(q);
  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}

/**
 * Searches and browses catalogue items across all pharmacies or a specific pharmacy.
 */
export async function browsePharmacyCatalogues({ searchQuery = "", cityFilter = "All" } = {}) {
  const q = query(
    collection(db, INVENTORY_COLLECTION),
    orderBy("updatedAt", "desc"),
    limit(300),
  );
  const snap = await getDocs(q);
  let results = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  if (cityFilter && cityFilter !== "All") {
    results = results.filter(
      (item) => item.city?.toLowerCase() === cityFilter.toLowerCase(),
    );
  }

  if (searchQuery.trim()) {
    const term = searchQuery.toLowerCase().trim();
    results = results.filter(
      (item) =>
        item.medicineName?.toLowerCase().includes(term) ||
        item.genericName?.toLowerCase().includes(term) ||
        item.pharmacyName?.toLowerCase().includes(term),
    );
  }

  return results;
}

// ─────────────────────────────────────────────────────────────────────────────
// TARGETED PHARMACY-TO-PHARMACY & BRANCH SHARING
// ─────────────────────────────────────────────────────────────────────────────

const SHARED_CATALOGUES_COLLECTION = "sharedCatalogues";

/**
 * Fetches all registered pharmacies in the network (except the current user)
 * to populate the branch/partner selector.
 */
export async function getPartnerPharmacies(currentUserId) {
  const q = query(
    collection(db, "users"),
    where("role", "==", "pharmacy"),
    orderBy("createdAt", "desc"),
  );
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((u) => u.id !== currentUserId && u.status !== "removed");
}

const BRANCHES_SUBCOLLECTION = "branches";

/**
 * Gets the connected branch pharmacies for the current user.
 */
export async function getUserBranches(currentUserId) {
  if (!currentUserId) return [];
  try {
    const q = query(
      collection(db, "users", currentUserId, BRANCHES_SUBCOLLECTION),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
  } catch (err) {
    if (import.meta.env.DEV) console.warn("Failed to load user branches from Firestore:", err);
  }

  // Fallback: load partner pharmacies from network
  return getPartnerPharmacies(currentUserId);
}

/**
 * Adds a pharmacy to the user's connected branches.
 */
export async function addUserBranch(currentUserId, branchPharmacy) {
  if (!currentUserId || !branchPharmacy?.id) return;
  const docRef = doc(db, "users", currentUserId, BRANCHES_SUBCOLLECTION, branchPharmacy.id);
  const data = {
    id: branchPharmacy.id,
    pharmacyName: branchPharmacy.pharmacyName || branchPharmacy.fullName || "Pharmacy",
    fullName: branchPharmacy.fullName || branchPharmacy.pharmacyName || "Pharmacy",
    city: branchPharmacy.city || "Pakistan",
    status: branchPharmacy.status || "active",
    addedAt: serverTimestamp(),
  };
  await setDoc(docRef, data);
  return data;
}

/**
 * Removes a pharmacy from the user's connected branches.
 */
export async function removeUserBranch(currentUserId, branchId) {
  if (!currentUserId || !branchId) return;
  await deleteDoc(doc(db, "users", currentUserId, BRANCHES_SUBCOLLECTION, branchId));
}

/**
 * Creates a direct, private catalogue share between sender and a specific target pharmacy/branch.
 */
export async function shareDirectCatalogue({
  senderUser,
  recipientPharmacy,
  title,
  note = "",
  items = [],
}) {
  if (!senderUser?.uid) {
    throw new Error("Authenticated sender pharmacy required.");
  }
  if (!recipientPharmacy?.id) {
    throw new Error("Please select a target pharmacy or branch to share with.");
  }
  if (!items || items.length === 0) {
    throw new Error("No medicines provided to share.");
  }

  const payload = {
    title:
      title?.trim() ||
      `${senderUser.pharmacyName || senderUser.fullName || "Pharmacy"} Stock Catalogue`,
    note: note.trim(),
    senderId: senderUser.uid,
    senderName: senderUser.pharmacyName || senderUser.fullName || "Pharmacy",
    senderCity: senderUser.city || "Islamabad",
    recipientId: recipientPharmacy.id,
    recipientName:
      recipientPharmacy.pharmacyName ||
      recipientPharmacy.fullName ||
      "Partner Pharmacy",
    recipientCity: recipientPharmacy.city || "",
    itemCount: items.length,
    items,
    status: "active",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const docRef = await addDoc(collection(db, SHARED_CATALOGUES_COLLECTION), payload);
  return { id: docRef.id, ...payload };
}

/**
 * Real-time listener for catalogues shared directly with or by the current pharmacy.
 */
export function subscribeSharedCatalogues(userId, callback, onError) {
  if (!userId) {
    callback({ received: [], sent: [] });
    return () => {};
  }

  const qReceived = query(
    collection(db, SHARED_CATALOGUES_COLLECTION),
    where("recipientId", "==", userId),
    orderBy("createdAt", "desc"),
  );

  const qSent = query(
    collection(db, SHARED_CATALOGUES_COLLECTION),
    where("senderId", "==", userId),
    orderBy("createdAt", "desc"),
  );

  let received = [];
  let sent = [];

  const unsubReceived = onSnapshot(
    qReceived,
    (snap) => {
      received = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback({ received, sent });
    },
    onError,
  );

  const unsubSent = onSnapshot(
    qSent,
    (snap) => {
      sent = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback({ received, sent });
    },
    onError,
  );

  return () => {
    unsubReceived();
    unsubSent();
  };
}

/**
 * Removes or revokes a previously shared catalogue.
 */
export async function deleteSharedCatalogue(catalogueId) {
  await deleteDoc(doc(db, SHARED_CATALOGUES_COLLECTION, catalogueId));
}
