import { getStorage } from "firebase/storage";
import { firebaseApp } from "./firebaseApp.js";

/** Firebase Storage instance for authenticated marketplace media uploads. */
export const storage = firebaseApp ? getStorage(firebaseApp) : null;
