import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  USER_ROLES,
  ensureAuthPersistence,
  getUserProfile,
  loginWithEmail,
  logout as firebaseLogout,
  refreshAuthSession,
  registerCitizen,
  sendPasswordReset,
  subscribeToAuthState,
  updateUserProfile,
} from "../services/firebase/index.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(null);
  const authOperationInFlightRef = useRef(false);

  useEffect(() => {
    ensureAuthPersistence().catch(() => {
      // Persistence may be restricted in private browsing; Firebase falls back cleanly.
    });

    const unsubscribe = subscribeToAuthState(
      ({ user: authUser, profile: userProfile, role: userRole, error }) => {
        // Avoid race condition during registration/login where onAuthStateChanged
        // fires before the Firestore user profile document finishes writing.
        if (authOperationInFlightRef.current) {
          return;
        }
        setUser(authUser);
        setProfile(userProfile);
        setRole(userRole);
        setAuthError(error || null);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!user?.uid) return null;
    const latest = await getUserProfile(user.uid);
    if (latest) {
      setProfile(latest);
      if (latest.role === USER_ROLES.ADMIN) {
        setRole(USER_ROLES.ADMIN);
      }
    }
    return latest;
  }, [user?.uid]);

  const register = useCallback(async ({ name, email, password, photoURL }) => {
    authOperationInFlightRef.current = true;
    try {
      const result = await registerCitizen({ name, email, password, photoURL });
      setUser(result.user);
      setProfile(result.profile);
      setRole(result.role);
      setAuthError(null);
      setLoading(false);
      return result;
    } finally {
      authOperationInFlightRef.current = false;
    }
  }, []);

  const login = useCallback(async ({ email, password }) => {
    authOperationInFlightRef.current = true;
    try {
      const result = await loginWithEmail({ email, password });
      setUser(result.user);
      setProfile(result.profile);
      setRole(result.role);
      setAuthError(null);
      setLoading(false);
      return result;
    } finally {
      authOperationInFlightRef.current = false;
    }
  }, []);

  const logout = useCallback(async () => {
    await firebaseLogout();
    setUser(null);
    setProfile(null);
    setRole(null);
  }, []);

  const resetPassword = useCallback(async (email) => {
    await sendPasswordReset(email);
  }, []);

  const saveProfile = useCallback(
    async (updates) => {
      if (!user?.uid) {
        throw new Error("You must be signed in to update your profile.");
      }
      const updated = await updateUserProfile(user.uid, updates);
      setProfile(updated);
      return updated;
    },
    [user?.uid]
  );

  const refreshSessionClaims = useCallback(async () => {
    const refreshed = await refreshAuthSession();
    if (refreshed) {
      setProfile(refreshed.profile);
      setRole(refreshed.role);
    }
    return refreshed;
  }, []);

  const value = useMemo(
    () => ({
      user,
      profile,
      role,
      isAuthenticated: Boolean(user),
      isAdmin: role === USER_ROLES.ADMIN,
      loading,
      authError,
      register,
      login,
      logout,
      resetPassword,
      saveProfile,
      refreshProfile,
      refreshSessionClaims,
    }),
    [
      user,
      profile,
      role,
      loading,
      authError,
      register,
      login,
      logout,
      resetPassword,
      saveProfile,
      refreshProfile,
      refreshSessionClaims,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }
  return ctx;
}
