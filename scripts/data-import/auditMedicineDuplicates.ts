import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import {
  getFirestore,
  initializeFirestore,
  type Firestore,
} from "firebase-admin/firestore";
import {
  compareMedicineQuality,
  createMedicineDisplayKey,
  normalizeMedicineText,
  isSameMedicine,
  type MedicineLike,
} from "../../src/utils/medicineIdentity.js";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const collectionName = "medicines";
const maximumBatchSize = 400;

type AuditRecord = MedicineLike & {
  id: string;
  brandName?: string;
  manufacturer?: string;
  isSynthetic?: boolean;
};

function envBoolean(name: string, fallback: boolean): boolean {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "y"].includes(value.toLowerCase());
}

function resolveProjectPath(value: string): string {
  return path.isAbsolute(value) ? value : path.resolve(projectRoot, value);
}

function initializeAdminFirestore(): Firestore {
  if (getApps().length) return getFirestore();
  const serviceAccountPath = resolveProjectPath(
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      "./firebase-service-account.json",
  );
  if (!fs.existsSync(serviceAccountPath)) {
    throw new Error(
      `Firebase Admin credentials were not found at ${serviceAccountPath}.`,
    );
  }
  const serviceAccount = JSON.parse(
    fs.readFileSync(serviceAccountPath, "utf8"),
  );
  const app = initializeApp({ credential: cert(serviceAccount) });
  return initializeFirestore(app, {
    preferRest: envBoolean("FIRESTORE_PREFER_REST", true),
  });
}

function getCanonicalKey(record: AuditRecord): string {
  return (
    normalizeMedicineText(record.canonicalProductKey) ||
    createMedicineDisplayKey(record) ||
    `id:${record.id}`
  );
}

function getBrandKey(record: AuditRecord): string {
  return normalizeMedicineText(
    record.normalizedBrandName || record.brandName || record.name,
  )
    .replace(/^cw\s+test\s+/, "")
    .replace(/\s+v\d+$/, "");
}

function toReportRecord(record: AuditRecord, canonicalProductKey: string) {
  return {
    id: record.id,
    canonicalProductKey,
    brandName: record.brandName || record.name || "",
    manufacturer: record.manufacturer || record.manufacturerName || "",
    isSynthetic: record.isSynthetic === true,
    source: record.source || "",
    recordType: record.recordType || "",
  };
}

async function writeReport(report: unknown): Promise<string> {
  const reportPath = resolveProjectPath(
    process.env.DUPLICATE_AUDIT_REPORT_PATH ||
      "backups/medicine-duplicate-audit.json",
  );
  fs.mkdirSync(path.dirname(reportPath), { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
  return reportPath;
}

async function deleteExactDuplicates(
  firestore: Firestore,
  groups: Array<{ key: string; records: AuditRecord[] }>,
): Promise<number> {
  if (process.env.CONFIRM_MEDICINE_DUPLICATE_CLEANUP !== "YES") {
    throw new Error(
      "Cleanup requires CONFIRM_MEDICINE_DUPLICATE_CLEANUP=YES. No documents were changed.",
    );
  }

  let deleted = 0;
  let batch = firestore.batch();
  let pending = 0;
  for (const group of groups) {
    const ordered = [...group.records].sort((a, b) =>
      compareMedicineQuality(a, b),
    );
    const preferred = ordered[0];
    for (const duplicate of ordered.slice(1)) {
      if (
        !isSameMedicine(preferred, duplicate) ||
        getBrandKey(preferred) !== getBrandKey(duplicate)
      ) {
        continue;
      }
      console.log(
        `Deleting exact duplicate ${duplicate.id}; retaining ${preferred.id}.`,
      );
      batch.delete(firestore.collection(collectionName).doc(duplicate.id));
      pending += 1;
      deleted += 1;
      if (pending >= maximumBatchSize) {
        await batch.commit();
        batch = firestore.batch();
        pending = 0;
      }
    }
  }
  if (pending) await batch.commit();
  return deleted;
}

export async function auditMedicineDuplicates(): Promise<void> {
  const firestore = initializeAdminFirestore();
  const dryRun = envBoolean("DUPLICATE_CLEANUP_DRY_RUN", true);
  const snapshot = await firestore.collection(collectionName).get();
  const groups = new Map<string, AuditRecord[]>();

  snapshot.docs.forEach((document) => {
    const record = { id: document.id, ...document.data() } as AuditRecord;
    const key = getCanonicalKey(record);
    const records = groups.get(key) || [];
    records.push(record);
    groups.set(key, records);
  });

  const duplicateGroups = [...groups.entries()]
    .filter(([, records]) => records.length > 1)
    .map(([key, records]) => ({ key, records }));
  const report = {
    generatedAt: new Date().toISOString(),
    collection: collectionName,
    dryRun,
    totalDocuments: snapshot.size,
    duplicateGroupCount: duplicateGroups.length,
    duplicateDocumentCount: duplicateGroups.reduce(
      (count, group) => count + group.records.length - 1,
      0,
    ),
    groups: duplicateGroups.map((group) => ({
      canonicalProductKey: group.key,
      records: group.records
        .sort((a, b) => compareMedicineQuality(a, b))
        .map((record) => toReportRecord(record, group.key)),
    })),
  };

  console.log(`Scanned medicine documents: ${snapshot.size}`);
  console.log(`Duplicate groups: ${duplicateGroups.length}`);
  console.log(
    `Duplicate documents beyond preferred records: ${report.duplicateDocumentCount}`,
  );
  duplicateGroups.forEach((group) => {
    console.log(`\nDuplicate group: ${group.key}`);
    group.records
      .sort((a, b) => compareMedicineQuality(a, b))
      .forEach((record) => {
        console.log(
          `- ${record.id} | ${record.brandName || record.name || ""} | ${record.manufacturer || record.manufacturerName || "Not available"} | synthetic=${record.isSynthetic === true}`,
        );
      });
  });

  const reportPath = await writeReport(report);
  console.log(`Audit report written to ${reportPath}`);

  if (dryRun) {
    console.log("Dry run enabled; no Firestore documents were changed.");
    return;
  }

  const deleted = await deleteExactDuplicates(firestore, duplicateGroups);
  console.log(`Deleted exact duplicate documents: ${deleted}`);
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  auditMedicineDuplicates().catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Duplicate audit failed.",
    );
    process.exitCode = 1;
  });
}
