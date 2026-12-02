import "dotenv/config";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { getBangladeshMedicineDocumentId } from "../../src/features/medicines/domain/medicineNormalization.js";
import { transformBangladeshMedicineRow } from "../../src/features/medicines/domain/medicineTransformers.js";
import {
  getBoolean,
  getNumber,
  initializeAdmin,
  parseArgs,
  resolveDatasetPath,
} from "./importHelpers.js";
import { runCsvImport } from "./runCsvImport.js";

export async function importBangladeshMedicineData(options = {}) {
  const args = parseArgs(options.argv || process.argv.slice(2));
  const datasetPath = resolveDatasetPath(
    args.path ||
      process.env.BANGLADESH_MEDICINE_DATASET_PATH ||
      "./data/bangladesh_medicine_prices.csv",
    /^bangladesh_medicine_prices.*\.csv$/i,
  );
  const importLimit = getNumber(
    args.limit || process.env.BANGLADESH_IMPORT_LIMIT,
    0,
  );
  const chunkSize = getNumber(
    args.chunkSize || process.env.BANGLADESH_IMPORT_CHUNK_SIZE,
    0,
  );
  const currency =
    args.currency || process.env.BANGLADESH_PRICE_CURRENCY || "BDT";
  const serviceAccountPath =
    args.serviceAccount ||
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    "./firebase-service-account.json";

  if (!fs.existsSync(datasetPath)) {
    throw new Error(
      `Bangladesh dataset was not found at ${datasetPath}. Place it at data/bangladesh_medicine_prices.csv or set BANGLADESH_MEDICINE_DATASET_PATH.`,
    );
  }

  console.log(`Price currency: ${currency}`);
  return runCsvImport({
    firestore: initializeAdmin(serviceAccountPath),
    datasetPath,
    progressId: args.progressId || "bangladesh_medicine_prices",
    resume: getBoolean(
      args.resume ?? process.env.BANGLADESH_IMPORT_RESUME,
      false,
    ),
    noProgress: getBoolean(args.noProgress, false),
    configuredStartRow: getNumber(
      args.startRow || process.env.BANGLADESH_IMPORT_START_ROW,
      0,
    ),
    importLimit,
    chunkSize,
    label: "Bangladesh medicine price dataset",
    transformRow: (row) => transformBangladeshMedicineRow(row, currency),
    getDocumentId: getBangladeshMedicineDocumentId,
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  importBangladeshMedicineData().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
