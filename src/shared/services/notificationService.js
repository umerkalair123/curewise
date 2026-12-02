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

const NOTIFICATIONS = "notifications";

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
  if (!db || !recipientId || !senderId || recipientId === senderId) return;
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
  if (!db || !senderId) return;
  const q = query(
    collection(db, "users"),
    where("role", "==", "distributor"),
    where("status", "==", "active"),
  );
  const snap = await getDocs(q);
  const locationTag = city ? ` (${city})` : "";
  const title = `New Medicine Request: ${medicineName}`;
  const message = `${pharmacyName}${locationTag} needs ${quantity} ${unit} — Generic Formula: ${genericFormula}`;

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
  if (!db || !userId) {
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

export async function markNotificationRead(notificationId) {
  if (!db || !notificationId) return;
  await updateDoc(doc(db, NOTIFICATIONS, notificationId), { read: true });
}

export async function markAllNotificationsRead(notifications = []) {
  if (!db) return;
  const unread = notifications.filter((n) => !n.read);
  await Promise.allSettled(unread.map((n) => markNotificationRead(n.id)));
}
