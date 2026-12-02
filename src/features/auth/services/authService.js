import {
    createUserWithEmailAndPassword,
    deleteUser,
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
    "permission-denied": "Account profile could not be saved because the database security rules need to be updated.",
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
    distributorName,
    dslLicenseNumber,
    termsAccepted,
}) {
    requireFirebase();

    if (!termsAccepted) {
        throw new Error("Please accept the CureWise safety and privacy terms.");
    }

    const normalizedRole =
        role === "pharmacy"
            ? "pharmacy"
            : role === "distributor"
              ? "distributor"
              : "user";
    const isPartnerRole =
        normalizedRole === "pharmacy" || normalizedRole === "distributor";

    function buildProfile(uid) {
        const profile = {
            uid,
            fullName,
            email,
            city,
            role: normalizedRole,
            status: isPartnerRole ? "pending" : "active",
            ...(isPartnerRole ? { verified: false } : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        };

        if (normalizedRole === "pharmacy") {
            profile.pharmacyName = pharmacyName.trim();
            profile.drapLicenseNumber = licenseNumber.trim();
        }

        if (normalizedRole === "distributor") {
            profile.distributorName = distributorName.trim();
            profile.dslLicenseNumber = dslLicenseNumber.trim();
        }

        return profile;
    }

    let user = null;
    let freshlyCreated = false;

    try {
        const credentials = await createUserWithEmailAndPassword(
            auth,
            email,
            password,
        );
        user = credentials.user;
        freshlyCreated = true;
    } catch (createError) {
        if (createError && createError.code === "auth/email-already-in-use") {
            try {
                const existingCreds = await signInWithEmailAndPassword(
                    auth,
                    email,
                    password,
                );
                const existingDoc = await getDoc(
                    doc(db, "users", existingCreds.user.uid),
                );
                if (existingDoc.exists()) {
                    await signOut(auth).catch(() => {});
                    throw createError;
                }
                user = existingCreds.user;
            } catch {
                throw createError;
            }
        } else {
            throw createError;
        }
    }

    await updateProfile(user, { displayName: fullName });

    try {
        await setDoc(doc(db, "users", user.uid), buildProfile(user.uid));
    } catch (writeError) {
        if (freshlyCreated) {
            await deleteUser(user).catch(() => {});
        } else {
            await signOut(auth).catch(() => {});
        }
        throw writeError;
    }

    if (!user.emailVerified) {
        await sendEmailVerification(user);
    }

    return user;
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