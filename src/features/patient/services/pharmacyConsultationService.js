import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import { getSandboxCatalogueItems } from "@/features/auth/services/sandboxDemoService.js";
import {
  isAvailableStock,
  matchCatalogueItem,
} from "@/features/exchange/domain/formulaMatching.js";
import { LOW_STOCK_THRESHOLD } from "@/features/exchange/domain/stockStatus.js";
import { getPharmacyInventory } from "@/features/exchange/services/inventoryService.js";
import {
  getAllIslamabadCataloguesFlat,
  ISLAMABAD_TEST_PHARMACIES,
} from "@/features/exchange/data/islamabadPharmaciesData.js";
import { recordDemandSignal } from "@/shared/services/demandSignalService.js";
import {
  addLocalNotification,
  createNotification,
} from "@/shared/services/notificationService.js";

const INVENTORY_COLLECTION = "pharmacyInventories";
const CONSULTATIONS_COLLECTION = "pharmacyConsultations";
const LOCAL_CONSULT_KEY = "curewise_local_consultations_v2";
const LOCAL_UPDATES_KEY = "curewise_user_med_updates_v2";

let messageSequence = 0;
const messageId = (prefix) =>
  `${prefix}_${Date.now().toString(36)}_${(messageSequence += 1)}`;

const consultListeners = new Set();
function notifyConsultListeners() {
  consultListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function normalizeTerm(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9+ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const SEEDED_ISLAMABAD_CONSULTATIONS = {
  "patient-zainab-isb_sandbox-pharmacy-pk": {
    id: "patient-zainab-isb_sandbox-pharmacy-pk",
    userId: "patient-zainab-isb",
    userName: "Zainab Fatima",
    userCity: "G-10, Islamabad",
    pharmacyId: "sandbox-pharmacy-pk",
    pharmacyName: "Shaheen Health Care Pharmacy (F-10 Markaz)",
    pharmacyCity: "Islamabad",
    subjectMedicine: "Augmentin 625mg Tablet",
    subjectFormula: "Amoxicillin + Clavulanic Acid",
    lastMessage:
      "Assalam-o-Alaikum Doctor, my physician prescribed Augmentin 625mg — should it be taken with meals to avoid stomach upset?",
    status: "open",
    updatedAtIso: "2026-12-02T15:20:00.000Z",
    messages: [
      {
        id: "seed-msg-z1",
        senderId: "patient-zainab-isb",
        senderName: "Zainab Fatima",
        senderRole: "user",
        text: "Assalam-o-Alaikum Doctor, my physician prescribed Augmentin 625mg — should it be taken with meals to avoid stomach upset?",
        createdAtIso: "2026-12-02T15:20:00.000Z",
      },
    ],
  },
  "patient-hamza-isb_sandbox-pharmacy-pk": {
    id: "patient-hamza-isb_sandbox-pharmacy-pk",
    userId: "patient-hamza-isb",
    userName: "Hamza Malik",
    userCity: "F-11, Islamabad",
    pharmacyId: "sandbox-pharmacy-pk",
    pharmacyName: "Shaheen Health Care Pharmacy (F-10 Markaz)",
    pharmacyCity: "Islamabad",
    subjectMedicine: "Salbutamol 100mcg Inhaler",
    subjectFormula: "Salbutamol",
    lastMessage:
      "Hello, Ventolin has been hard to find in Islamabad due to pollen season — is Salbo HFA the same Salbutamol formula if my doctor approves?",
    status: "open",
    updatedAtIso: "2026-12-02T14:50:00.000Z",
    messages: [
      {
        id: "seed-msg-h1",
        senderId: "patient-hamza-isb",
        senderName: "Hamza Malik",
        senderRole: "user",
        text: "Hello, Ventolin has been hard to find in Islamabad due to pollen season — is Salbo HFA the same Salbutamol formula if my doctor approves?",
        createdAtIso: "2026-12-02T14:50:00.000Z",
      },
    ],
  },
};

function readLocalConsultations() {
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_CONSULT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    /* ignore */
  }
  return JSON.parse(JSON.stringify(SEEDED_ISLAMABAD_CONSULTATIONS));
}

function writeLocalConsultations(map) {
  try {
    globalThis.localStorage?.setItem(LOCAL_CONSULT_KEY, JSON.stringify(map));
  } catch {
    /* ignore */
  }
  notifyConsultListeners();
}

function readLocalUpdateRequests(uid) {
  try {
    const raw = globalThis.localStorage?.getItem(`${LOCAL_UPDATES_KEY}_${uid}`);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocalUpdateRequests(uid, items) {
  try {
    globalThis.localStorage?.setItem(
      `${LOCAL_UPDATES_KEY}_${uid}`,
      JSON.stringify(items),
    );
  } catch {
    /* ignore */
  }
}

/**
 * Returns the 5 Islamabad Test Pharmacies (plus any verified cloud pharmacies)
 * for 1-to-1 clinical consultation. Never exposes pharmacy stock counts.
 */
export async function getVerifiedPharmaciesForConsultation(
  userCity = "Islamabad",
  { includeSandboxDemos = false } = {},
) {
  const cleanCity = String(userCity || "Islamabad").trim().toLowerCase();
  let pharmacies = includeSandboxDemos || !db ? [...ISLAMABAD_TEST_PHARMACIES] : [];

  if (db) {
    try {
      const pharmQ = query(
        collection(db, "users"),
        where("role", "==", "pharmacy"),
        limit(50),
      );
      const snap = await getDocs(pharmQ);
      const cloud = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.status === "active");
      const seen = new Set(pharmacies.map((p) => p.id));
      pharmacies = [
        ...cloud,
        ...pharmacies.filter((d) => !seen.has(d.id)),
      ];
    } catch {
      if (pharmacies.length === 0 && includeSandboxDemos) {
        pharmacies = [...ISLAMABAD_TEST_PHARMACIES];
      }
    }
  }

  return pharmacies.sort((a, b) => {
    const aNear =
      cleanCity && String(a.city || "").trim().toLowerCase() === cleanCity
        ? 1
        : 0;
    const bNear =
      cleanCity && String(b.city || "").trim().toLowerCase() === cleanCity
        ? 1
        : 0;
    return bNear - aNear;
  });
}

async function loadNetworkInventory(currentUser) {
  let inventoryItems = getAllIslamabadCataloguesFlat(getSandboxCatalogueItems());
  // Cloud catalogues are only readable by signed-in, active accounts.
  if (db && currentUser?.uid && !currentUser.isSandbox) {
    try {
      const invQ = query(
        collection(db, INVENTORY_COLLECTION),
        orderBy("updatedAt", "desc"),
        limit(300),
      );
      const invSnap = await getDocs(invQ);
      inventoryItems = [
        ...invSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
        ...inventoryItems,
      ];
    } catch {
      /* continue with Islamabad pharmacy network catalogues */
    }
  }
  return inventoryItems;
}

/**
 * Pharmacies whose catalogue lists the medicine (same brand) or a bio-equivalent
 * (same active formula and strength) in unexpired, non-zero stock. Only the
 * pharmacy and the kind of match are returned: never quantities, batches or prices.
 */
export function findRelevantPharmacies({
  inventoryItems,
  medicineName,
  genericFormula = "",
  city = "Islamabad",
}) {
  const cleanCity = String(city || "").trim().toLowerCase();
  const matches = new Map();
  inventoryItems.forEach((item) => {
    if (!isAvailableStock(item)) return;
    const kind = matchCatalogueItem(item, { medicineName, genericFormula });
    if (!kind) return;
    const key = item.pharmacyId || item.pharmacyName;
    const existing = matches.get(key);
    if (existing && existing.matchKind === "brand") return;
    matches.set(key, {
      pharmacyId: item.pharmacyId,
      pharmacyName: item.pharmacyName || "Verified Islamabad Pharmacy",
      sector: item.sector || "",
      city: item.city || "Islamabad",
      isNearby:
        Boolean(cleanCity) &&
        String(item.city || "").trim().toLowerCase().includes(cleanCity),
      matchKind: kind,
      matchReason:
        kind === "brand"
          ? "Has this brand"
          : "Has a same-formula brand (ask your doctor before switching)",
    });
  });
  return Array.from(matches.values()).sort(
    (a, b) =>
      Number(b.matchKind === "brand") - Number(a.matchKind === "brand") ||
      Number(b.isNearby) - Number(a.isNearby),
  );
}

function updateStatus(relevantPharmacies) {
  return relevantPharmacies.length > 0
    ? `Available at ${relevantPharmacies.length} Islamabad pharmac${
        relevantPharmacies.length === 1 ? "y" : "ies"
      }`
    : "Watching: checked again each time you open this page";
}

function notifyNewMatches(currentUser, entry, newlyFound) {
  if (!newlyFound.length) return;
  const names = newlyFound
    .slice(0, 2)
    .map((p) => p.pharmacyName)
    .join(", ");
  addLocalNotification({
    recipientId: currentUser.uid,
    senderId: newlyFound[0].pharmacyId || "system",
    type: "matching_medicine_offer",
    title: `Islamabad Pharmacy Update: ${entry.medicineName}`,
    message: `${entry.medicineName} is now listed at ${names}${
      newlyFound.length > 2 ? ` and ${newlyFound.length - 2} more` : ""
    }.`,
    requestId: entry.id,
    conversationId: entry.id,
    navigationPath: "/pharmacy-consultation",
  });
}

/**
 * Privately checks Islamabad pharmacy catalogues and tells the user which
 * pharmacies carry the medicine or its formula, without exposing stock data.
 */
export async function requestMedicineAvailabilityUpdate({
  currentUser,
  userProfile,
  medicineName,
  genericFormula = "",
}) {
  const cleanName = String(medicineName || "").trim();
  if (!currentUser?.uid || cleanName.length < 2) {
    throw new Error("Enter a medicine name to receive availability updates.");
  }
  const city = userProfile?.city || "Islamabad";
  const relevantPharmacies = findRelevantPharmacies({
    inventoryItems: await loadNetworkInventory(currentUser),
    medicineName: cleanName,
    genericFormula,
    city,
  });

  const nowIso = new Date().toISOString();
  const updateEntry = {
    id: `upd_${Date.now()}`,
    medicineName: cleanName,
    genericFormula: String(genericFormula || "").trim(),
    city,
    status: updateStatus(relevantPharmacies),
    relevantPharmacies,
    createdAtIso: nowIso,
    checkedAtIso: nowIso,
  };

  const medKey = normalizeTerm(cleanName);
  const existing = readLocalUpdateRequests(currentUser.uid).filter(
    (u) => normalizeTerm(u.medicineName) !== medKey,
  );
  writeLocalUpdateRequests(
    currentUser.uid,
    [updateEntry, ...existing].slice(0, 15),
  );
  notifyNewMatches(currentUser, updateEntry, relevantPharmacies);
  // Anonymous demand count (no name or account) so pharmacies can stock it.
  void recordDemandSignal({
    medicineName: cleanName,
    genericFormula,
    city,
    currentUser,
  });
  return updateEntry;
}

/**
 * Re-checks every saved availability alert against current catalogues and
 * notifies the user about pharmacies that started listing the medicine since
 * the last check (e.g. after a pharmacy restocked from a distributor).
 */
export async function refreshAvailabilityUpdates({ currentUser, userProfile }) {
  if (!currentUser?.uid) return [];
  const saved = readLocalUpdateRequests(currentUser.uid);
  if (!saved.length) return [];
  const inventoryItems = await loadNetworkInventory(currentUser);
  const nowIso = new Date().toISOString();
  const refreshed = saved.map((entry) => {
    const relevantPharmacies = findRelevantPharmacies({
      inventoryItems,
      medicineName: entry.medicineName,
      genericFormula: entry.genericFormula,
      city: entry.city || userProfile?.city || "Islamabad",
    });
    const known = new Set(
      (entry.relevantPharmacies || []).map((p) => p.pharmacyId || p.pharmacyName),
    );
    const newlyFound = relevantPharmacies.filter(
      (p) => !known.has(p.pharmacyId || p.pharmacyName),
    );
    const next = {
      ...entry,
      relevantPharmacies,
      status: updateStatus(relevantPharmacies),
      checkedAtIso: nowIso,
    };
    notifyNewMatches(currentUser, next, newlyFound);
    return next;
  });
  writeLocalUpdateRequests(currentUser.uid, refreshed);
  return refreshed;
}

/**
 * Where a patient can get a medicine across the verified pharmacy network:
 * pharmacies stocking this exact brand, and same-formula alternatives grouped by
 * brand with the pharmacies stocking each. Only unexpired, in-stock items count,
 * and only pharmacy details are returned (never quantities, batches or prices).
 */
export async function getMedicineAvailability({
  currentUser,
  medicineName,
  genericFormula = "",
  city = "Islamabad",
}) {
  const inventoryItems = await loadNetworkInventory(currentUser);
  const meta = new Map(ISLAMABAD_TEST_PHARMACIES.map((p) => [p.id, p]));
  const cleanCity = String(city || "").trim().toLowerCase();
  const toPharmacy = (item) => {
    const info = meta.get(item.pharmacyId) || {};
    const pharmacyCity = item.city || info.city || "Islamabad";
    return {
      pharmacyId: item.pharmacyId || "",
      pharmacyName:
        item.pharmacyName || info.pharmacyName || "Verified pharmacy",
      sector: item.sector || info.sector || "",
      city: pharmacyCity,
      hours: info.hours || "",
      isNearby:
        Boolean(cleanCity) && pharmacyCity.toLowerCase().includes(cleanCity),
    };
  };
  const nearbyFirst = (list) =>
    list.sort(
      (a, b) =>
        Number(b.isNearby) - Number(a.isNearby) ||
        a.pharmacyName.localeCompare(b.pharmacyName),
    );

  const networkPharmacies = new Set();
  const brandPharmacies = new Map();
  const alternatives = new Map();
  inventoryItems.forEach((item) => {
    networkPharmacies.add(item.pharmacyId || item.pharmacyName);
    if (!isAvailableStock(item)) return;
    const kind = matchCatalogueItem(item, { medicineName, genericFormula });
    if (!kind) return;
    const pharmacy = toPharmacy(item);
    const pharmacyKey = pharmacy.pharmacyId || pharmacy.pharmacyName;
    if (kind === "brand") {
      brandPharmacies.set(pharmacyKey, pharmacy);
      return;
    }
    const altKey = normalizeTerm(item.medicineName);
    const entry = alternatives.get(altKey) || {
      medicineName: item.medicineName,
      genericName: item.genericName || "",
      pharmacies: new Map(),
    };
    entry.pharmacies.set(pharmacyKey, pharmacy);
    alternatives.set(altKey, entry);
  });

  return {
    medicineName,
    genericFormula,
    networkSize: networkPharmacies.size,
    brandPharmacies: nearbyFirst([...brandPharmacies.values()]),
    alternatives: [...alternatives.values()]
      .map((entry) => ({
        ...entry,
        pharmacies: nearbyFirst([...entry.pharmacies.values()]),
      }))
      .sort(
        (a, b) =>
          b.pharmacies.length - a.pharmacies.length ||
          a.medicineName.localeCompare(b.medicineName),
      ),
    checkedAtIso: new Date().toISOString(),
  };
}

export function getUserAvailabilityUpdates(uid) {
  if (!uid) return [];
  return readLocalUpdateRequests(uid);
}

/**
 * For the pharmacist: how the consultation's medicine stands in their own
 * catalogue: the same brand, same-formula alternatives they could suggest to the
 * prescriber, and whether the stock is low, out, or expired.
 */
export async function checkOwnCatalogueForTopic({
  pharmacyId,
  medicineName,
  genericFormula = "",
}) {
  const topic = String(medicineName || genericFormula || "").trim();
  if (!pharmacyId || !topic) {
    return { status: "no_topic", brandItems: [], formulaItems: [] };
  }
  let items = [];
  try {
    items = await getPharmacyInventory(pharmacyId);
  } catch {
    return { status: "unavailable", brandItems: [], formulaItems: [] };
  }
  const brandItems = [];
  const formulaItems = [];
  items.forEach((item) => {
    const kind = matchCatalogueItem(item, {
      medicineName: medicineName || genericFormula,
      genericFormula,
    });
    if (kind === "brand") brandItems.push(item);
    else if (kind === "formula") formulaItems.push(item);
  });
  const availableBrand = brandItems.filter((i) => isAvailableStock(i));
  const availableFormula = formulaItems.filter((i) => isAvailableStock(i));
  let status = "not_listed";
  if (availableBrand.some((i) => Number(i.quantity) > LOW_STOCK_THRESHOLD)) {
    status = "in_stock";
  } else if (availableBrand.length) {
    status = "low_stock";
  } else if (brandItems.length) {
    status = "out_of_stock";
  }
  return {
    status,
    brandItems,
    formulaItems: availableFormula,
    hasAlternative: availableFormula.length > 0,
  };
}

export function removeAvailabilityUpdate(uid, updateId) {
  if (!uid) return [];
  const remaining = readLocalUpdateRequests(uid).filter((u) => u.id !== updateId);
  writeLocalUpdateRequests(uid, remaining);
  return remaining;
}

export async function startOrOpenConsultation({
  currentUser,
  userProfile,
  pharmacyId,
  pharmacyName,
  pharmacyCity = "Islamabad",
  medicineName = "",
  genericFormula = "",
}) {
  if (!currentUser?.uid || !pharmacyId) {
    throw new Error("Both user and target pharmacy are required.");
  }

  const consultationId = `${currentUser.uid}_${pharmacyId}`;
  const nowIso = new Date().toISOString();
  const localMap = readLocalConsultations();
  const existingLocal = localMap[consultationId];

  const baseDoc = {
    id: consultationId,
    userId: currentUser.uid,
    userName:
      userProfile?.fullName || currentUser.displayName || "CureWise User",
    userCity: userProfile?.city || "Islamabad",
    pharmacyId,
    pharmacyName: pharmacyName || "Verified Islamabad Pharmacy",
    pharmacyCity: pharmacyCity || "Islamabad",
    subjectMedicine: medicineName || existingLocal?.subjectMedicine || "",
    subjectFormula: genericFormula || existingLocal?.subjectFormula || "",
    lastMessage:
      existingLocal?.lastMessage ||
      (medicineName
        ? `Pharmacist consultation regarding ${medicineName}${genericFormula ? ` (${genericFormula})` : ""}`
        : "Pharmacist consultation started"),
    status: "open",
    updatedAtIso: nowIso,
  };

  localMap[consultationId] = {
    ...(existingLocal || {}),
    ...baseDoc,
    messages: existingLocal?.messages || [],
  };
  writeLocalConsultations(localMap);

  if (
    db &&
    !currentUser.isSandbox &&
    !String(pharmacyId).startsWith("isb-pharm-") &&
    !String(pharmacyId).startsWith("sandbox-")
  ) {
    try {
      const ref = doc(db, CONSULTATIONS_COLLECTION, consultationId);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        await setDoc(ref, {
          ...baseDoc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (medicineName) {
        await updateDoc(ref, {
          subjectMedicine: medicineName,
          subjectFormula: genericFormula || "",
          updatedAt: serverTimestamp(),
          updatedAtIso: nowIso,
        });
      }
    } catch {
      /* local consultation thread remains active */
    }
  }

  return baseDoc;
}

export function subscribeConsultations(uid, role, callback) {
  if (!uid) {
    callback([]);
    return () => {};
  }

  const field = role === "pharmacy" ? "pharmacyId" : "userId";
  const getLocalFiltered = () =>
    Object.values(readLocalConsultations())
      .filter((c) => c[field] === uid)
      .sort((a, b) =>
        String(b.updatedAtIso || "").localeCompare(String(a.updatedAtIso || "")),
      );

  const emitLocal = () => callback(getLocalFiltered());
  emitLocal();
  consultListeners.add(emitLocal);

  if (!db || String(uid).startsWith("sandbox-")) {
    return () => consultListeners.delete(emitLocal);
  }

  const q = query(
    collection(db, CONSULTATIONS_COLLECTION),
    where(field, "==", uid),
  );

  const unsubCloud = onSnapshot(
    q,
    (snap) => {
      const merged = {};
      getLocalFiltered().forEach((c) => {
        merged[c.id] = c;
      });
      snap.docs.forEach((d) => {
        merged[d.id] = { ...(merged[d.id] || {}), id: d.id, ...d.data() };
      });
      callback(
        Object.values(merged).sort((a, b) =>
          String(b.updatedAtIso || "").localeCompare(
            String(a.updatedAtIso || ""),
          ),
        ),
      );
    },
    () => emitLocal(),
  );

  return () => {
    consultListeners.delete(emitLocal);
    unsubCloud();
  };
}

export function subscribeConsultationMessages(consultationId, callback) {
  if (!consultationId) {
    callback([]);
    return () => {};
  }

  const getLocalMsgs = () =>
    readLocalConsultations()[consultationId]?.messages || [];

  const emitLocal = () => callback(getLocalMsgs());
  emitLocal();
  consultListeners.add(emitLocal);

  if (
    !db ||
    consultationId.includes("sandbox-") ||
    consultationId.includes("isb-pharm-") ||
    consultationId.includes("patient-")
  ) {
    return () => consultListeners.delete(emitLocal);
  }

  const q = query(
    collection(db, CONSULTATIONS_COLLECTION, consultationId, "messages"),
    orderBy("createdAt", "asc"),
  );

  const unsubCloud = onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        emitLocal();
        return;
      }
      callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    () => emitLocal(),
  );

  return () => {
    consultListeners.delete(emitLocal);
    unsubCloud();
  };
}

export async function sendConsultationMessage({
  consultationId,
  senderUser,
  senderProfile,
  recipientId,
  text,
}) {
  const cleanText = String(text || "").trim();
  if (!consultationId || !senderUser?.uid || !cleanText) return;

  const senderRole = senderProfile?.role || "user";
  const senderName =
    senderRole === "pharmacy"
      ? senderProfile?.pharmacyName || senderProfile?.fullName || "Pharmacist"
      : senderProfile?.fullName || senderUser.displayName || "User";
  const nowIso = new Date().toISOString();

  const msgObj = {
    id: messageId("local"),
    senderId: senderUser.uid,
    senderName,
    senderRole,
    text: cleanText,
    createdAtIso: nowIso,
  };

  const localMap = readLocalConsultations();
  if (localMap[consultationId]) {
    const updatedMsgs = [...(localMap[consultationId].messages || []), msgObj];

    // If user messages one of the 4 simulated Islamabad test pharmacies, provide a helpful clinical pharmacist reply
    const simPharm = ISLAMABAD_TEST_PHARMACIES.find(
      (p) => p.id === recipientId && p.id !== "sandbox-pharmacy-pk",
    );
    if (senderRole !== "pharmacy" && simPharm) {
      const topic = localMap[consultationId].subjectMedicine || "this medicine";
      updatedMsgs.push({
        id: messageId("sim_reply"),
        isAutoReply: true,
        senderId: simPharm.id,
        senderName: `${simPharm.fullName} — ${simPharm.pharmacyName}`,
        senderRole: "pharmacy",
        text: `Wa-Alaikum-Salaam! Thank you for reaching out to ${simPharm.pharmacyName} (${simPharm.sector}, Islamabad). For ${topic}, always follow your prescribing doctor's exact schedule, check allergy history, and store away from heat/moisture. Let me know if you need any clarification on precautions or formula awareness!`,
        createdAtIso: new Date().toISOString(),
      });
    }

    localMap[consultationId].messages = updatedMsgs;
    localMap[consultationId].lastMessage =
      updatedMsgs[updatedMsgs.length - 1].text.slice(0, 140);
    localMap[consultationId].updatedAtIso = new Date().toISOString();
    writeLocalConsultations(localMap);
  }

  if (recipientId && recipientId !== senderUser.uid) {
    await createNotification({
      recipientId,
      senderId: senderUser.uid,
      type: "new_message",
      title:
        senderRole === "pharmacy"
          ? `Pharmacist Reply from ${senderName}`
          : `New Patient Consultation from ${senderName}`,
      message: cleanText.slice(0, 120),
      requestId: consultationId,
      conversationId: consultationId,
      navigationPath: "/pharmacy-consultation",
    }).catch(() => {});
  }

  if (
    db &&
    !senderUser.isSandbox &&
    !String(recipientId).startsWith("sandbox-") &&
    !String(recipientId).startsWith("isb-pharm-") &&
    !String(recipientId).startsWith("patient-")
  ) {
    try {
      await addDoc(
        collection(db, CONSULTATIONS_COLLECTION, consultationId, "messages"),
        {
          senderId: senderUser.uid,
          senderName,
          senderRole,
          text: cleanText,
          createdAt: serverTimestamp(),
          createdAtIso: nowIso,
        },
      );
      await updateDoc(doc(db, CONSULTATIONS_COLLECTION, consultationId), {
        lastMessage: cleanText.slice(0, 140),
        updatedAt: serverTimestamp(),
        updatedAtIso: nowIso,
      });
    } catch {
      /* local consultation state already updated */
    }
  }
}
