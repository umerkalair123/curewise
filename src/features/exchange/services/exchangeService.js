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

export async function postRequest({
  medicineName,
  quantity,
  unit,
  notes,
  postedBy,
  pharmacyName,
  city,
}) {
  await addDoc(collection(db, REQUESTS), {
    medicineName,
    quantity,
    unit,
    notes,
    postedBy,
    pharmacyName,
    city,
    status: "open",
    createdAt: serverTimestamp(),
  });
}

export async function closeRequest(requestId) {
  await updateDoc(doc(db, REQUESTS, requestId), { status: "closed" });
}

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

export async function sendMessage(requestId, { text, senderName, senderId, type = "text", catalogue = null }) {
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
export async function sendDirectMessage(convId, { text, senderName, senderId, type = "text", catalogue = null }) {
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
