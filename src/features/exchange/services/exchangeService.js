import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import {
  brandKey,
  formulasMatch,
  normalizeGenericFormula,
} from "../domain/formulaMatching.js";
import { PAKISTAN_SYNTHETIC_MEDICINES } from "@/features/medicines/data/pakistanSyntheticMedicines.js";
import { getStoredSandboxSession } from "@/features/auth/services/sandboxDemoService.js";
import {
  INITIAL_ISLAMABAD_DISTRIBUTOR_REQUESTS,
  INITIAL_ISLAMABAD_OFFERS_BY_REQ,
} from "../data/islamabadPharmaciesData.js";

const REQUESTS = "pharmacyRequests";
const MESSAGES = "pharmacyChats";

const LOCAL_REQ_KEY = "curewise_isb_requests_v1";
const LOCAL_OFFERS_KEY = "curewise_isb_offers_v1";
const LOCAL_REQ_CHAT_KEY = "curewise_isb_req_chats_v1";

const localListeners = new Set();
function notifyLocalChange() {
  localListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function isSandboxActive(idHint = "") {
  if (
    String(idHint).startsWith("sandbox-") ||
    String(idHint).startsWith("isb-")
  ) {
    return true;
  }
  return Boolean(getStoredSandboxSession());
}

function readLocalRequests() {
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_REQ_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return [...INITIAL_ISLAMABAD_DISTRIBUTOR_REQUESTS];
}

function writeLocalRequests(list) {
  try {
    globalThis.localStorage?.setItem(LOCAL_REQ_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  notifyLocalChange();
}

function readLocalOffersMap() {
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_OFFERS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    /* ignore */
  }
  return JSON.parse(JSON.stringify(INITIAL_ISLAMABAD_OFFERS_BY_REQ));
}

function writeLocalOffersMap(map) {
  try {
    globalThis.localStorage?.setItem(LOCAL_OFFERS_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
  notifyLocalChange();
}

function readLocalChatMap(storageKey) {
  try {
    const raw = globalThis.localStorage?.getItem(storageKey);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeLocalChatMap(storageKey, map) {
  try {
    globalThis.localStorage?.setItem(storageKey, JSON.stringify(map));
  } catch {
    /* ignore */
  }
  notifyLocalChange();
}

// Re-exported so existing callers keep importing formula helpers from here.
export { formulasMatch, normalizeGenericFormula };

export function subscribeRequests(callback, onError) {
  if (isSandboxActive()) {
    const emit = () => {
      const open = readLocalRequests().filter((r) => r.status === "open");
      callback(open);
    };
    emit();
    localListeners.add(emit);
    return () => localListeners.delete(emit);
  }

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

export function subscribeMyPharmacyRequests(pharmacyUid, callback, onError) {
  if (!pharmacyUid) {
    callback([]);
    return () => {};
  }
  if (isSandboxActive(pharmacyUid)) {
    const emit = () => {
      const mine = readLocalRequests().filter(
        (r) => r.postedBy === pharmacyUid,
      );
      callback(mine);
    };
    emit();
    localListeners.add(emit);
    return () => localListeners.delete(emit);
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

export const URGENCY_LEVELS = ["normal", "urgent", "critical"];

export class RequestValidationError extends Error {
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

/** Whole-number quantity between 1 and 100,000, or a validation error. */
export function parseRequestQuantity(quantity) {
  const text = String(quantity ?? "").trim();
  const value = Number(text);
  if (!/^\d+$/.test(text) || value < 1 || value > 100000) {
    throw new RequestValidationError(
      "Enter a whole-number quantity between 1 and 100,000.",
      "invalid-quantity",
    );
  }
  return value;
}

function findDuplicateOpenRequest(requests, { postedBy, medicineName, genericFormula }) {
  return requests.find(
    (r) =>
      r.postedBy === postedBy &&
      r.status === "open" &&
      (formulasMatch(r.genericFormula, genericFormula) ||
        brandKey(r.medicineName) === brandKey(medicineName)),
  );
}

async function loadOpenRequestsFor(postedBy) {
  if (isSandboxActive(postedBy)) return readLocalRequests();
  try {
    const snap = await getDocs(
      query(
        collection(db, REQUESTS),
        where("postedBy", "==", postedBy),
        where("status", "==", "open"),
      ),
    );
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch {
    return []; // duplicate check is best effort when offline
  }
}

/**
 * Demo distributor offer for sandbox mode: a registered Pakistani brand with the
 * same formula (preferring a different brand, as in a real shortage), priced at
 * ~82% of its retail price. No offer is invented for medicines outside the database.
 */
function demoDistributorOffer(requestId, { medicineName, genericFormula, quantity, unit }) {
  const equivalents = PAKISTAN_SYNTHETIC_MEDICINES.filter((m) =>
    formulasMatch(genericFormula, `${m.genericName} ${m.strengthText}`),
  );
  const pick =
    equivalents.find((m) => brandKey(m.name) !== brandKey(medicineName)) ||
    equivalents[0];
  if (!pick) return null;
  return {
    id: `isb-auto-offer-${Date.now()}`,
    offeredMedicineName: `${pick.name} (${pick.manufacturerName})`,
    genericFormula: [pick.genericName, pick.strengthText].filter(Boolean).join(" "),
    availableQuantity: String(quantity),
    unit,
    pricePerUnit: String(Math.max(1, Math.round(pick.price * 0.82))),
    notes:
      "Demo offer from the Islamabad sandbox distributor: same active formula, Form 2A warranty and batch expiry verification on dispatch.",
    distributorId: "sandbox-distributor-pk",
    distributorName: "Premier Pharma Distribution (I-9 Islamabad)",
    dslLicenseNumber: "DSL-ISB-44210",
    city: "Islamabad",
    status: "pending",
    isDemoOffer: true,
    createdAtIso: new Date().toISOString(),
  };
}

export async function postRequest({
  medicineName,
  genericFormula = "",
  quantity,
  unit,
  notes,
  urgency = "normal",
  postedBy,
  pharmacyName,
  city,
}) {
  const cleanName = String(medicineName || "").trim();
  const trimmedFormula = String(genericFormula || "").trim();
  if (!cleanName || !trimmedFormula) {
    throw new RequestValidationError(
      "Enter both the medicine name and its generic formula.",
      "missing-fields",
    );
  }
  const qty = parseRequestQuantity(quantity);
  const level = URGENCY_LEVELS.includes(urgency) ? urgency : "normal";
  const cleanUnit = unit || "boxes";

  const duplicate = findDuplicateOpenRequest(await loadOpenRequestsFor(postedBy), {
    postedBy,
    medicineName: cleanName,
    genericFormula: trimmedFormula,
  });
  if (duplicate) {
    throw new RequestValidationError(
      `You already have an open request for ${duplicate.medicineName} (${duplicate.genericFormula}). Close it or wait for offers before posting again.`,
      "duplicate-request",
    );
  }

  if (isSandboxActive(postedBy)) {
    const newId = `isb-req-${Date.now()}`;
    const entry = {
      id: newId,
      medicineName: cleanName,
      genericFormula: trimmedFormula,
      normalizedFormula: normalizeGenericFormula(trimmedFormula),
      quantity: String(qty),
      unit: cleanUnit,
      notes: notes || "",
      urgency: level,
      postedBy,
      pharmacyName: pharmacyName || "Islamabad Pharmacy",
      city: city || "Islamabad",
      status: "open",
      createdAtIso: new Date().toISOString(),
    };
    writeLocalRequests([entry, ...readLocalRequests()]);

    const offer = demoDistributorOffer(newId, {
      medicineName: cleanName,
      genericFormula: trimmedFormula,
      quantity: qty,
      unit: cleanUnit,
    });
    if (offer) {
      const offersMap = readLocalOffersMap();
      offersMap[newId] = [offer];
      writeLocalOffersMap(offersMap);
    }
    return newId;
  }

  const docRef = await addDoc(collection(db, REQUESTS), {
    medicineName: cleanName,
    genericFormula: trimmedFormula,
    normalizedFormula: normalizeGenericFormula(trimmedFormula),
    quantity: String(qty),
    unit: cleanUnit,
    notes: notes || "",
    urgency: level,
    postedBy,
    pharmacyName,
    city,
    status: "open",
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

/** Sandbox bookkeeping: the accepted offer's stock was received into the catalogue. */
export function markOfferReceived(requestId, offerId) {
  if (!isSandboxActive(requestId)) return;
  const offersMap = readLocalOffersMap();
  offersMap[requestId] = (offersMap[requestId] || []).map((o) =>
    o.id === offerId ? { ...o, receivedAtIso: new Date().toISOString() } : o,
  );
  writeLocalOffersMap(offersMap);
}

export async function closeRequest(requestId) {
  if (isSandboxActive(requestId)) {
    const updated = readLocalRequests().map((r) =>
      r.id === requestId ? { ...r, status: "closed" } : r,
    );
    writeLocalRequests(updated);
    return;
  }
  await updateDoc(doc(db, REQUESTS, requestId), { status: "closed" });
}

export function subscribeOffers(requestId, callback, onError) {
  if (!requestId) {
    callback([]);
    return () => {};
  }
  if (isSandboxActive(requestId)) {
    const emit = () => {
      callback(readLocalOffersMap()[requestId] || []);
    };
    emit();
    localListeners.add(emit);
    return () => localListeners.delete(emit);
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

  if (isSandboxActive(requestId) || isSandboxActive(distributorId)) {
    const offersMap = readLocalOffersMap();
    const nextOffer = {
      id: `isb-offer-${Date.now()}`,
      offeredMedicineName: offeredMedicineName.trim(),
      genericFormula: genericFormula.trim(),
      normalizedFormula: normalizeGenericFormula(genericFormula),
      availableQuantity: String(availableQuantity || "").trim(),
      unit,
      pricePerUnit: String(pricePerUnit || "").trim(),
      notes: notes.trim(),
      distributorId,
      distributorName: distributorName || "Islamabad Distributor",
      dslLicenseNumber: dslLicenseNumber || "DSL-ISB-44210",
      city: city || "Islamabad",
      status: "pending",
      createdAtIso: new Date().toISOString(),
    };
    offersMap[requestId] = [...(offersMap[requestId] || []), nextOffer];
    writeLocalOffersMap(offersMap);
    return;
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
  if (isSandboxActive(requestId)) {
    const offersMap = readLocalOffersMap();
    offersMap[requestId] = (offersMap[requestId] || []).map((o) =>
      o.id === offerId ? { ...o, status } : o,
    );
    writeLocalOffersMap(offersMap);
    return;
  }
  await updateDoc(doc(db, REQUESTS, requestId, "offers", offerId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export function subscribeChat(requestId, callback, onError) {
  if (isSandboxActive(requestId)) {
    const emit = () => {
      callback(readLocalChatMap(LOCAL_REQ_CHAT_KEY)[requestId] || []);
    };
    emit();
    localListeners.add(emit);
    return () => localListeners.delete(emit);
  }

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
  if (isSandboxActive(requestId) || isSandboxActive(senderId)) {
    const map = readLocalChatMap(LOCAL_REQ_CHAT_KEY);
    const msg = {
      id: `chat-${Date.now()}`,
      text: text?.trim() || "",
      senderName: senderName || "Partner",
      senderId,
      senderRole,
      type,
      catalogue,
      createdAt: new Date().toISOString(),
    };
    map[requestId] = [...(map[requestId] || []), msg];
    writeLocalChatMap(LOCAL_REQ_CHAT_KEY, map);
    return;
  }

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
