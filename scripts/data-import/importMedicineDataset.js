import "dotenv/config";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import {
  getMedicineDocumentId,
  normalizeMedicineName,
} from "../../src/features/medicines/domain/medicineNormalization.js";
import { transformMedicineRow } from "../../src/features/medicines/domain/medicineTransformers.js";
import {
  getBoolean,
  getNumber,
  initializeAdmin,
  parseArgs,
  resolveDatasetPath,
} from "./importHelpers.js";
import { runCsvImport } from "./runCsvImport.js";

const progressIdDefault = "medicine_dataset";

function hasExplicitArg(argv, key) {
  return argv.some(
    (value) => value === `--${key}` || value.startsWith(`--${key}=`),
  );
}

function parseRequiredSearchNames(value, importLimit) {
  if (!value || value === "false") return [];
  const names = [
    ...new Set(value.split(",").map(normalizeMedicineName).filter(Boolean)),
  ];
  return importLimit > 0 ? names.slice(0, importLimit) : names;
}

export async function importMedicineDataset(options = {}) {
  const argv = options.argv || process.argv.slice(2);
  const args = parseArgs(argv);
  const datasetPath = resolveDatasetPath(
    args.path ||
      process.env.MEDICINE_DATASET_PATH ||
      "./data/medicine_dataset.csv",
    /^medicine_dataset.*\.csv$/i,
  );
  const importLimit = getNumber(args.limit || process.env.IMPORT_LIMIT, 10000);
  const chunkSize = getNumber(
    args.chunkSize || process.env.IMPORT_CHUNK_SIZE,
    10000,
  );
  const configuredStartRow = getNumber(
    args.startRow || process.env.IMPORT_START_ROW,
    0,
  );
  const resume = getBoolean(args.resume ?? process.env.IMPORT_RESUME, false);
  const noProgress = getBoolean(args.noProgress, false);
  const progressId = args.progressId || progressIdDefault;
  const requiredValue = hasExplicitArg(argv, "requiredNames")
    ? args.requiredNames
    : process.env.IMPORT_REQUIRED_SEARCH_NAMES;
  const requiredNames = parseRequiredSearchNames(requiredValue, importLimit);
  const pendingRequiredNames = new Set(requiredNames);
  const importedRequiredNames = new Set();
  const serviceAccountPath =
    args.serviceAccount ||
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    "./firebase-service-account.json";

  if (!fs.existsSync(datasetPath)) {
    throw new Error(
      `Medicine dataset was not found at ${datasetPath}. Place it at data/medicine_dataset.csv or set MEDICINE_DATASET_PATH.`,
    );
  }

  if (requiredNames.length) {
    console.log(`Reserved search names: ${requiredNames.join(", ")}`);
  }

  const firestore = initializeAdmin(serviceAccountPath);
  const result = await runCsvImport({
    firestore,
    datasetPath,
    progressId,
    resume,
    noProgress,
    configuredStartRow,
    importLimit,
    chunkSize,
    label: "Medicine dataset",
    transformRow: transformMedicineRow,
    getDocumentId: getMedicineDocumentId,
    canStop: () => pendingRequiredNames.size === 0,
    shouldImport: (context) => {
      const matched = [...pendingRequiredNames].filter((requiredName) =>
        context.medicine.normalizedName.startsWith(requiredName),
      );
      context.matchedRequiredNames = matched;
      return (
        matched.length > 0 ||
        !requiredNames.length ||
        context.capacity > pendingRequiredNames.size
      );
    },
    onImported: ({ matchedRequiredNames = [] }) => {
      matchedRequiredNames.forEach((requiredName) => {
        pendingRequiredNames.delete(requiredName);
        importedRequiredNames.add(requiredName);
      });
    },
  });

  if (requiredNames.length) {
    console.log(
      `Required names imported: ${
        importedRequiredNames.size
          ? [...importedRequiredNames].join(", ")
          : "none"
      }`,
    );
    if (pendingRequiredNames.size) {
      console.log(
        `Required names not found before stop: ${[...pendingRequiredNames].join(
          ", ",
        )}`,
      );
    }
  }

  return result;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  importMedicineDataset().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
