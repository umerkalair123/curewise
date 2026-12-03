import { saveEncryptedMedicineRecord } from "@/features/patient/services/userMedicineHistoryService.js";
import { ISLAMABAD_TEST_PHARMACIES } from "@/features/exchange/data/islamabadPharmaciesData.js";

const SANDBOX_SESSION_KEY = "curewise_sandbox_session_v1";
const SANDBOX_CATALOGUE_KEY = "curewise_sandbox_pharmacy_catalogue_v1";
const SANDBOX_SEEDED_KEY = "curewise_sandbox_seeded_v1";

export const SANDBOX_PASSWORD = "sandbox123";

export const SANDBOX_ACCOUNTS = {
  user: {
    key: "user",
    label: "General User",
    badge: "Encrypted History • OCR+AI • Consultation",
    homePath: "/dashboard",
    user: {
      uid: "sandbox-user-pk",
      email: "demo.user@curewise.pk",
      displayName: "Ahmad Raza (Sandbox User)",
      emailVerified: true,
      isSandbox: true,
    },
    profile: {
      uid: "sandbox-user-pk",
      fullName: "Ahmad Raza",
      email: "demo.user@curewise.pk",
      city: "Islamabad",
      role: "user",
      status: "active",
      isSandbox: true,
    },
  },
  pharmacy: {
    key: "pharmacy",
    label: "Verified Pharmacy",
    badge: "Profile Catalogue • Patient Chat • Stock Alerts",
    homePath: "/dashboard",
    user: {
      uid: "sandbox-pharmacy-pk",
      email: "demo.pharmacy@curewise.pk",
      displayName: "Shaheen Health Care Pharmacy",
      emailVerified: true,
      isSandbox: true,
    },
    profile: {
      uid: "sandbox-pharmacy-pk",
      fullName: "Dr. Usman Tariq (Pharmacist)",
      pharmacyName: "Shaheen Health Care Pharmacy (F-10)",
      drapLicenseNumber: "DRAP-ISB-09412",
      email: "demo.pharmacy@curewise.pk",
      city: "Islamabad",
      role: "pharmacy",
      status: "active",
      verified: true,
      isSandbox: true,
    },
  },
  distributor: {
    key: "distributor",
    label: "DSL Distributor",
    badge: "Wholesale Formula Offers (B2B Only)",
    homePath: "/distributor-requests",
    user: {
      uid: "sandbox-distributor-pk",
      email: "demo.distributor@curewise.pk",
      displayName: "Premier Pharma Distribution",
      emailVerified: true,
      isSandbox: true,
    },
    profile: {
      uid: "sandbox-distributor-pk",
      fullName: "Bilal Mehmood",
      distributorName: "Premier Pharma Distribution (DSL)",
      dslLicenseNumber: "DSL-PK-44210",
      email: "demo.distributor@curewise.pk",
      city: "Islamabad",
      role: "distributor",
      status: "active",
      verified: true,
      isSandbox: true,
    },
  },
  admin: {
    key: "admin",
    label: "System Admin",
    badge: "Governance & License Verification",
    homePath: "/admin/dashboard",
    user: {
      uid: "sandbox-admin-pk",
      email: "demo.admin@curewise.pk",
      displayName: "CureWise Admin (Sandbox)",
      emailVerified: true,
      isSandbox: true,
    },
    profile: {
      uid: "sandbox-admin-pk",
      fullName: "CureWise Admin",
      email: "demo.admin@curewise.pk",
      city: "Islamabad",
      role: "admin",
      status: "active",
      verified: true,
      isSandbox: true,
    },
  },
};

export const DEFAULT_SANDBOX_CATALOGUE = ISLAMABAD_TEST_PHARMACIES[0].catalogue.map(
  (item) => ({
    ...item,
    pharmacyId: "sandbox-pharmacy-pk",
    pharmacyName: "Shaheen Health Care Pharmacy (F-10 Markaz)",
    city: "Islamabad",
  }),
);

export function getSandboxCatalogueItems() {
  try {
    const raw = globalThis.localStorage?.getItem(SANDBOX_CATALOGUE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    /* fallback to default */
  }
  return DEFAULT_SANDBOX_CATALOGUE;
}

export function saveSandboxCatalogueItems(items) {
  try {
    globalThis.localStorage?.setItem(
      SANDBOX_CATALOGUE_KEY,
      JSON.stringify(items),
    );
  } catch {
    /* ignore */
  }
}

export function getStoredSandboxSession() {
  try {
    const raw = globalThis.sessionStorage?.getItem(SANDBOX_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.user?.uid && parsed?.profile?.role) {
      return parsed;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export async function activateSandboxRole(roleKey = "user") {
  const preset = SANDBOX_ACCOUNTS[roleKey] || SANDBOX_ACCOUNTS.user;
  const session = {
    roleKey: preset.key,
    user: { ...preset.user },
    profile: { ...preset.profile },
  };

  try {
    globalThis.sessionStorage?.setItem(
      SANDBOX_SESSION_KEY,
      JSON.stringify(session),
    );
    if (!globalThis.localStorage?.getItem(SANDBOX_CATALOGUE_KEY)) {
      saveSandboxCatalogueItems(DEFAULT_SANDBOX_CATALOGUE);
    }
  } catch {
    /* ignore */
  }

  // Seed initial encrypted medicine history asynchronously so 1-click sandbox login is instantaneous
  void (async () => {
    try {
      if (!globalThis.localStorage?.getItem(SANDBOX_SEEDED_KEY)) {
        globalThis.localStorage?.setItem(SANDBOX_SEEDED_KEY, "true");
        await saveEncryptedMedicineRecord(SANDBOX_ACCOUNTS.user.user, {
          medicineName: "Augmentin 625mg (GSK)",
          brandName: "Augmentin 625mg (GSK)",
          genericFormula: "Amoxicillin + Clavulanic Acid",
          dosageForm: "Tablet",
          declaration: "taking",
          source: "prescription",
          notes: "Active brand being taken — encrypted in private user vault.",
        });
        await saveEncryptedMedicineRecord(SANDBOX_ACCOUNTS.user.user, {
          medicineName: "Risek 20mg (Getz)",
          brandName: "Risek 20mg (Getz)",
          genericFormula: "Omeprazole",
          dosageForm: "Capsule",
          declaration: "in_progress",
          source: "search",
          notes: "14-day course still in progress.",
        });
      }
    } catch {
      /* ignore crypto seed errors in older environments */
    }
  })();

  return { ...session, homePath: preset.homePath };
}

export function updateStoredSandboxProfile(updates) {
  const current = getStoredSandboxSession();
  if (!current) return null;
  const next = {
    ...current,
    user: {
      ...current.user,
      displayName: updates.fullName || current.user.displayName,
    },
    profile: {
      ...current.profile,
      ...updates,
    },
  };
  try {
    globalThis.sessionStorage?.setItem(
      SANDBOX_SESSION_KEY,
      JSON.stringify(next),
    );
  } catch {
    /* ignore */
  }
  return next.profile;
}

export function clearSandboxSession() {
  try {
    globalThis.sessionStorage?.removeItem(SANDBOX_SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function matchSandboxCredentials(email, password) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (String(password || "") !== SANDBOX_PASSWORD) return null;
  return (
    Object.values(SANDBOX_ACCOUNTS).find(
      (acc) => acc.user.email.toLowerCase() === cleanEmail,
    ) || null
  );
}
