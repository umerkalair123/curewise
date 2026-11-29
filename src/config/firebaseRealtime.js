import { getDatabase } from "firebase/database";
import { firebaseApp, firebaseConfig } from "./firebaseApp.js";

/** Realtime Database is optional until VITE_FIREBASE_DATABASE_URL is set. */
export const realtimeDb =
  firebaseApp && firebaseConfig.databaseURL ? getDatabase(firebaseApp) : null;
