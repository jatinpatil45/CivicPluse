import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

/**
 * Explicit static Vite import.meta.env map so production bundlers always inline
 * configured VITE_* values cleanly, with process.env fallback for Node.js scripts.
 */
function readStaticViteEnv() {
  const env = typeof import.meta !== "undefined" && import.meta.env ? import.meta.env : {};
  return {
    VITE_FIREBASE_API_KEY: env.VITE_FIREBASE_API_KEY,
    VITE_FIREBASE_AUTH_DOMAIN: env.VITE_FIREBASE_AUTH_DOMAIN,
    VITE_FIREBASE_PROJECT_ID: env.VITE_FIREBASE_PROJECT_ID,
    VITE_FIREBASE_STORAGE_BUCKET: env.VITE_FIREBASE_STORAGE_BUCKET,
    VITE_FIREBASE_MESSAGING_SENDER_ID: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    VITE_FIREBASE_APP_ID: env.VITE_FIREBASE_APP_ID,
    VITE_FIREBASE_STORAGE_ENABLED: env.VITE_FIREBASE_STORAGE_ENABLED,
    VITE_CLOUDINARY_CLOUD_NAME: env.VITE_CLOUDINARY_CLOUD_NAME,
    VITE_CLOUDINARY_UPLOAD_PRESET: env.VITE_CLOUDINARY_UPLOAD_PRESET,
  };
}

const STATIC_VITE_ENV = readStaticViteEnv();

export function getEnvVar(key) {
  if (
    Object.prototype.hasOwnProperty.call(STATIC_VITE_ENV, key) &&
    STATIC_VITE_ENV[key] !== undefined
  ) {
    return STATIC_VITE_ENV[key];
  }

  if (
    typeof import.meta !== "undefined" &&
    import.meta.env &&
    Object.prototype.hasOwnProperty.call(import.meta.env, key)
  ) {
    return import.meta.env[key];
  }

  if (
    typeof process !== "undefined" &&
    process.env &&
    Object.prototype.hasOwnProperty.call(process.env, key)
  ) {
    return process.env[key];
  }

  return undefined;
}

const REQUIRED_ENV_KEYS = Object.freeze([
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID",
]);

function readAndValidateFirebaseConfig() {
  const missingKeys = [];

  for (const key of REQUIRED_ENV_KEYS) {
    const value = getEnvVar(key);
    if (typeof value !== "string" || value.trim() === "") {
      missingKeys.push(key);
    }
  }

  if (missingKeys.length > 0) {
    const message = `[CivicPulse Firebase] Missing required environment variable(s): ${missingKeys.join(
      ", "
    )}. Add them to .env locally or to Vercel Project Settings -> Environment Variables and redeploy.`;

    // In Node.js validation scripts, fail immediately; in browsers, let App render a helpful screen instead of a blank page.
    if (typeof window === "undefined") {
      throw new Error(message);
    }

    return {
      config: null,
      error: message,
      missingKeys,
    };
  }

  return {
    config: Object.freeze({
      apiKey: getEnvVar("VITE_FIREBASE_API_KEY").trim(),
      authDomain: getEnvVar("VITE_FIREBASE_AUTH_DOMAIN").trim(),
      projectId: getEnvVar("VITE_FIREBASE_PROJECT_ID").trim(),
      storageBucket: getEnvVar("VITE_FIREBASE_STORAGE_BUCKET").trim(),
      messagingSenderId: getEnvVar("VITE_FIREBASE_MESSAGING_SENDER_ID").trim(),
      appId: getEnvVar("VITE_FIREBASE_APP_ID").trim(),
    }),
    error: null,
    missingKeys: [],
  };
}

const initResult = readAndValidateFirebaseConfig();

export const firebaseConfig = initResult.config;
export const firebaseInitError = initResult.error;
export const missingFirebaseEnvKeys = initResult.missingKeys;
export const isFirebaseConfigured = Boolean(firebaseConfig);

export const app = firebaseConfig
  ? getApps().length > 0
    ? getApp()
    : initializeApp(firebaseConfig)
  : null;

export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;

/**
 * Firebase Storage may be unavailable on projects remaining on the free Spark plan.
 * Set VITE_FIREBASE_STORAGE_ENABLED=false in .env or Vercel to explicitly bypass
 * Firebase Storage and use the fallback handler in storage.js.
 */
export const isStorageEnabled =
  Boolean(app && firebaseConfig?.storageBucket) &&
  String(getEnvVar("VITE_FIREBASE_STORAGE_ENABLED") ?? "true").toLowerCase() !==
    "false";

export const storage = isStorageEnabled && app ? getStorage(app) : null;

if (storage) {
  // Bound upload/operation retry timeouts so unprovisioned Spark-plan buckets
  // fail fast (~10-12s) and trigger the graceful fallback instead of hanging for 10 minutes.
  storage.maxUploadRetryTime = 12000;
  storage.maxOperationRetryTime = 10000;
}

let persistenceInitPromise = null;

/**
 * Ensures Firebase Authentication persists sessions locally across browser reloads.
 * Safely no-ops in non-browser environments (such as Node.js validation scripts).
 */
export function ensureAuthPersistence() {
  if (typeof window === "undefined" || !auth) {
    return Promise.resolve();
  }

  if (!persistenceInitPromise) {
    persistenceInitPromise = setPersistence(auth, browserLocalPersistence).catch(
      (error) => {
        persistenceInitPromise = null;
        throw error;
      }
    );
  }

  return persistenceInitPromise;
}
