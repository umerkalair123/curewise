import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import {
  FieldValue,
  getFirestore,
  initializeFirestore,
  type Firestore,
} from "firebase-admin/firestore";
import type {
  PakistanMedicine,
  PakistanMedicineDataset,
} from "../../src/types/pakistanMedicine.js";
import {
  PAKISTAN_MEDICINE_SOURCE,
  preparePakistanMedicineDocument,
  validatePakistanMedicine,
} from "./pakistanMedicineImportUtils.js";
import {
  compareMedicineQuality,
  createMedicineDisplayKey,
} from "../../src/utils/medicineIdentity.js";

const projectRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
const collectionName = "medicines";
const maximumBatchSize = 400;

interface SelectedMedicine {
  medicine: PakistanMedicine;
  rowIndex: number;
  prepared: Record<string, unknown>;
  canonicalProductKey: string;
}

interface SelectedRow {
  medicine: PakistanMedicine;
  rowIndex: number;
}

interface ImportResult {
  totalDatasetRecords: number;
  selectedRecords: number;
  importedRecords: number;
  skippedRecords: number;
  failedRecords: number;
  validRecords: number;
  uniqueRecords: number;
  duplicateRecordsSkipped: number;
  existingDocumentsSkipped: number;
  startingRow: number;
  endingRow: number;
}

function envNumber(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

function envBoolean(name: string, fallback = false): boolean {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "y"].includes(value.toLowerCase());
}

function getErrorCode(error: unknown): number | string | undefined {
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: number | string }).code;
  return code;
}

function isRetryableFirestoreError(error: unknown): boolean {
  const code = getErrorCode(error);
  return [4, 8, 13, 14, 429, "4", "8", "13", "14", "429"].includes(
    code as never,
  );
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function retryFirestoreOperation<T>(
  operation: () => Promise<T>,
  label: string,
  attempts: number,
  baseDelayMs: number,
): Promise<T> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const canRetry = attempt < attempts && isRetryableFirestoreError(error);
      if (!canRetry) throw error;

      const delayMs = Math.min(baseDelayMs * 2 ** (attempt - 1), 30_000);
      console.warn(
        `${label} was temporarily unavailable (attempt ${attempt}/${attempts}); retrying in ${delayMs}ms.`,
      );
      await wait(delayMs);
    }
  }

  throw new Error(`${label} failed after ${attempts} attempts.`);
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
      "Firebase Admin credentials were not found. Set FIREBASE_SERVICE_ACCOUNT_PATH in .env.",
    );
  }
  const serviceAccount = JSON.parse(
    fs.readFileSync(serviceAccountPath, "utf8"),
  ) as object;
  const app = initializeApp({ credential: cert(serviceAccount) });
  return initializeFirestore(app, {
    preferRest: envBoolean("FIRESTORE_PREFER_REST", true),
  });
}

function readDataset(): {
  datasetPath: string;
  payload: PakistanMedicineDataset;
} {
  const datasetPath = resolveProjectPath(
    process.env.PAKISTAN_MEDICINES_10000_DATASET_PATH ||
      "./data/pakistan_medicines_10000_complete.json",
  );
  if (!fs.existsSync(datasetPath)) {
    throw new Error(`Medicine dataset was not found at ${datasetPath}.`);
  }
  const payload = JSON.parse(
    fs.readFileSync(datasetPath, "utf8"),
  ) as Partial<PakistanMedicineDataset>;
  if (!payload.dataset || !Array.isArray(payload.medicines)) {
    throw new Error(
      "The medicine dataset must contain dataset metadata and a medicines array.",
    );
  }
  return { datasetPath, payload: payload as PakistanMedicineDataset };
}

function selectMedicines(
  medicines: PakistanMedicine[],
  startingRow: number,
  limit: number,
  onlyReal: boolean,
  onlySynthetic: boolean,
): SelectedRow[] {
  const selected: SelectedRow[] = [];
  for (let rowIndex = startingRow; rowIndex < medicines.length; rowIndex += 1) {
    const medicine = medicines[rowIndex];
    if (onlyReal && medicine?.isSynthetic !== false) continue;
    if (onlySynthetic && medicine?.isSynthetic !== true) continue;
    selected.push({ medicine, rowIndex });
    if (limit > 0 && selected.length >= limit) break;
  }
  return selected;
}

export async function importPakistanMedicines(): Promise<ImportResult> {
  const { datasetPath, payload } = readDataset();
  const startingRow = envNumber("IMPORT_START_ROW", 0);
  const importLimit = envNumber("IMPORT_LIMIT", 10000);
  const onlyReal = envBoolean("IMPORT_ONLY_REAL");
  const onlySynthetic = envBoolean("IMPORT_ONLY_SYNTHETIC");
  const overwrite = envBoolean("IMPORT_OVERWRITE");
  // Keep this importer independent from the CSV importer's global batch setting.
  const batchSize = Math.min(
    Math.max(envNumber("PAKISTAN_FIRESTORE_BATCH_SIZE", 100), 1),
    maximumBatchSize,
  );
  const importConcurrency = Math.min(
    Math.max(envNumber("PAKISTAN_IMPORT_CONCURRENCY", 1), 1),
    8,
  );
  const firestoreRetryAttempts = Math.min(
    Math.max(envNumber("FIRESTORE_RETRY_ATTEMPTS", 6), 1),
    10,
  );
  const firestoreRetryDelayMs = Math.min(
    Math.max(envNumber("FIRESTORE_RETRY_DELAY_MS", 1000), 250),
    10_000,
  );

  if (onlyReal && onlySynthetic) {
    throw new Error(
      "IMPORT_ONLY_REAL and IMPORT_ONLY_SYNTHETIC cannot both be true.",
    );
  }
  if (startingRow >= payload.medicines.length) {
    throw new Error("IMPORT_START_ROW is beyond the end of the dataset.");
  }

  const selectedRows = selectMedicines(
    payload.medicines,
    startingRow,
    importLimit,
    onlyReal,
    onlySynthetic,
  );
  const validRecords: SelectedMedicine[] = [];
  let invalidRecordsSkipped = 0;
  selectedRows.forEach(({ medicine, rowIndex }) => {
    if (!validatePakistanMedicine(medicine)) {
      invalidRecordsSkipped += 1;
      console.warn(`Skipped invalid medicine at row ${rowIndex}.`);
      return;
    }
    const prepared = preparePakistanMedicineDocument(medicine);
    validRecords.push({
      medicine,
      rowIndex,
      prepared,
      canonicalProductKey:
        String(
          prepared.canonicalProductKey || createMedicineDisplayKey(medicine),
        ) || `id:${medicine.id}`,
    });
  });

  const preferredByKey = new Map<string, SelectedMedicine>();
  let duplicateRecordsSkipped = 0;
  validRecords.forEach((candidate) => {
    const current = preferredByKey.get(candidate.canonicalProductKey);
    if (!current) {
      preferredByKey.set(candidate.canonicalProductKey, candidate);
      return;
    }
    duplicateRecordsSkipped += 1;
    if (compareMedicineQuality(candidate.medicine, current.medicine) < 0) {
      preferredByKey.set(candidate.canonicalProductKey, candidate);
    }
  });
  const selected = [...preferredByKey.values()].sort(
    (a, b) => a.rowIndex - b.rowIndex,
  );
  const endingRow = selected.at(-1)?.rowIndex ?? startingRow - 1;
  const firestore = initializeAdminFirestore();
  let importedRecords = 0;
  let existingDocumentsSkipped = 0;
  let failedRecords = 0;
  let metadataWriteFailed = false;

  console.log(`Total dataset records: ${payload.medicines.length}`);
  console.log(`Selected records: ${selectedRows.length}`);
  console.log(`Valid records: ${validRecords.length}`);
  console.log(`Unique records: ${selected.length}`);
  console.log(`Duplicate records skipped: ${duplicateRecordsSkipped}`);
  console.log(`Starting row: ${startingRow}`);
  console.log(`Ending row: ${endingRow}`);
  console.log(`Collection: ${collectionName}`);
  console.log(`Import version: ${payload.dataset.version}`);
  console.log(`Overwrite existing documents: ${overwrite}`);
  console.log(`Batch size: ${batchSize}`);
  console.log(`Concurrent batches: ${importConcurrency}`);
  console.log(`Firestore retry attempts: ${firestoreRetryAttempts}`);
  console.log(`Dataset file: ${path.basename(datasetPath)}`);
  console.log(
    "Duplicate protection is enabled; existing documents will be skipped.",
  );

  const importChunk = async (chunk: SelectedMedicine[], offset: number) => {
    const chunkStart = chunk[0]?.rowIndex ?? startingRow;
    const chunkEnd = chunk.at(-1)?.rowIndex ?? chunkStart;
    console.log(`Processing rows ${chunkStart}-${chunkEnd}...`);
    const valid = chunk;
    if (!valid.length) return;

    const references = valid.map(({ medicine }) =>
      firestore.collection(collectionName).doc(medicine.id),
    );
    const existingSnapshots = overwrite
      ? []
      : await retryFirestoreOperation(
          () => firestore.getAll(...references),
          "Firestore duplicate check",
          firestoreRetryAttempts,
          firestoreRetryDelayMs,
        );
    const existingCount = overwrite
      ? 0
      : existingSnapshots.filter((snapshot) => snapshot.exists).length;
    console.log(
      `Checked rows ${chunkStart}-${chunkEnd}: ${existingCount} existing, ${valid.length - existingCount} ready to import.`,
    );
    const batch = firestore.batch();
    let pendingWrites = 0;

    valid.forEach(({ medicine }, index) => {
      const exists = overwrite ? false : existingSnapshots[index].exists;
      if (exists && !overwrite) {
        existingDocumentsSkipped += 1;
        return;
      }
      const document = {
        ...valid[index].prepared,
        importVersion: payload.dataset.version,
        updatedAt: FieldValue.serverTimestamp(),
        ...(overwrite || !exists || !existingSnapshots[index].get("createdAt")
          ? { createdAt: FieldValue.serverTimestamp() }
          : {}),
      };
      batch.set(references[index], document, { merge: overwrite });
      pendingWrites += 1;
    });

    if (!pendingWrites) {
      console.log(
        `Completed rows ${chunkStart}-${chunkEnd}: all documents already existed or were skipped.`,
      );
      return;
    }
    try {
      await retryFirestoreOperation(
        () => batch.commit(),
        `Firestore batch commit (${pendingWrites} records)`,
        firestoreRetryAttempts,
        firestoreRetryDelayMs,
      );
      importedRecords += pendingWrites;
      console.log(
        `Committed ${pendingWrites} records from rows ${chunkStart}-${chunkEnd} (${Math.min(offset + chunk.length, selected.length)}/${selected.length} selected).`,
      );
    } catch (error) {
      failedRecords += pendingWrites;
      console.error(
        `A batch containing ${pendingWrites} records could not be imported: ${error instanceof Error ? error.message : "Unknown import error"}`,
      );
    }
  };

  const importWindowSize = batchSize * importConcurrency;
  for (
    let windowOffset = 0;
    windowOffset < selected.length;
    windowOffset += importWindowSize
  ) {
    const imports: Promise<void>[] = [];
    for (
      let offset = windowOffset;
      offset < Math.min(windowOffset + importWindowSize, selected.length);
      offset += batchSize
    ) {
      imports.push(
        importChunk(selected.slice(offset, offset + batchSize), offset),
      );
    }
    await Promise.all(imports);
  }

  try {
    await retryFirestoreOperation(
      () =>
        firestore
          .collection("medicine_dataset_metadata")
          .doc(PAKISTAN_MEDICINE_SOURCE)
          .set(
            {
              ...payload.dataset,
              collectionName,
              source: PAKISTAN_MEDICINE_SOURCE,
              sourceFile: path.basename(datasetPath),
              lastImportStartRow: startingRow,
              lastImportEndRow: endingRow,
              lastImportSelected: selected.length,
              lastImportImported: importedRecords,
              lastImportSkipped:
                invalidRecordsSkipped +
                duplicateRecordsSkipped +
                existingDocumentsSkipped,
              lastImportValidRecords: validRecords.length,
              lastImportUniqueRecords: selected.length,
              lastImportDuplicateRecords: duplicateRecordsSkipped,
              lastImportExistingDocumentsSkipped: existingDocumentsSkipped,
              lastImportFailed: failedRecords,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true },
          ),
      "Firestore import metadata write",
      Math.min(firestoreRetryAttempts, 3),
      firestoreRetryDelayMs,
    );
  } catch (error) {
    metadataWriteFailed = true;
    console.warn(
      `Medicine records were processed, but import metadata could not be saved: ${error instanceof Error ? error.message : "Unknown Firebase error"}`,
    );
  }

  const skippedRecords =
    invalidRecordsSkipped + duplicateRecordsSkipped + existingDocumentsSkipped;
  const result: ImportResult = {
    totalDatasetRecords: payload.medicines.length,
    selectedRecords: selected.length,
    importedRecords,
    skippedRecords,
    failedRecords,
    validRecords: validRecords.length,
    uniqueRecords: selected.length,
    duplicateRecordsSkipped,
    existingDocumentsSkipped,
    startingRow,
    endingRow,
  };
  console.log(`Successfully imported records: ${importedRecords}`);
  console.log(`Valid records: ${validRecords.length}`);
  console.log(`Unique records: ${selected.length}`);
  console.log(`Duplicate records skipped: ${duplicateRecordsSkipped}`);
  console.log(`Existing documents skipped: ${existingDocumentsSkipped}`);
  console.log(`Skipped records: ${skippedRecords}`);
  console.log(`Failed records: ${failedRecords}`);
  console.log(
    `Total execution result: ${failedRecords ? "completed with failures" : metadataWriteFailed ? "completed with warnings" : "completed successfully"}`,
  );
  return result;
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === path.resolve(process.argv[1])
) {
  importPakistanMedicines()
    .then((result) => {
      if (result.failedRecords) process.exitCode = 1;
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : "Import failed.");
      process.exitCode = 1;
    });
}
