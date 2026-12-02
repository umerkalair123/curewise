import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "@/config/firebaseFirestore.js";

/**
 * Anonymous patient demand: when a patient asks to be alerted about a medicine,
 * an anonymous signal (medicine, formula, city, day; no name, account or
 * history) is recorded so pharmacies and distributors can see what people
 * are looking for. Medicines requested by fewer than DEMAND_MIN_COUNT people
 * are never shown, so a single patient cannot be singled out.
 */
const LOCAL_KEY = "curewise_demand_signals_v1";
export const DEMAND_MIN_COUNT = 2;
const MAX_LOCAL_SIGNALS = 500;

// Demo signals for sandbox/test sessions only (clearly flagged as demo).
const DEMO_SIGNALS = [
  ["Ventolin Evohaler 100mcg Inhaler", "Salbutamol 100mcg", [1, 2, 3, 5, 9, 12]],
  ["Vertin 16mg Tablet", "Betahistine 16mg", [1, 2, 4, 6]],
  ["Humulin 70/30 100IU/ml Vial", "Human Insulin Isophane 70% + Regular 30%", [2, 3, 8]],
  ["Montiget 10mg Tablet", "Montelukast 10mg", [1, 6, 15]],
  ["Nexum 40mg Capsule", "Esomeprazole 40mg", [3, 11]],
  ["Calpol 120mg/5ml Syrup", "Paracetamol 120mg/5ml", [4, 20]],
  ["Rovista 10mg Tablet", "Rosuvastatin 10mg", [7]],
];

export function medicineKey(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function dayIso(date) {
  return date.toISOString().slice(0, 10);
}

function readLocal() {
  try {
    const parsed = JSON.parse(globalThis.localStorage?.getItem(LOCAL_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(signals) {
  try {
    globalThis.localStorage?.setItem(
      LOCAL_KEY,
      JSON.stringify(signals.slice(-MAX_LOCAL_SIGNALS)),
    );
  } catch {
    /* storage full or unavailable */
  }
}

function demoSignals(now) {
  return DEMO_SIGNALS.flatMap(([medicineName, genericFormula, daysAgo]) =>
    daysAgo.map((ago) => ({
      medicineKey: medicineKey(medicineName),
      medicineName,
      genericFormula,
      city: "Islamabad",
      day: dayIso(new Date(now.getTime() - ago * 86400000)),
      demo: true,
    })),
  );
}

export async function recordDemandSignal({
  medicineName,
  genericFormula = "",
  city = "Islamabad",
  currentUser = null,
}) {
  const name = String(medicineName || "").trim().slice(0, 120);
  if (name.length < 2) return null;
  const signal = {
    medicineKey: medicineKey(name),
    medicineName: name,
    genericFormula: String(genericFormula || "").trim().slice(0, 160),
    city: String(city || "Islamabad").split(",").pop().trim().slice(0, 60) || "Islamabad",
    day: dayIso(new Date()),
  };
  writeLocal([...readLocal(), signal]);
  if (db && currentUser?.uid && !currentUser.isSandbox) {
    try {
      await addDoc(collection(db, "demandSignals"), {
        ...signal,
        createdAt: serverTimestamp(),
      });
    } catch {
      /* local signal kept */
    }
  }
  return signal;
}

async function loadSignals(viewer, now) {
  const local = readLocal();
  let signals = [...local];
  const isDemoSession = Boolean(viewer?.isSandbox) || !db;
  if (isDemoSession) signals = [...demoSignals(now), ...signals];
  if (db && viewer?.uid && !viewer.isSandbox) {
    try {
      const snap = await getDocs(
        query(collection(db, "demandSignals"), orderBy("createdAt", "desc"), limit(1000)),
      );
      signals = [...signals, ...snap.docs.map((d) => d.data())];
    } catch {
      /* keep local signals */
    }
  }
  return { signals, includesDemo: isDemoSession };
}

/**
 * Anonymous demand per medicine for a city over the last `days`, hiding any
 * medicine with fewer than `minCount` requests.
 */
export async function getDemandInsights({
  city = "Islamabad",
  days = 30,
  minCount = DEMAND_MIN_COUNT,
  viewer = null,
  now = new Date(),
} = {}) {
  const { signals, includesDemo } = await loadSignals(viewer, now);
  const since = dayIso(new Date(now.getTime() - days * 86400000));
  const recentSince = dayIso(new Date(now.getTime() - 7 * 86400000));
  const cityKey = String(city || "").toLowerCase();
  const groups = new Map();
  signals.forEach((signal) => {
    if (!signal?.medicineKey || String(signal.day || "") < since) return;
    if (cityKey && !String(signal.city || "").toLowerCase().includes(cityKey)) return;
    const group = groups.get(signal.medicineKey) || {
      medicineKey: signal.medicineKey,
      medicineName: signal.medicineName,
      genericFormula: signal.genericFormula || "",
      count: 0,
      lastWeek: 0,
      lastDay: "",
    };
    group.count += 1;
    if (signal.day >= recentSince) group.lastWeek += 1;
    if (signal.day > group.lastDay) group.lastDay = signal.day;
    if (!group.genericFormula && signal.genericFormula) {
      group.genericFormula = signal.genericFormula;
    }
    groups.set(signal.medicineKey, group);
  });
  const items = [...groups.values()]
    .filter((group) => group.count >= minCount)
    .sort((a, b) => b.count - a.count || b.lastDay.localeCompare(a.lastDay));
  return { items, minCount, days, includesDemo };
}
