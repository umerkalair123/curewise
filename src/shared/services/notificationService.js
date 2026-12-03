import {
  addDoc,
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import { getStoredSandboxSession } from "@/features/auth/services/sandboxDemoService.js";

const NOTIFICATIONS = "notifications";
const LOCAL_NOTIF_KEY = "curewise_local_notifications_v1";
const notifListeners = new Set();

function emitNotifs() {
  notifListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function readLocalNotifs() {
  try {
    const raw = globalThis.localStorage?.getItem(LOCAL_NOTIF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* ignore */
  }
  return [
    {
      id: "seed-notif-pharm-1",
      recipientId: "sandbox-pharmacy-pk",
      senderId: "sandbox-distributor-pk",
      type: "distributor_offer_received",
      title: "Critical Shortage Offer: Salbo 100mcg Inhaler",
      message:
        "Premier Pharma Distribution (I-9 Islamabad) offered 30 units matching Salbutamol 100mcg with Form 2A warranty.",
      listingId: "isb-req-shortage-1",
      conversationId: "isb-req-shortage-1",
      navigationPath: "/distributor-requests",
      read: false,
      createdAt: "2026-12-02T14:25:00.000Z",
    },
    {
      id: "seed-notif-user-1",
      recipientId: "sandbox-user-pk",
      senderId: "sandbox-pharmacy-pk",
      type: "matching_medicine_offer",
      title: "Islamabad Pharmacy Update: Augmentin 625mg",
      message:
        "Relevant pharmacies in Islamabad (F-10 Markaz & Blue Area) confirmed presence for your monitored medicine.",
      listingId: "upd-seed-1",
      conversationId: "upd-seed-1",
      navigationPath: "/pharmacy-consultation",
      read: false,
      createdAt: "2026-12-02T15:10:00.000Z",
    },
  ];
}

function writeLocalNotifs(list) {
  try {
    globalThis.localStorage?.setItem(LOCAL_NOTIF_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
  emitNotifs();
}

export function addLocalNotification({
  recipientId,
  senderId = "system",
  type = "matching_medicine_offer",
  title,
  message,
  requestId = "",
  conversationId = "",
  navigationPath = "/pharmacy-consultation",
}) {
  if (!recipientId) return;
  const current = readLocalNotifs();
  const next = [
    {
      id: `local-notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      recipientId,
      senderId,
      type,
      title,
      message,
      listingId: requestId,
      conversationId,
      navigationPath,
      read: false,
      createdAt: new Date().toISOString(),
    },
    ...current,
  ].slice(0, 40);
  writeLocalNotifs(next);
}

export async function createNotification({
  recipientId,
  senderId,
  type,
  title,
  message,
  requestId = "",
  conversationId = "",
  navigationPath = "/distributor-requests",
}) {
  if (!recipientId || !senderId) return;
  if (
    getStoredSandboxSession() ||
    String(recipientId).startsWith("sandbox-") ||
    String(senderId).startsWith("sandbox-")
  ) {
    addLocalNotification({
      recipientId,
      senderId,
      type,
      title,
      message,
      requestId,
      conversationId,
      navigationPath,
    });
    return;
  }
  if (!db || recipientId === senderId) return;
  await addDoc(collection(db, NOTIFICATIONS), {
    recipientId,
    senderId,
    type,
    title,
    message,
    listingId: requestId,
    conversationId,
    navigationPath,
    read: false,
    createdAt: serverTimestamp(),
  });
}

export async function notifyDistributorsNewRequest({
  senderId,
  pharmacyName,
  city,
  medicineName,
  genericFormula,
  quantity,
  unit,
  requestId = "",
}) {
  const locationTag = city ? ` (${city})` : " (Islamabad)";
  const title = `New Medicine Request: ${medicineName}`;
  const message = `${pharmacyName}${locationTag} needs ${quantity} ${unit} — Generic Formula: ${genericFormula}`;

  if (getStoredSandboxSession() || String(senderId).startsWith("sandbox-")) {
    addLocalNotification({
      recipientId: "sandbox-distributor-pk",
      senderId,
      type: "pharmacy_request_posted",
      title,
      message,
      requestId,
      navigationPath: "/distributor-requests",
    });
    return;
  }

  if (!db || !senderId) return;
  const q = query(
    collection(db, "users"),
    where("role", "==", "distributor"),
    where("status", "==", "active"),
  );
  const snap = await getDocs(q);

  await Promise.allSettled(
    snap.docs
      .filter((d) => d.id !== senderId)
      .map((d) =>
        createNotification({
          recipientId: d.id,
          senderId,
          type: "pharmacy_request_posted",
          title,
          message,
          requestId,
          navigationPath: "/distributor-requests",
        }),
      ),
  );
}

export function subscribeNotifications(userId, callback, onError) {
  if (!userId) {
    callback([]);
    return () => {};
  }

  if (getStoredSandboxSession() || String(userId).startsWith("sandbox-")) {
    const emit = () => {
      const list = readLocalNotifs().filter((n) => n.recipientId === userId);
      callback(list);
    };
    emit();
    notifListeners.add(emit);
    return () => notifListeners.delete(emit);
  }

  if (!db) {
    callback([]);
    return () => {};
  }
  const q = query(
    collection(db, NOTIFICATIONS),
    where("recipientId", "==", userId),
  );
  return onSnapshot(
    q,
    (snap) => {
      const localItems = readLocalNotifs().filter(
        (n) => n.recipientId === userId,
      );
      const cloudItems = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
      callback([...localItems, ...cloudItems]);
    },
    onError,
  );
}

export async function markNotificationRead(notificationId) {
  if (!notificationId) return;
  const local = readLocalNotifs();
  if (local.some((n) => n.id === notificationId)) {
    writeLocalNotifs(
      local.map((n) => (n.id === notificationId ? { ...n, read: true } : n)),
    );
    return;
  }
  if (!db) return;
  await updateDoc(doc(db, NOTIFICATIONS, notificationId), { read: true });
}

export async function markAllNotificationsRead(notifications = []) {
  const localIds = new Set(notifications.map((n) => n.id));
  const local = readLocalNotifs();
  if (local.some((n) => localIds.has(n.id))) {
    writeLocalNotifs(
      local.map((n) => (localIds.has(n.id) ? { ...n, read: true } : n)),
    );
  }
  if (!db) return;
  const cloudUnread = notifications.filter(
    (n) => !n.read && !String(n.id).startsWith("local-") && !String(n.id).startsWith("seed-"),
  );
  await Promise.allSettled(cloudUnread.map((n) => markNotificationRead(n.id)));
}
