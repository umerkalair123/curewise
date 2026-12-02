import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  getUserProfile,
  loginUser,
  logoutUser,
  resetUserPassword,
  signupUser,
  updateUserProfile,
  watchAuthState,
} from "../services/authService.js";
import {
  activateSandboxRole,
  clearSandboxSession,
  getStoredSandboxSession,
  matchSandboxCredentials,
  updateStoredSandboxProfile,
} from "../services/sandboxDemoService.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const initialSandbox = getStoredSandboxSession();
  const [currentUser, setCurrentUser] = useState(initialSandbox?.user || null);
  const [userProfile, setUserProfile] = useState(
    initialSandbox?.profile || null,
  );
  const [loading, setLoading] = useState(!initialSandbox);
  const [profileError, setProfileError] = useState("");

  const refreshUserProfile = useCallback(
    async (user = currentUser) => {
      if (!user) {
        setUserProfile(null);
        return null;
      }
      if (user.isSandbox) {
        const stored = getStoredSandboxSession();
        const prof = stored?.profile || userProfile;
        setUserProfile(prof);
        setProfileError("");
        return prof;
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
    [currentUser, userProfile],
  );

  const saveUserProfile = useCallback(
    async (profile) => {
      if (!currentUser) {
        throw new Error("You must be signed in to update your profile.");
      }
      if (currentUser.isSandbox) {
        const updated = updateStoredSandboxProfile(profile);
        if (updated) {
          setUserProfile(updated);
          return updated;
        }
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

  const loginSandbox = useCallback(async (roleKey = "user") => {
    const session = await activateSandboxRole(roleKey);
    setCurrentUser(session.user);
    setUserProfile(session.profile);
    setProfileError("");
    setLoading(false);
    return session;
  }, []);

  const handleLogin = useCallback(
    async (email, password) => {
      const sandboxMatch = matchSandboxCredentials(email, password);
      if (sandboxMatch) {
        const session = await loginSandbox(sandboxMatch.key);
        return session.user;
      }
      clearSandboxSession();
      return loginUser(email, password);
    },
    [loginSandbox],
  );

  const handleLogout = useCallback(async () => {
    const wasSandbox = Boolean(
      currentUser?.isSandbox || getStoredSandboxSession(),
    );
    clearSandboxSession();
    if (wasSandbox) {
      setCurrentUser(null);
      setUserProfile(null);
      setProfileError("");
      return;
    }
    await logoutUser();
  }, [currentUser?.isSandbox]);

  useEffect(() => {
    let active = true;

    const unsubscribe = watchAuthState((user) => {
      void (async () => {
        if (!active) {
          return;
        }

        // Keep active Sandbox session unless a real Firebase user signed in
        const activeSandbox = getStoredSandboxSession();
        if (!user && activeSandbox) {
          setCurrentUser(activeSandbox.user);
          setUserProfile(activeSandbox.profile);
          setProfileError("");
          setLoading(false);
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
      isSandbox: Boolean(currentUser?.isSandbox),
      loading,
      profileError,
      signup: signupUser,
      login: handleLogin,
      loginSandbox,
      logout: handleLogout,
      resetPassword: resetUserPassword,
      refreshUserProfile,
      saveUserProfile,
    }),
    [
      currentUser,
      userProfile,
      loading,
      profileError,
      handleLogin,
      loginSandbox,
      handleLogout,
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

export function useOptionalAuth() {
  return useContext(AuthContext);
}
