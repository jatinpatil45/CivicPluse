import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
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
import { auth, db, ensureAuthPersistence } from "./firebase.js";

export const USER_ROLES = Object.freeze({
  CITIZEN: "citizen",
  ADMIN: "admin",
});

const USERS_COLLECTION = "users";

function normalizeEmail(email) {
  if (typeof email !== "string" || !email.trim()) {
    throw createValidationError("A valid email address is required.");
  }
  const normalized = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    throw createValidationError("Please enter a valid email address.");
  }
  return normalized;
}

function validateDisplayName(name) {
  if (typeof name !== "string") {
    throw createValidationError("Full name is required.");
  }
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 100) {
    throw createValidationError("Name must be between 2 and 100 characters.");
  }
  return trimmed;
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 6) {
    throw createValidationError("Password must be at least 6 characters long.");
  }
  return password;
}

function sanitizePhotoURL(photoURL) {
  if (photoURL === undefined || photoURL === null || photoURL === "") {
    return null;
  }
  if (typeof photoURL !== "string") {
    throw createValidationError("photoURL must be a valid HTTPS URL or null.");
  }
  const trimmed = photoURL.trim();
  if (trimmed.length > 2048 || !trimmed.startsWith("https://")) {
    throw createValidationError(
      "photoURL must be a valid HTTPS URL (max 2048 characters)."
    );
  }
  return trimmed;
}

function createValidationError(message) {
  const err = new Error(message);
  err.code = "civicpulse/validation-error";
  return err;
}

/**
 * Translates common Firebase Auth error codes into safe user-facing messages.
 */
export function mapAuthError(error) {
  const code = error?.code || "auth/unknown";
  const messages = {
    "auth/email-already-in-use": "An account with this email already exists.",
    "auth/invalid-email": "The email address format is invalid.",
    "auth/weak-password": "Password is too weak. Use at least 6 characters.",
    "auth/user-not-found": "Invalid email or password.",
    "auth/wrong-password": "Invalid email or password.",
    "auth/invalid-credential": "Invalid email or password.",
    "auth/user-disabled": "This account has been disabled.",
    "auth/too-many-requests":
      "Too many failed attempts. Please wait and try again later.",
    "auth/network-request-failed":
      "Network error while contacting Firebase Authentication.",
    "auth/operation-not-allowed":
      "Email/Password authentication is not enabled in Firebase Console yet.",
    "auth/configuration-not-found":
      "Firebase Authentication is not initialized yet. Enable Email/Password in Firebase Console -> Build -> Authentication.",
  };

  return {
    code,
    message: messages[code] || error?.message || "Authentication failed.",
  };
}

/**
 * Registers a new citizen account using Email & Password.
 *
 * SECURITY:
 * - Always assigns role = "citizen" regardless of any extra input fields.
 * - Enforced both here and server-side in firestore.rules (users/{uid} create).
 * - Admin privileges must ONLY be granted via a trusted administrative process
 *   (Firebase Console or a server-side Firebase Admin SDK tool).
 */
export async function registerCitizen({ name, email, password, photoURL = null }) {
  const trimmedName = validateDisplayName(name);
  const normalizedEmail = normalizeEmail(email);
  const validPassword = validatePassword(password);
  const sanitizedPhoto = sanitizePhotoURL(photoURL);

  await ensureAuthPersistence();

  const credential = await createUserWithEmailAndPassword(
    auth,
    normalizedEmail,
    validPassword
  );
  const { user } = credential;

  try {
    await updateProfile(user, {
      displayName: trimmedName,
      photoURL: sanitizedPhoto,
    });

    const userDocRef = doc(db, USERS_COLLECTION, user.uid);
    const profilePayload = {
      uid: user.uid,
      name: trimmedName,
      email: normalizedEmail,
      role: USER_ROLES.CITIZEN,
      photoURL: sanitizedPhoto,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userDocRef, profilePayload);

    const createdSnap = await getDoc(userDocRef);
    const profile = createdSnap.exists()
      ? createdSnap.data()
      : { ...profilePayload };

    return {
      user,
      profile,
      role: USER_ROLES.CITIZEN,
      isAdmin: false,
    };
  } catch (error) {
    // Prevent orphan Auth accounts if Firestore profile creation fails.
    try {
      await deleteUser(user);
    } catch {
      // Ignore rollback errors and surface the primary failure.
    }
    throw error;
  }
}

/**
 * Signs in an existing user with Email & Password and resolves their trusted role.
 */
export async function loginWithEmail({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  if (typeof password !== "string" || password.length === 0) {
    throw createValidationError("Password is required.");
  }

  await ensureAuthPersistence();

  const credential = await signInWithEmailAndPassword(
    auth,
    normalizedEmail,
    password
  );
  const { user } = credential;

  const profile = await getUserProfile(user.uid);
  const role = await resolveUserRole(user, profile);

  return {
    user,
    profile,
    role,
    isAdmin: role === USER_ROLES.ADMIN,
  };
}

/**
 * Signs out the currently authenticated user.
 */
export async function logout() {
  await signOut(auth);
}

/**
 * Sends a Firebase password reset email to the given address.
 */
export async function sendPasswordReset(email) {
  const normalizedEmail = normalizeEmail(email);
  await sendPasswordResetEmail(auth, normalizedEmail);
}

/**
 * Fetches a user's Firestore profile document (/users/{uid}).
 */
export async function getUserProfile(uid) {
  if (typeof uid !== "string" || !uid.trim()) {
    throw createValidationError("A valid user UID is required.");
  }
  const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * Updates only permitted self-editable profile fields (name, photoURL).
 * Role, uid, email, and createdAt are immutable from client code and blocked by firestore.rules.
 */
export async function updateUserProfile(uid, updates = {}) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw createValidationError("You must be signed in to update your profile.");
  }
  if (uid !== currentUser.uid) {
    throw createValidationError("You can only update your own profile.");
  }

  if (Object.prototype.hasOwnProperty.call(updates, "role")) {
    throw createValidationError(
      "User roles cannot be modified from the client application."
    );
  }

  const sanitizedUpdates = {};

  if (Object.prototype.hasOwnProperty.call(updates, "name")) {
    sanitizedUpdates.name = validateDisplayName(updates.name);
  }

  if (Object.prototype.hasOwnProperty.call(updates, "photoURL")) {
    sanitizedUpdates.photoURL = sanitizePhotoURL(updates.photoURL);
  }

  if (Object.keys(sanitizedUpdates).length === 0) {
    throw createValidationError(
      "No permitted profile fields provided (allowed: name, photoURL)."
    );
  }

  const userDocRef = doc(db, USERS_COLLECTION, uid);
  await updateDoc(userDocRef, {
    ...sanitizedUpdates,
    updatedAt: serverTimestamp(),
  });

  // Keep Firebase Auth profile metadata synchronized with Firestore.
  const authProfilePatch = {};
  if ("name" in sanitizedUpdates) {
    authProfilePatch.displayName = sanitizedUpdates.name;
  }
  if ("photoURL" in sanitizedUpdates) {
    authProfilePatch.photoURL = sanitizedUpdates.photoURL;
  }
  if (Object.keys(authProfilePatch).length > 0) {
    await updateProfile(currentUser, authProfilePatch);
  }

  return getUserProfile(uid);
}

/**
 * Resolves the user's effective role for UI routing/rendering.
 * Checks Firebase Auth custom claims first (set via Admin SDK), then the protected
 * Firestore users/{uid}.role field (editable only via Firebase Console or Admin SDK).
 *
 * NOTE: Client-side role resolution is for UI convenience only.
 * Authoritative access control is strictly enforced by firestore.rules.
 */
export async function resolveUserRole(user, profile = null) {
  if (!user) {
    return null;
  }

  try {
    const tokenResult = await user.getIdTokenResult();
    if (
      tokenResult?.claims?.admin === true ||
      tokenResult?.claims?.role === USER_ROLES.ADMIN
    ) {
      return USER_ROLES.ADMIN;
    }
  } catch {
    // Fall back to protected Firestore profile role if token inspection fails.
  }

  const resolvedProfile = profile ?? (await getUserProfile(user.uid));
  if (resolvedProfile?.role === USER_ROLES.ADMIN) {
    return USER_ROLES.ADMIN;
  }

  return USER_ROLES.CITIZEN;
}

/**
 * Forces a fresh Firebase ID token (useful immediately after an admin grant via custom claims).
 */
export async function refreshAuthSession() {
  if (!auth.currentUser) {
    return null;
  }
  await auth.currentUser.getIdToken(true);
  const profile = await getUserProfile(auth.currentUser.uid);
  const role = await resolveUserRole(auth.currentUser, profile);
  return {
    user: auth.currentUser,
    profile,
    role,
    isAdmin: role === USER_ROLES.ADMIN,
  };
}

/**
 * Subscribes to Firebase Authentication state changes and enriches the callback with
 * the user's Firestore profile and trusted role.
 *
 * Returns the unsubscribe function.
 */
export function subscribeToAuthState(callback) {
  if (typeof callback !== "function") {
    throw createValidationError("subscribeToAuthState requires a callback function.");
  }

  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback({
        user: null,
        profile: null,
        role: null,
        isAdmin: false,
      });
      return;
    }

    try {
      const profile = await getUserProfile(user.uid);
      const role = await resolveUserRole(user, profile);
      callback({
        user,
        profile,
        role,
        isAdmin: role === USER_ROLES.ADMIN,
      });
    } catch (error) {
      callback({
        user,
        profile: null,
        role: USER_ROLES.CITIZEN,
        isAdmin: false,
        error,
      });
    }
  });
}
