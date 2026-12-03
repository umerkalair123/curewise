import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";

const HISTORY_SUBCOLLECTION = "medicineHistory";
const CIPHER_ALGO = "AES-256-GCM + PBKDF2-SHA256";
const PBKDF2_ITERATIONS = 100000;

export const DECLARATION_LABELS = {
  taking: "Being Taken",
  in_progress: "Still in Progress",
  searching: "Just Searching",
};

const VALID_DECLARATIONS = new Set(["taking", "in_progress", "searching"]);

function normalizeDeclaration(value) {
  return VALID_DECLARATIONS.has(value) ? value : "taking";
}

function getSubtleCrypto() {
  if (globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  throw new Error("Web Crypto API is required for encrypted medicine records.");
}

function bytesToBase64(bytes) {
  let binary = "";
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(buffer) {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Computes a SHA-256 hexadecimal digest for record fingerprinting & private deduplication.
 */
export async function sha256Hex(input) {
  const subtle = getSubtleCrypto();
  const encoded = new TextEncoder().encode(String(input));
  const digest = await subtle.digest("SHA-256", encoded);
  return bytesToHex(digest);
}

async function deriveUserAesKey(user, saltBytes) {
  const subtle = getSubtleCrypto();
  const identityMaterial = `${user.uid}:${(user.email || "").toLowerCase()}:curewise-private-vault-v1`;
  const baseKey = await subtle.importKey(
    "raw",
    new TextEncoder().encode(identityMaterial),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

/**
 * Encrypts any JSON payload with the signed-in user's AES-256-GCM key
 * (fresh salt + IV per record). Shared by every private user vault.
 */
export async function encryptJsonForUser(user, payload) {
  const subtle = getSubtleCrypto();
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveUserAesKey(user, salt);
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuffer = await subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintextBytes,
  );
  return {
    ciphertext: bytesToBase64(cipherBuffer),
    iv: bytesToBase64(iv),
    salt: bytesToBase64(salt),
    cipherAlgorithm: CIPHER_ALGO,
  };
}

export async function encryptMedicinePayload(user, payload) {
  const encrypted = await encryptJsonForUser(user, payload);
  const sha256Hash = await sha256Hex(
    `${user.uid}:${(payload.medicineName || "").trim().toLowerCase()}:${normalizeDeclaration(payload.declaration)}`,
  );
  return { ...encrypted, sha256Hash };
}

export async function decryptJsonForUser(user, encryptedDoc) {
  return decryptMedicinePayload(user, encryptedDoc);
}

export async function decryptMedicinePayload(user, encryptedDoc) {
  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(encryptedDoc.salt);
  const iv = base64ToBytes(encryptedDoc.iv);
  const ciphertext = base64ToBytes(encryptedDoc.ciphertext);
  const key = await deriveUserAesKey(user, salt);
  const plainBuffer = await subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext,
  );
  return JSON.parse(new TextDecoder().decode(plainBuffer));
}

async function getLocalVaultKey(uid) {
  const uidHash = await sha256Hex(`vault:${uid}`);
  return `curewise_enc_med_history_${uidHash.slice(0, 24)}`;
}

async function readLocalEncryptedVault(uid) {
  try {
    const storageKey = await getLocalVaultKey(uid);
    const raw = globalThis.localStorage?.getItem(storageKey);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function writeLocalEncryptedVault(uid, map) {
  try {
    const storageKey = await getLocalVaultKey(uid);
    globalThis.localStorage?.setItem(storageKey, JSON.stringify(map));
  } catch {
    /* ignore storage quota errors */
  }
}

/**
 * Adds or updates a user's personal medicine record (encrypted with AES-256-GCM + SHA-256).
 * Supports recording particular Brand Name + Medicine/Formula as Being Taken, Still in Progress, or Just Searching.
 */
export async function saveEncryptedMedicineRecord(
  user,
  {
    id = null,
    medicineName,
    brandName = "",
    genericFormula = "",
    dosageForm = "",
    declaration = "taking",
    source = "manual",
    notes = "",
  },
) {
  if (!user?.uid) {
    throw new Error("Sign in as a user to save personal medicine records.");
  }
  const cleanName = String(medicineName || brandName || "").trim();
  const cleanBrand = String(brandName || medicineName || "").trim();
  if (!cleanName) {
    throw new Error("Medicine or brand name is required.");
  }
  const normalizedDeclaration = normalizeDeclaration(declaration);

  const recordId =
    id ||
    (
      await sha256Hex(
        `${user.uid}:med:${cleanBrand.toLowerCase()}:${cleanName.toLowerCase()}`,
      )
    ).slice(0, 28);

  const nowIso = new Date().toISOString();
  const payload = {
    medicineName: cleanName,
    brandName: cleanBrand,
    genericFormula: String(genericFormula || "").trim(),
    dosageForm: String(dosageForm || "").trim(),
    declaration: normalizedDeclaration,
    source: String(source || "manual"),
    notes: String(notes || "").trim().slice(0, 500),
    savedAtIso: nowIso,
  };

  const encrypted = await encryptMedicinePayload(user, payload);
  const firestoreRecord = {
    ...encrypted,
    ownerUidHash: (await sha256Hex(user.uid)).slice(0, 32),
    updatedAtIso: nowIso,
  };

  const localVault = await readLocalEncryptedVault(user.uid);
  localVault[recordId] = {
    id: recordId,
    ...firestoreRecord,
    createdAtIso: localVault[recordId]?.createdAtIso || nowIso,
  };
  await writeLocalEncryptedVault(user.uid, localVault);

  if (db && !user.isSandbox) {
    try {
      const ref = doc(
        db,
        "users",
        user.uid,
        HISTORY_SUBCOLLECTION,
        recordId,
      );
      await setDoc(
        ref,
        {
          ...firestoreRecord,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch (err) {
      if (import.meta.env.DEV) {
        console.warn(
          "Firestore medicineHistory write fell back to local encrypted vault:",
          err?.code || err?.message,
        );
      }
    }
  }

  return {
    id: recordId,
    ...payload,
    sha256Hash: encrypted.sha256Hash,
    cipherAlgorithm: encrypted.cipherAlgorithm,
    updatedAtIso: nowIso,
  };
}

/**
 * Loads and decrypts all personal medicine history records for the signed-in user.
 */
export async function getEncryptedMedicineHistory(user) {
  if (!user?.uid) return [];

  const mergedEncrypted = { ...(await readLocalEncryptedVault(user.uid)) };

  if (db && !user.isSandbox) {
    try {
      const q = query(
        collection(db, "users", user.uid, HISTORY_SUBCOLLECTION),
        orderBy("updatedAt", "desc"),
      );
      const snap = await getDocs(q);
      snap.docs.forEach((d) => {
        const data = d.data();
        if (data?.ciphertext && data?.iv && data?.salt) {
          mergedEncrypted[d.id] = { id: d.id, ...data };
        }
      });
      await writeLocalEncryptedVault(user.uid, mergedEncrypted);
    } catch (err) {
      if (import.meta.env.DEV) {
        console.warn(
          "Firestore medicineHistory read using local encrypted vault:",
          err?.code || err?.message,
        );
      }
    }
  }

  const decryptedList = [];
  for (const [recordId, encDoc] of Object.entries(mergedEncrypted)) {
    try {
      const data = await decryptMedicinePayload(user, encDoc);
      decryptedList.push({
        id: recordId,
        ...data,
        brandName: data.brandName || data.medicineName,
        declaration: normalizeDeclaration(data.declaration),
        sha256Hash: encDoc.sha256Hash,
        cipherAlgorithm: encDoc.cipherAlgorithm || CIPHER_ALGO,
        updatedAtIso: encDoc.updatedAtIso || data.savedAtIso || "",
      });
    } catch {
      /* Skip tampered or unreadable ciphertext */
    }
  }

  decryptedList.sort((a, b) =>
    String(b.updatedAtIso || "").localeCompare(String(a.updatedAtIso || "")),
  );
  return decryptedList;
}

/**
 * Deletes an encrypted medicine record from both Firestore and local encrypted cache.
 */
export async function deleteEncryptedMedicineRecord(user, recordId) {
  if (!user?.uid || !recordId) return;

  const localVault = await readLocalEncryptedVault(user.uid);
  delete localVault[recordId];
  await writeLocalEncryptedVault(user.uid, localVault);

  if (db && !user.isSandbox) {
    try {
      await deleteDoc(
        doc(db, "users", user.uid, HISTORY_SUBCOLLECTION, recordId),
      );
    } catch {
      /* Already removed from local encrypted vault */
    }
  }
}
