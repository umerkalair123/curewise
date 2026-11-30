import {
    createUserWithEmailAndPassword,
    onAuthStateChanged,
    sendEmailVerification,
    sendPasswordResetEmail,
    signInWithEmailAndPassword,
    signOut,
    updateProfile,
} from "firebase/auth";
import {
    doc,
    getDoc,
    serverTimestamp,
    setDoc,
    updateDoc,
} from "firebase/firestore";
import { auth } from "@/config/firebaseAuth.js";
import { db } from "@/config/firebaseFirestore.js";
import { hasFirebaseConfig } from "@/config/firebaseApp.js";

function requireFirebase() {
    if (!hasFirebaseConfig || !auth || !db) {
        throw new Error(
            "Sign-in is not configured yet. Ask an administrator to finish the application setup.",
        );
    }
}

const authErrorMessages = {
    "auth/email-already-in-use": "An account already uses this email address.",
    "auth/invalid-credential": "The email or password is incorrect.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/network-request-failed": "The authentication service could not be reached. Check your connection and try again.",
    "auth/too-many-requests": "Too many attempts. Please wait and try again.",
    "auth/user-disabled": "This account is disabled.",
    "auth/weak-password": "Choose a stronger password with at least 8 characters.",
};

export function getPublicAuthError(error, fallback) {
    if (error && error.code && authErrorMessages[error.code]) {
        return authErrorMessages[error.code];
    }
    if (
        error &&
        error.message &&
        (error.message.startsWith("Sign-in is not configured") ||
            error.message.startsWith("Please accept"))
    ) {
        return error.message;
    }
    return fallback;
}

export function watchAuthState(callback) {
    if (!hasFirebaseConfig || !auth) {
        callback(null);
        return () => {};
    }
    return onAuthStateChanged(auth, callback);
}

export async function getUserProfile(userId) {
    if (!hasFirebaseConfig || !db || !userId) {
        return null;
    }
    const userSnapshot = await getDoc(doc(db, "users", userId));
    return userSnapshot.exists() ? { id: userSnapshot.id, ...userSnapshot.data() } :
        null;
}

export async function signupUser({
    fullName,
    email,
    password,
    city,
    role,
    pharmacyName,
    licenseNumber,
    termsAccepted,
}) {
    requireFirebase();

    if (!termsAccepted) {
        throw new Error("Please accept the CureWise safety and privacy terms.");
    }

    const credentials = await createUserWithEmailAndPassword(
        auth,
        email,
        password,
    );

    await updateProfile(credentials.user, { displayName: fullName });

    const profile = {
        uid: credentials.user.uid,
        fullName,
        email,
        city,
        role: role === "pharmacy" ? "pharmacy" : "user",
        status: role === "pharmacy" ? "pending" : "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
    };

    if (role === "pharmacy") {
        profile.pharmacyName = pharmacyName;
        profile.drapLicenseNumber = licenseNumber;
    }

    await setDoc(doc(db, "users", credentials.user.uid), profile);
    await sendEmailVerification(credentials.user);

    return credentials.user;
}

export async function loginUser(email, password) {
    requireFirebase();
    const credentials = await signInWithEmailAndPassword(auth, email, password);
    return credentials.user;
}

export async function logoutUser() {
    requireFirebase();
    await signOut(auth);
}

export async function updateUserProfile(user, { fullName, city }) {
    requireFirebase();

    if (!user || !user.uid) {
        throw new Error("You must be signed in to update your profile.");
    }

    const normalizedFullName = fullName.trim().replace(/\s+/g, " ");
    const normalizedCity = city.trim().replace(/\s+/g, " ");
    const userReference = doc(db, "users", user.uid);
    const userSnapshot = await getDoc(userReference);
    const updatedAt = serverTimestamp();

    const storedProfile = userSnapshot.exists() ?
        userSnapshot.data() : {
            uid: user.uid,
            email: user.email || "",
            role: "user",
            status: "active",
        };

    const profileWrite = userSnapshot.exists() ?
        updateDoc(userReference, {
            fullName: normalizedFullName,
            city: normalizedCity,
            updatedAt,
        }) :
        setDoc(userReference, {
            ...storedProfile,
            fullName: normalizedFullName,
            city: normalizedCity,
            createdAt: updatedAt,
            updatedAt,
        });

    await Promise.all([
        updateProfile(user, { displayName: normalizedFullName }),
        profileWrite,
    ]);

    return {
        ...storedProfile,
        fullName: normalizedFullName,
        city: normalizedCity,
    };
}

export async function resendVerificationEmail() {
    requireFirebase();
    if (auth.currentUser) {
        await sendEmailVerification(auth.currentUser);
    }
}

export async function resetUserPassword(email) {
    requireFirebase();
    await sendPasswordResetEmail(auth, email);
}