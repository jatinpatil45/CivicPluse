import { getApp, getApps, initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  setPersistence,
} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

/**
 * Reads an environment variable across both Vite (browser) and Node.js (validation scripts).
 * Never hardcodes or invents credentials.
 */
export function getEnvVar(key) {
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
    throw new Error(
      `[CivicPulse Firebase] Missing required environment variable(s): ${missingKeys.join(
        ", "
      )}. Copy .env.example to .env and populate values from your Firebase Web App settings.`
    );
  }

  return Object.freeze({
    apiKey: getEnvVar("VITE_FIREBASE_API_KEY").trim(),
    authDomain: getEnvVar("VITE_FIREBASE_AUTH_DOMAIN").trim(),
    projectId: getEnvVar("VITE_FIREBASE_PROJECT_ID").trim(),
    storageBucket: getEnvVar("VITE_FIREBASE_STORAGE_BUCKET").trim(),
    messagingSenderId: getEnvVar("VITE_FIREBASE_MESSAGING_SENDER_ID").trim(),
    appId: getEnvVar("VITE_FIREBASE_APP_ID").trim(),
  });
}

export const firebaseConfig = readAndValidateFirebaseConfig();

export const app =
  getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

/**
 * Firebase Storage may be unavailable on projects remaining on the free Spark plan.
 * Set VITE_FIREBASE_STORAGE_ENABLED=false in .env to explicitly bypass Firebase Storage
 * and use the fallback handler in storage.js.
 */
export const isStorageEnabled =
  Boolean(firebaseConfig.storageBucket) &&
  String(getEnvVar("VITE_FIREBASE_STORAGE_ENABLED") ?? "true").toLowerCase() !==
    "false";

export const storage = isStorageEnabled ? getStorage(app) : null;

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
  if (typeof window === "undefined") {
    return Promise.resolve();
  }

  if (!persistenceInitPromise) {
    persistenceInitPromise = setPersistence(auth, browserLocalPersistence).catch(
      (error) => {
        // Reset so callers can retry if browser storage becomes available later.
        persistenceInitPromise = null;
        throw error;
      }
    );
  }

  return persistenceInitPromise;
}
