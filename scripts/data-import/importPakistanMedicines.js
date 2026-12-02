import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  getPakistanMedicineDocumentId,
  PAKISTAN_DATASET_SOURCE,
} from "../../src/features/medicines/domain/medicineNormalization.js";
import { transformPakistanMedicineRecord } from "../../src/features/medicines/domain/medicineTransformers.js";
import {
  commitBatch,
  getBoolean,
  getNumber,
  initializeAdmin,
  maxBatchSize,
  parseArgs,
  readProgress,
  resolveDatasetPath,
  saveProgress,
  timestampFields,
} from "./importHelpers.js";

const progressIdDefault = "pakistan_medicines_complete";

export async function importPakistanMedicines(options = {}) {
  const args = parseArgs(options.argv || process.argv.slice(2));
  const datasetPath = resolveDatasetPath(
    args.path ||
      process.env.PAKISTAN_MEDICINES_DATASET_PATH ||
      "./data/pakistan_medicines_complete.json",
    /^pakistan_medicines_complete.*\.json$/i,
  );
  const importLimit = getNumber(
    args.limit ?? process.env.PAKISTAN_IMPORT_LIMIT,
    0,
  );
  const chunkSize = getNumber(
    args.chunkSize ?? process.env.PAKISTAN_IMPORT_CHUNK_SIZE,
    0,
  );
  const configuredStartRow = getNumber(
    args.startRow ?? process.env.PAKISTAN_IMPORT_START_ROW,
    0,
  );
  const resume = getBoolean(
    args.resume ?? process.env.PAKISTAN_IMPORT_RESUME,
    false,
  );
  const noProgress = getBoolean(args.noProgress, false);
  const progressId = args.progressId || progressIdDefault;
  const serviceAccountPath =
    args.serviceAccount ||
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    "./firebase-service-account.json";

  if (!fs.existsSync(datasetPath)) {
    throw new Error(
      `Pakistan medicine dataset was not found at ${datasetPath}. Place the JSON at data/pakistan_medicines_complete.json or set PAKISTAN_MEDICINES_DATASET_PATH.`,
    );
  }

  const payload = JSON.parse(fs.readFileSync(datasetPath, "utf8"));
  if (!payload.dataset || !Array.isArray(payload.medicines)) {
    throw new Error(
      "The Pakistan dataset must contain a dataset object and a medicines array.",
    );
  }

  const firestore = initializeAdmin(serviceAccountPath);
  const savedProgress =
    resume && !noProgress ? await readProgress(firestore, progressId) : null;
  const startRow =
    resume && savedProgress?.lastProcessedRow >= 0
      ? savedProgress.lastProcessedRow + 1
      : configuredStartRow;
  const priorImported = resume ? savedProgress?.importedCount || 0 : 0;
  const priorSkipped = resume ? savedProgress?.skippedCount || 0 : 0;
  const priorFailed = resume ? savedProgress?.failedCount || 0 : 0;

  let batch = firestore.batch();
  let pendingWrites = 0;
  let importedThisRun = 0;
  let skippedInvalid = 0;
  let skippedDuplicateIds = 0;
  let failedThisRun = 0;
  let lastProcessedRow = startRow - 1;
  let stoppedByLimit = false;
  let stoppedByChunk = false;
  const seenIds = new Set();

  console.log(`Dataset path: ${datasetPath}`);
  console.log(`Dataset: ${payload.dataset.name || "Pakistan medicines"}`);
  console.log(`Medicine records: ${payload.medicines.length}`);
  console.log(`Import start row: ${startRow}`);
  console.log(`Import limit: ${importLimit || "none"}`);
  console.log(`Import chunk size: ${chunkSize || "none"}`);
  console.log(`Firestore batch size: ${maxBatchSize}`);
  if (resume && !noProgress) {
    console.log(
      savedProgress?.lastProcessedRow >= 0
        ? `Resuming from import_progress/${progressId} at row ${startRow}.`
        : `No saved progress found at import_progress/${progressId}; starting at row ${startRow}.`,
    );
  }

  for (
    let rowIndex = startRow;
    rowIndex < payload.medicines.length;
    rowIndex += 1
  ) {
    if (importLimit > 0 && priorImported + importedThisRun >= importLimit) {
      stoppedByLimit = true;
      break;
    }

    if (chunkSize > 0 && importedThisRun >= chunkSize) {
      stoppedByChunk = true;
      break;
    }

    lastProcessedRow = rowIndex;
    const rawRecord = payload.medicines[rowIndex];
    const documentId = getPakistanMedicineDocumentId(rawRecord);
    const medicine = transformPakistanMedicineRecord(rawRecord);

    if (!documentId || !medicine) {
      skippedInvalid += 1;
      continue;
    }

    if (seenIds.has(documentId)) {
      skippedDuplicateIds += 1;
      continue;
    }
    seenIds.add(documentId);

    try {
      batch.set(
        firestore.collection("medicines").doc(documentId),
        {
          ...medicine,
          ...timestampFields(),
        },
        { merge: true },
      );
      pendingWrites += 1;
      importedThisRun += 1;

      if (pendingWrites >= maxBatchSize) {
        console.log(
          `Committing ${pendingWrites} Pakistan medicine records... total prepared: ${
            priorImported + importedThisRun
          }`,
        );
        await commitBatch(batch, pendingWrites);
        if (!noProgress) {
          await saveProgress(firestore, progressId, {
            sourceFile: path.basename(datasetPath),
            lastProcessedRow,
            importedCount: priorImported + importedThisRun,
            skippedCount: priorSkipped + skippedInvalid + skippedDuplicateIds,
            failedCount: priorFailed + failedThisRun,
            status: "paused",
          });
        }
        batch = firestore.batch();
        pendingWrites = 0;
      }
    } catch (error) {
      failedThisRun += 1;
      throw new Error(
        `Failed while importing ${documentId} at row ${rowIndex}: ${error.message}`,
      );
    }
  }

  if (pendingWrites) {
    console.log(
      `Committing final ${pendingWrites} Pakistan medicine records...`,
    );
    await commitBatch(batch, pendingWrites);
  }

  const reachedEnd = lastProcessedRow >= payload.medicines.length - 1;
  const status = reachedEnd ? "completed" : "paused";
  const importedCount = priorImported + importedThisRun;
  const skippedCount = priorSkipped + skippedInvalid + skippedDuplicateIds;
  const failedCount = priorFailed + failedThisRun;

  await firestore
    .collection("medicine_dataset_metadata")
    .doc(PAKISTAN_DATASET_SOURCE)
    .set(
      {
        ...payload.dataset,
        source: PAKISTAN_DATASET_SOURCE,
        sourceFile: path.basename(datasetPath),
        lastProcessedRow,
        importedCount,
        status,
        updatedAt: timestampFields().updatedAt,
      },
      { merge: true },
    );

  if (!noProgress) {
    await saveProgress(firestore, progressId, {
      sourceFile: path.basename(datasetPath),
      lastProcessedRow,
      importedCount,
      skippedCount,
      failedCount,
      status,
    });
  }

  console.log("Pakistan medicine import complete.");
  console.log(`Imported or updated this run: ${importedThisRun}`);
  console.log(`Imported or updated total: ${importedCount}`);
  console.log(`Last processed row: ${lastProcessedRow}`);
  console.log(`Skipped invalid records: ${skippedInvalid}`);
  console.log(`Skipped duplicate IDs in file: ${skippedDuplicateIds}`);
  console.log(`Failed records: ${failedCount}`);
  console.log(`Progress status: ${status}`);
  if (stoppedByChunk) {
    console.log("Stopped after reaching the configured chunk size.");
  } else if (stoppedByLimit) {
    console.log("Stopped after reaching the configured import limit.");
  }

  return {
    importedThisRun,
    importedCount,
    lastProcessedRow,
    skippedCount,
    failedCount,
    status,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  importPakistanMedicines().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
