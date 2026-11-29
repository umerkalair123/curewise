import { getAuth } from "firebase/auth";
import { firebaseApp } from "./firebaseApp.js";

/**
 * Authentication is initialized separately so inactive Firebase products are
 * not pulled into the production bundle.
 */
export const auth = firebaseApp ? getAuth(firebaseApp) : null;
