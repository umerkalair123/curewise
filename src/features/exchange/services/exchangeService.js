import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";

const REQUESTS = "pharmacyRequests";
const MESSAGES = "pharmacyChats";

/**
 * Normalizes a medicine generic formula (active salt) for comparison.
 * Strips dosage units/punctuation noise while preserving active ingredient words.
 */
export function normalizeGenericFormula(formula = "") {
  return String(formula)
    .toLowerCase()
    .replace(/[^a-z0-9\s+/]/g, " ")
    .replace(/[+/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractSaltWords(formula = "") {
  const stopWords = new Set([
    "mg",
    "ml",
    "mcg",
    "gm",
    "g",
    "iu",
    "usp",
    "bp",
    "ip",
    "acid",
    "hcl",
    "sodium",
    "potassium",
    "hydrate",
    "trihydrate",
    "tablet",
    "tablets",
    "capsule",
    "capsules",
    "syrup",
    "injection",
  ]);
  return normalizeGenericFormula(formula)
    .split(" ")
    .filter((token) => token.length >= 3 && !/^\d+$/.test(token) && !stopWords.has(token));
}

/**
 * Checks whether an offered medicine's generic formula matches the requested generic formula.
 */
export function formulasMatch(requestFormula = "", offeredFormula = "") {
  const normReq = normalizeGenericFormula(requestFormula);
  const normOff = normalizeGenericFormula(offeredFormula);
  if (!normReq || !normOff) return false;
  if (normReq === normOff) return true;
  if (normReq.includes(normOff) || normOff.includes(normReq)) return true;

  const reqSalts = extractSaltWords(requestFormula);
  const offSalts = new Set(extractSaltWords(offeredFormula));
  if (reqSalts.length === 0 || offSalts.size === 0) return false;

  return reqSalts.every((salt) => offSalts.has(salt));
}

/**
 * Subscribes to all open pharmacy medicine requests (for verified Distributors & Admins).
 */
export function subscribeRequests(callback, onError) {
  const q = query(
    collection(db, REQUESTS),
    where("status", "==", "open"),
    orderBy("createdAt", "desc"),
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError,
  );
}

/**
 * Subscribes only to requests posted by a specific pharmacy (so pharmacies only see their own requests).
 */
export function subscribeMyPharmacyRequests(pharmacyUid, callback, onError) {
  if (!pharmacyUid) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, REQUESTS),
    where("postedBy", "==", pharmacyUid),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
      callback(items);
    },
    onError,
  );
}

export async function postRequest({
  medicineName,
  genericFormula = "",
  quantity,
  unit,
  notes,
  postedBy,
  pharmacyName,
  city,
}) {
  const trimmedFormula = genericFormula.trim();
  const docRef = await addDoc(collection(db, REQUESTS), {
    medicineName,
    genericFormula: trimmedFormula,
    normalizedFormula: normalizeGenericFormula(trimmedFormula),
    quantity,
    unit,
    notes,
    postedBy,
    pharmacyName,
    city,
    status: "open",
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function closeRequest(requestId) {
  await updateDoc(doc(db, REQUESTS, requestId), { status: "closed" });
}

// ─────────────────────────────────────────────────────────────────────────────
// DISTRIBUTOR GENERIC-FORMULA OFFERS ON PHARMACY REQUESTS
// ─────────────────────────────────────────────────────────────────────────────

export function subscribeOffers(requestId, callback, onError) {
  if (!requestId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, REQUESTS, requestId, "offers"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError,
  );
}

export async function submitDistributorOffer(
  requestId,
  {
    offeredMedicineName,
    genericFormula,
    requestGenericFormula,
    availableQuantity,
    unit = "boxes",
    pricePerUnit = "",
    notes = "",
    distributorId,
    distributorName,
    dslLicenseNumber = "",
    city = "",
  },
) {
  if (!requestId) throw new Error("Missing request ID.");
  if (!offeredMedicineName?.trim()) {
    throw new Error("Please enter the offered medicine brand/name.");
  }
  if (!genericFormula?.trim()) {
    throw new Error("Please confirm the medicine's generic formula.");
  }
  if (
    requestGenericFormula &&
    !formulasMatch(requestGenericFormula, genericFormula)
  ) {
    throw new Error(
      `Generic formula must match the requested formula (${requestGenericFormula}).`,
    );
  }

  await addDoc(collection(db, REQUESTS, requestId, "offers"), {
    offeredMedicineName: offeredMedicineName.trim(),
    genericFormula: genericFormula.trim(),
    normalizedFormula: normalizeGenericFormula(genericFormula),
    availableQuantity: String(availableQuantity || "").trim(),
    unit,
    pricePerUnit: String(pricePerUnit || "").trim(),
    notes: notes.trim(),
    distributorId,
    distributorName: distributorName || "Distributor",
    dslLicenseNumber: dslLicenseNumber || "",
    city: city || "",
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

export async function updateOfferStatus(requestId, offerId, status) {
  await updateDoc(doc(db, REQUESTS, requestId, "offers", offerId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// REQUEST CHAT (DISTRIBUTORS ↔ POSTING PHARMACY)
// ─────────────────────────────────────────────────────────────────────────────

export function subscribeChat(requestId, callback, onError) {
  const q = query(
    collection(db, MESSAGES, requestId, "messages"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError,
  );
}

export async function sendMessage(
  requestId,
  {
    text,
    senderName,
    senderId,
    senderRole = "pharmacy",
    type = "text",
    catalogue = null,
  },
) {
  const payload = {
    text: text?.trim() || "",
    senderName: senderName || "Partner",
    senderId,
    senderRole,
    type,
    createdAt: serverTimestamp(),
  };
  if (catalogue) {
    payload.catalogue = catalogue;
  }
  await addDoc(collection(db, MESSAGES, requestId, "messages"), payload);
}

// ─────────────────────────────────────────────────────────────────────────────
// DIRECT 1-TO-1 BRANCH & PHARMACY CHAT
// ─────────────────────────────────────────────────────────────────────────────

const DIRECT_CHATS = "pharmacyDirectChats";

/**
 * Returns a deterministic conversation ID for any two pharmacy user IDs.
 */
export function getDirectConversationId(uidA, uidB) {
  if (!uidA || !uidB) return "";
  return [uidA, uidB].sort().join("_");
}

/**
 * Subscribes to real-time direct chat messages between two branches/pharmacies.
 */
export function subscribeDirectChat(convId, callback, onError) {
  if (!convId) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, DIRECT_CHATS, convId, "messages"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    onError,
  );
}

/**
 * Sends a direct message to a partner pharmacy/branch.
 * Supports text messages and in-chat catalogue sharing.
 */
export async function sendDirectMessage(
  convId,
  { text, senderName, senderId, type = "text", catalogue = null },
) {
  if (!convId) return;
  const payload = {
    text: text?.trim() || "",
    senderName: senderName || "Pharmacy",
    senderId,
    type,
    createdAt: serverTimestamp(),
  };
  if (catalogue) {
    payload.catalogue = catalogue;
  }
  await addDoc(collection(db, DIRECT_CHATS, convId, "messages"), payload);
}
