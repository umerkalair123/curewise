import {
    collection,
    doc,
    getDocs,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
    where,
} from "firebase/firestore";
import { auth } from "@/config/firebaseAuth.js";
import { db } from "@/config/firebaseFirestore.js";

const USERS_COLLECTION = "users";
const PROCUREMENT_COLLECTION = "procurementRequests";

function requireFirestore() {
    if (!db) {
        throw new Error("User management is not configured.");
    }
}

export async function getAdminUsers() {
    requireFirestore();
    const snapshot = await getDocs(collection(db, USERS_COLLECTION));
    return snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((user) => user.status !== "removed")
        .sort((first, second) => {
            const firstDate = first.createdAt && first.createdAt.toMillis ? first.createdAt.toMillis() : 0;
            const secondDate = second.createdAt && second.createdAt.toMillis ? second.createdAt.toMillis() : 0;
            return secondDate - firstDate;
        });
}

export async function setAdminUserStatus(userId, status) {
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }

    const suspended = status === "suspended";
    await updateDoc(doc(db, USERS_COLLECTION, userId), {
        status,
        suspendedAt: suspended ? serverTimestamp() : null,
        suspendedBy: suspended ? auth.currentUser.uid : null,
        updatedAt: serverTimestamp(),
    });
    return { userId, status };
}

export async function removeAdminUser(userId) {
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }

    await updateDoc(doc(db, USERS_COLLECTION, userId), {
        status: "removed",
        removedAt: serverTimestamp(),
        removedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
    });
    return { userId, removed: true, mode: "access" };
}

// ── Partner (Pharmacy & Distributor) verification ─────────────────────────────

export async function getPendingPharmacies() {
    requireFirestore();
    const all = await getAllPharmacies();
    return all.filter((u) => !u.verified && !u.verificationRejected);
}

export async function getAllPharmacies() {
    requireFirestore();
    const snapshot = await getDocs(collection(db, USERS_COLLECTION));
    return snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter(
            (u) =>
                ["pharmacy", "distributor"].includes(u.role) &&
                u.status !== "removed",
        )
        .sort((first, second) => {
            const firstDate =
                first.createdAt && first.createdAt.toMillis
                    ? first.createdAt.toMillis()
                    : 0;
            const secondDate =
                second.createdAt && second.createdAt.toMillis
                    ? second.createdAt.toMillis()
                    : 0;
            return secondDate - firstDate;
        });
}

export async function verifyPharmacy(userId) {
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }
    await updateDoc(doc(db, USERS_COLLECTION, userId), {
        verified: true,
        verifiedAt: serverTimestamp(),
        verifiedBy: auth.currentUser.uid,
        status: "active",
        updatedAt: serverTimestamp(),
    });
    return { userId, verified: true };
}

export async function rejectPharmacy(userId) {
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }
    await updateDoc(doc(db, USERS_COLLECTION, userId), {
        verified: false,
        verificationRejected: true,
        rejectedAt: serverTimestamp(),
        rejectedBy: auth.currentUser.uid,
        status: "suspended",
        updatedAt: serverTimestamp(),
    });
    return { userId, rejected: true };
}

// ── Procurement requests ──────────────────────────────────────────────────────

export async function getProcurementRequests() {
    requireFirestore();
    const q = query(
        collection(db, PROCUREMENT_COLLECTION),
        orderBy("createdAt", "desc"),
    );
    const snapshot = await getDocs(q);
    return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function updateProcurementStatus(requestId, status) {
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }
    await updateDoc(doc(db, PROCUREMENT_COLLECTION, requestId), {
        status,
        reviewedAt: serverTimestamp(),
        reviewedBy: auth.currentUser.uid,
        updatedAt: serverTimestamp(),
    });
    return { requestId, status };
}
export async function setAdminUserRole(userId, role) {
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }
    await updateDoc(doc(db, USERS_COLLECTION, userId), {
        role,
        updatedAt: serverTimestamp(),
    });
    return { userId, role };
}