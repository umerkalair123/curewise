import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import {
  FieldValue,
  getFirestore,
  initializeFirestore,
} from "firebase-admin/firestore";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const projectRoot = path.resolve(__dirname, "../..");
export const maxBatchSize = Math.min(
  getNumber(process.env.FIRESTORE_BATCH_SIZE, 100),
  400,
);

export function parseArgs(argv) {
  return argv.reduce((args, value) => {
    if (!value.startsWith("--")) {
      return args;
    }

    const [key, rawValue = "true"] = value.slice(2).split("=");
    return { ...args, [key]: rawValue };
  }, {});
}

export function resolveFromProjectRoot(inputPath) {
  return path.isAbsolute(inputPath)
    ? inputPath
    : path.resolve(projectRoot, inputPath);
}

export function resolveDatasetPath(configuredPath, fallbackPattern) {
  const preferredPath = resolveFromProjectRoot(configuredPath);
  if (fs.existsSync(preferredPath)) {
    return preferredPath;
  }

  const dataDir = path.resolve(projectRoot, "data");
  if (!fs.existsSync(dataDir)) {
    return preferredPath;
  }

  const fallback = fs
    .readdirSync(dataDir)
    .find((fileName) => fallbackPattern.test(fileName));

  return fallback ? path.join(dataDir, fallback) : preferredPath;
}

export function getNumber(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function getBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  return ["1", "true", "yes", "y"].includes(value.toString().toLowerCase());
}

export function initializeAdmin(serviceAccountPath) {
  if (getApps().length) {
    return getFirestore();
  }

  const resolvedPath = resolveFromProjectRoot(serviceAccountPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(
      `Firebase service account file was not found at ${resolvedPath}. Download it from Firebase Console and set FIREBASE_SERVICE_ACCOUNT_PATH in .env.`,
    );
  }

  const serviceAccount = JSON.parse(fs.readFileSync(resolvedPath, "utf8"));

  const app = initializeApp({
    credential: cert(serviceAccount),
  });

  return initializeFirestore(app, {
    preferRest: getBoolean(process.env.FIRESTORE_PREFER_REST, true),
  });
}

export async function commitBatch(batch, pendingWrites) {
  if (!pendingWrites) {
    return;
  }

  const timeoutMs = getNumber(process.env.FIRESTORE_COMMIT_TIMEOUT_MS, 300000);
  const delayMs = getNumber(process.env.FIRESTORE_COMMIT_DELAY_MS, 1000);
  let timeoutId;

  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(
        new Error(
          `Firestore batch commit timed out after ${Math.round(
            timeoutMs / 1000,
          )} seconds. Check your internet connection, Firebase project, service account, and Firestore API status, then rerun the import.`,
        ),
      );
    }, timeoutMs);
  });

  try {
    await Promise.race([batch.commit(), timeout]);
  } finally {
    clearTimeout(timeoutId);
  }

  if (delayMs) {
    await new Promise((resolve) => {
      setTimeout(resolve, delayMs);
    });
  }
}

export async function readProgress(firestore, progressId) {
  const snapshot = await firestore
    .collection("import_progress")
    .doc(progressId)
    .get();
  return snapshot.exists ? snapshot.data() : null;
}

export async function saveProgress(firestore, progressId, progress) {
  await firestore
    .collection("import_progress")
    .doc(progressId)
    .set(
      {
        ...progress,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
}

export function timestampFields() {
  return {
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  };
}
