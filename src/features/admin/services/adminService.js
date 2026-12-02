import {
    collection,
    doc,
    getDocs,
    orderBy,
    query,
    serverTimestamp,
    updateDoc,
} from "firebase/firestore";
import { auth } from "@/config/firebaseAuth.js";
import { db } from "@/config/firebaseFirestore.js";
import {
    getStoredSandboxSession,
    SANDBOX_ACCOUNTS,
} from "@/features/auth/services/sandboxDemoService.js";
import { ISLAMABAD_TEST_DISTRIBUTORS } from "@/features/exchange/data/islamabadDistributorsData.js";
import { ISLAMABAD_TEST_PHARMACIES } from "@/features/exchange/data/islamabadPharmaciesData.js";

const USERS_COLLECTION = "users";
const PROCUREMENT_COLLECTION = "procurementRequests";
const SANDBOX_PARTNERS_KEY = "curewise_sandbox_admin_partners_v1";

function isSandboxAdmin() {
    const session = getStoredSandboxSession();
    return Boolean(session?.user?.isSandbox && session?.profile?.role === "admin");
}

function buildInitialSandboxAccounts() {
    const nowIso = "2026-12-01T09:00:00.000Z";
    const pendingApplications = [
        {
            id: "pending-pharm-g11",
            uid: "pending-pharm-g11",
            fullName: "Dr. Tariq Mehmood",
            pharmacyName: "G-11 Community Chemist",
            email: "g11chemist@islamabad.pk",
            city: "Islamabad",
            role: "pharmacy",
            drapLicenseNumber: "DRAP-ISB-14820",
            status: "pending",
            verified: false,
            verificationRejected: false,
            createdAt: "2026-12-02T10:15:00.000Z",
        },
        {
            id: "pending-dist-i11",
            uid: "pending-dist-i11",
            fullName: "Sajid Hussain",
            distributorName: "Islamabad MedLine Logistics (I-11)",
            email: "dispatch@medline.pk",
            city: "Islamabad",
            role: "distributor",
            dslLicenseNumber: "DSL-ISB-51092",
            status: "pending",
            verified: false,
            verificationRejected: false,
            createdAt: "2026-12-02T11:40:00.000Z",
        },
        {
            id: "pending-pharm-f6",
            uid: "pending-pharm-f6",
            fullName: "Dr. Sanaullah Khan",
            pharmacyName: "Margalla Care Pharmacy (F-6)",
            email: "margalla.care@islamabad.pk",
            city: "Islamabad",
            role: "pharmacy",
            drapLicenseNumber: "DRAP-ISB-15004",
            status: "pending",
            verified: false,
            verificationRejected: false,
            createdAt: "2026-12-02T13:05:00.000Z",
        },
    ];

    const verifiedPharmacies = ISLAMABAD_TEST_PHARMACIES.map((p) => ({
        id: p.id,
        uid: p.id,
        fullName: p.fullName,
        pharmacyName: p.pharmacyName,
        email: `${p.id}@curewise.pk`,
        city: p.city || "Islamabad",
        role: "pharmacy",
        drapLicenseNumber: p.drapLicenseNumber,
        status: "active",
        verified: true,
        verificationRejected: false,
        createdAt: nowIso,
    }));

    const verifiedDistributors = ISLAMABAD_TEST_DISTRIBUTORS.map((d) => ({
        id: d.id,
        uid: d.id,
        fullName: d.distributorName,
        distributorName: d.distributorName,
        email: `${d.id}@curewise.pk`,
        city: d.city || "Islamabad",
        role: "distributor",
        dslLicenseNumber: d.dslLicenseNumber,
        status: "active",
        verified: true,
        verificationRejected: false,
        createdAt: nowIso,
    }));

    const regularUser = {
        id: SANDBOX_ACCOUNTS.user.profile.uid,
        ...SANDBOX_ACCOUNTS.user.profile,
        createdAt: nowIso,
    };

    return [
        ...pendingApplications,
        ...verifiedPharmacies,
        ...verifiedDistributors,
        regularUser,
    ];
}

function readSandboxAccounts() {
    try {
        const raw = globalThis.localStorage?.getItem(SANDBOX_PARTNERS_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch {
        /* fallback */
    }
    return buildInitialSandboxAccounts();
}

function writeSandboxAccounts(list) {
    try {
        globalThis.localStorage?.setItem(
            SANDBOX_PARTNERS_KEY,
            JSON.stringify(list),
        );
    } catch {
        /* ignore */
    }
}

function requireFirestore() {
    if (!db) {
        throw new Error("User management is not configured.");
    }
}

export async function getAdminUsers() {
    if (isSandboxAdmin()) {
        return readSandboxAccounts().filter((u) => u.status !== "removed");
    }
    requireFirestore();
    const snapshot = await getDocs(collection(db, USERS_COLLECTION));
    return snapshot.docs
        .map((item) => ({ id: item.id, ...item.data() }))
        .filter((user) => user.status !== "removed")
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

export async function setAdminUserStatus(userId, status) {
    if (isSandboxAdmin()) {
        const next = readSandboxAccounts().map((u) =>
            u.id === userId ? { ...u, status } : u,
        );
        writeSandboxAccounts(next);
        return { userId, status };
    }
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
    if (isSandboxAdmin()) {
        const next = readSandboxAccounts().map((u) =>
            u.id === userId ? { ...u, status: "removed" } : u,
        );
        writeSandboxAccounts(next);
        return { userId, removed: true, mode: "access" };
    }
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
    const all = await getAllPharmacies();
    return all.filter((u) => !u.verified && !u.verificationRejected);
}

export async function getAllPharmacies() {
    if (isSandboxAdmin()) {
        return readSandboxAccounts().filter(
            (u) =>
                ["pharmacy", "distributor"].includes(u.role) &&
                u.status !== "removed",
        );
    }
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

export async function verifyPharmacy(userId, note = "") {
    if (isSandboxAdmin()) {
        const next = readSandboxAccounts().map((u) =>
            u.id === userId
                ? {
                      ...u,
                      verified: true,
                      verificationRejected: false,
                      status: "active",
                      verificationNote: String(note || "").trim(),
                      verifiedAt: new Date().toISOString(),
                  }
                : u,
        );
        writeSandboxAccounts(next);
        return { userId, verified: true };
    }
    requireFirestore();
    if (!auth || !auth.currentUser || !auth.currentUser.uid) {
        throw new Error("An administrator session is required.");
    }
    await updateDoc(doc(db, USERS_COLLECTION, userId), {
        verified: true,
        verificationRejected: false,
        verifiedAt: serverTimestamp(),
        verifiedBy: auth.currentUser.uid,
        status: "active",
        updatedAt: serverTimestamp(),
    });
    return { userId, verified: true };
}

export async function rejectPharmacy(userId, note = "") {
    if (isSandboxAdmin()) {
        const next = readSandboxAccounts().map((u) =>
            u.id === userId
                ? {
                      ...u,
                      verified: false,
                      verificationRejected: true,
                      status: "suspended",
                      verificationNote: String(note || "").trim(),
                      rejectedAt: new Date().toISOString(),
                  }
                : u,
        );
        writeSandboxAccounts(next);
        return { userId, rejected: true };
    }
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
    if (isSandboxAdmin()) {
        return [];
    }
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
