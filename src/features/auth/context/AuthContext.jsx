import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  loginUser,
  logoutUser,
  resendVerificationEmail,
  resetUserPassword,
  signupUser,
  watchAuthState,
  getUserProfile,
  updateUserProfile,
} from "../services/authService.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null);
  const [userProfile, setUserProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  const refreshUserProfile = useCallback(
    async (user = currentUser) => {
      if (!user) {
        setUserProfile(null);
        return null;
      }

      try {
        const profile = await getUserProfile(user.uid);
        setUserProfile(profile);
        setProfileError("");
        return profile;
      } catch (error) {
        if (import.meta.env.DEV) {
          console.error("User profile refresh failed", error);
        }
        setUserProfile(null);
        setProfileError("Your profile could not be loaded.");
        return null;
      }
    },
    [currentUser],
  );

  const saveUserProfile = useCallback(
    async (profile) => {
      if (!currentUser) {
        throw new Error("You must be signed in to update your profile.");
      }

      const savedProfile = await updateUserProfile(currentUser, profile);
      setUserProfile((currentProfile) => ({
        ...currentProfile,
        ...savedProfile,
      }));
      return savedProfile;
    },
    [currentUser],
  );

  useEffect(() => {
    let active = true;

    const unsubscribe = watchAuthState((user) => {
      void (async () => {
        if (!active) {
          return;
        }

        setCurrentUser(user);
        setProfileError("");

        try {
          const profile = user ? await getUserProfile(user.uid) : null;
          if (active) {
            setUserProfile(profile);
          }
        } catch (error) {
          if (import.meta.env.DEV) {
            console.error("Authentication profile restoration failed", error);
          }
          if (active) {
            setUserProfile(null);
            setProfileError("Your profile could not be loaded.");
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      })();
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const value = useMemo(
    () => ({
      currentUser,
      userProfile,
      role: userProfile?.role || null,
      loading,
      profileError,
      signup: signupUser,
      login: loginUser,
      logout: logoutUser,
      resendVerificationEmail,
      resetPassword: resetUserPassword,
      refreshUserProfile,
      saveUserProfile,
    }),
    [
      currentUser,
      userProfile,
      loading,
      profileError,
      refreshUserProfile,
      saveUserProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
