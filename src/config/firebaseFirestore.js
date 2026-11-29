import { getFirestore } from "firebase/firestore";
import { firebaseApp } from "./firebaseApp.js";

/** Cloud Firestore instance used by profiles and medicine repositories. */
export const db = firebaseApp ? getFirestore(firebaseApp) : null;
