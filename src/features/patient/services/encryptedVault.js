import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";
import {
  decryptJsonForUser,
  encryptJsonForUser,
  sha256Hex,
} from "./userMedicineHistoryService.js";

function warn(message, err) {
  if (import.meta.env.DEV) {
    console.warn(message, err?.code || err?.message || err);
  }
}

/**
 * Owner-only encrypted record store.
 *
 * Every record is AES-256-GCM encrypted in the browser with the user's key, mirrored
 * to users/{uid}/{subcollection} in Firestore, and cached (still encrypted) in
 * localStorage so history works offline and in sandbox mode. Writes are serialized
 * so rapid updates to the same record cannot overwrite each other out of order.
 */
export function createEncryptedVault({
  subcollection,
  storagePrefix,
  maxLocalRecords = 50,
}) {
  let queue = Promise.resolve();

  function enqueue(task) {
    const run = queue.then(task, task);
    queue = run.catch(() => {});
    return run;
  }

  const firestoreEnabled = (user) => Boolean(db && !user.isSandbox);

  async function storageKey(uid) {
    const hash = await sha256Hex(`${storagePrefix}:${uid}`);
    return `curewise_${storagePrefix}_${hash.slice(0, 24)}`;
  }

  async function readLocal(uid) {
    try {
      const raw = globalThis.localStorage?.getItem(await storageKey(uid));
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  async function writeLocal(uid, map) {
    const key = await storageKey(uid);
    let entries = Object.entries(map)
      .sort(([, a], [, b]) =>
        String(b.updatedAtIso || "").localeCompare(
          String(a.updatedAtIso || ""),
        ),
      )
      .slice(0, maxLocalRecords);
    if (!entries.length) {
      try {
        globalThis.localStorage?.removeItem(key);
      } catch {
        /* storage unavailable */
      }
      return;
    }
    // Drop the oldest records if the browser storage quota is full.
    while (entries.length) {
      try {
        globalThis.localStorage?.setItem(
          key,
          JSON.stringify(Object.fromEntries(entries)),
        );
        return;
      } catch {
        entries = entries.slice(0, Math.floor(entries.length / 2));
      }
    }
  }

  async function decryptRecord(user, id, encrypted) {
    try {
      const data = await decryptJsonForUser(user, encrypted);
      return {
        ...data,
        id,
        updatedAtIso: data.updatedAtIso || encrypted.updatedAtIso || "",
      };
    } catch {
      return null; // tampered or written with another key
    }
  }

  function save(user, id, payload) {
    if (!user?.uid) {
      return Promise.reject(new Error("Sign in to keep a private history."));
    }
    return enqueue(async () => {
      const nowIso = new Date().toISOString();
      const fullPayload = { ...payload, updatedAtIso: nowIso };
      const encrypted = await encryptJsonForUser(user, fullPayload);
      const record = {
        ...encrypted,
        sha256Hash: await sha256Hex(`${user.uid}:${subcollection}:${id}`),
        ownerUidHash: (await sha256Hex(user.uid)).slice(0, 32),
        updatedAtIso: nowIso,
      };

      const local = await readLocal(user.uid);
      local[id] = {
        id,
        ...record,
        createdAtIso: local[id]?.createdAtIso || nowIso,
      };
      await writeLocal(user.uid, local);

      if (firestoreEnabled(user)) {
        try {
          await setDoc(
            doc(db, "users", user.uid, subcollection, id),
            { ...record, updatedAt: serverTimestamp() },
            { merge: true },
          );
        } catch (err) {
          warn(`Firestore ${subcollection} write kept in local vault:`, err);
        }
      }
      return { ...fullPayload, id };
    });
  }

  async function get(user, id) {
    if (!user?.uid || !id) return null;
    const local = await readLocal(user.uid);
    if (local[id]) return decryptRecord(user, id, local[id]);
    if (firestoreEnabled(user)) {
      try {
        const snap = await getDoc(
          doc(db, "users", user.uid, subcollection, id),
        );
        if (snap.exists()) return decryptRecord(user, id, snap.data());
      } catch (err) {
        warn(`Firestore ${subcollection} read failed:`, err);
      }
    }
    return null;
  }

  async function list(user) {
    if (!user?.uid) return [];
    // Queued so a sync from Firestore never overwrites a save that is in flight.
    const merged = await enqueue(async () => {
      const local = await readLocal(user.uid);
      if (!firestoreEnabled(user)) return local;
      try {
        const snap = await getDocs(
          collection(db, "users", user.uid, subcollection),
        );
        snap.docs.forEach((d) => {
          const data = d.data();
          const known = local[d.id];
          const newer =
            !known ||
            String(data?.updatedAtIso || "") >=
              String(known.updatedAtIso || "");
          if (data?.ciphertext && data?.iv && data?.salt && newer) {
            local[d.id] = { id: d.id, ...data };
          }
        });
        await writeLocal(user.uid, local);
      } catch (err) {
        warn(`Firestore ${subcollection} list using local vault:`, err);
      }
      return local;
    });
    const records = await Promise.all(
      Object.entries(merged).map(([id, enc]) => decryptRecord(user, id, enc)),
    );
    return records
      .filter(Boolean)
      .sort((a, b) =>
        String(b.updatedAtIso || "").localeCompare(
          String(a.updatedAtIso || ""),
        ),
      );
  }

  function remove(user, id) {
    if (!user?.uid || !id) return Promise.resolve();
    return enqueue(async () => {
      const local = await readLocal(user.uid);
      delete local[id];
      await writeLocal(user.uid, local);
      if (firestoreEnabled(user)) {
        try {
          await deleteDoc(doc(db, "users", user.uid, subcollection, id));
        } catch (err) {
          warn(`Firestore ${subcollection} delete failed:`, err);
        }
      }
    });
  }

  async function clear(user) {
    const records = await list(user);
    await Promise.all(records.map((record) => remove(user, record.id)));
  }

  return { save, get, list, remove, clear };
}
