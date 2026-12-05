import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytes,
  uploadBytesResumable,
} from "firebase/storage";
import { auth, getEnvVar, isStorageEnabled, storage } from "./firebase.js";

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_INLINE_DATA_URL_LENGTH = 220000; // Safe margin below 250 KB Firestore rule cap
const INLINE_MAX_DIMENSION_PX = 960;

export const ALLOWED_IMAGE_MIME_TYPES = Object.freeze([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

const MIME_TO_EXTENSION = Object.freeze({
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
});

function createStorageError(code, message, cause) {
  const err = new Error(message);
  err.code = code;
  if (cause) {
    err.cause = cause;
  }
  return err;
}

function generateUniqueFileToken() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Validates that an uploaded file is a supported raster image (JPEG, PNG, WebP)
 * within the 5 MB limit. Rejects SVGs and non-image files to prevent XSS / abuse.
 */
export function validateReportImageFile(file) {
  if (!file) {
    throw createStorageError(
      "civicpulse/invalid-image",
      "An image file is required for upload."
    );
  }

  const mimeType = String(file.type || "").toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(mimeType)) {
    throw createStorageError(
      "civicpulse/unsupported-image-type",
      `Unsupported image format "${mimeType || "unknown"}". Allowed formats: JPEG, PNG, WebP.`
    );
  }

  if (typeof file.size !== "number" || file.size <= 0) {
    throw createStorageError(
      "civicpulse/invalid-image-size",
      "Image file appears to be empty."
    );
  }

  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw createStorageError(
      "civicpulse/image-too-large",
      `Image exceeds the maximum size of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`
    );
  }

  return {
    mimeType,
    extension: MIME_TO_EXTENSION[mimeType],
    size: file.size,
  };
}

/**
 * Builds a collision-free, user-scoped Storage path matching storage.rules:
 *   reports/{userId}/{reportId}/{uniqueToken}.{ext}
 *
 * Users can only write under their own {userId} namespace and cannot overwrite
 * existing files (enforced by storage.rules: `resource == null`).
 */
export function buildReportImagePath({ userId, reportId, extension }) {
  if (!userId || !reportId || !extension) {
    throw createStorageError(
      "civicpulse/invalid-storage-path",
      "userId, reportId, and extension are required to construct a storage path."
    );
  }
  const safeReportId = String(reportId).replace(/[^a-zA-Z0-9_-]/g, "");
  const uniqueToken = generateUniqueFileToken();
  return `reports/${userId}/${safeReportId}/${uniqueToken}.${extension}`;
}

/**
 * Checks whether optional Cloudinary fallback credentials are configured in .env.
 * Useful when Firebase Storage is unavailable on the free Spark plan.
 */
export function isCloudinaryFallbackConfigured() {
  return Boolean(
    getEnvVar("VITE_CLOUDINARY_CLOUD_NAME") &&
      getEnvVar("VITE_CLOUDINARY_UPLOAD_PRESET")
  );
}

/**
 * Reports active media upload capability for frontend UI feature detection.
 */
export function getStorageCapabilityStatus() {
  if (isStorageEnabled && storage) {
    return {
      mode: "firebase-storage",
      firebaseStorageEnabled: true,
      cloudinaryFallbackReady: isCloudinaryFallbackConfigured(),
      maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
      allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
    };
  }

  if (isCloudinaryFallbackConfigured()) {
    return {
      mode: "cloudinary-fallback",
      firebaseStorageEnabled: false,
      cloudinaryFallbackReady: true,
      maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
      allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
    };
  }

  return {
    mode: "inline-compressed",
    firebaseStorageEnabled: false,
    cloudinaryFallbackReady: false,
    maxSizeBytes: MAX_IMAGE_SIZE_BYTES,
    allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
  };
}

/**
 * Compresses a validated raster image in the browser via HTML5 Canvas into a
 * compact JPEG data URL (<= 220 KB) so photo attachments work cleanly on the
 * free Firebase Spark plan without external storage billing or setup.
 */
export async function compressImageToDataUrl(file) {
  validateReportImageFile(file);

  if (typeof window === "undefined" || typeof document === "undefined") {
    throw createStorageError(
      "civicpulse/storage-unavailable",
      "Inline image compression is only available in browser environments."
    );
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const imageEl = new Image();
      imageEl.onload = () => resolve(imageEl);
      imageEl.onerror = () =>
        reject(
          createStorageError(
            "civicpulse/invalid-image",
            "Could not decode the selected image file."
          )
        );
      imageEl.src = objectUrl;
    });

    const scale = Math.min(
      1,
      INLINE_MAX_DIMENSION_PX / Math.max(img.width || 1, img.height || 1)
    );
    let targetW = Math.max(1, Math.round(img.width * scale));
    let targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw createStorageError(
        "civicpulse/storage-unavailable",
        "Browser canvas context unavailable for image compression."
      );
    }

    const qualitySteps = [0.78, 0.64, 0.5, 0.38];
    let dataUrl = "";

    for (let attempt = 0; attempt < 2; attempt += 1) {
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const quality of qualitySteps) {
        dataUrl = canvas.toDataURL("image/jpeg", quality);
        if (dataUrl.length <= MAX_INLINE_DATA_URL_LENGTH) {
          return {
            provider: "inline-compressed",
            imageUrl: dataUrl,
            storagePath: null,
          };
        }
      }

      // Reduce dimensions further if the photo is unusually dense
      targetW = Math.max(1, Math.round(targetW * 0.7));
      targetH = Math.max(1, Math.round(targetH * 0.7));
    }

    throw createStorageError(
      "civicpulse/image-too-large",
      "Could not compress image under the Spark-plan size limit. Please choose a smaller photo."
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Uploads a validated report image to Cloudinary (unsigned upload preset) when
 * Firebase Storage is unavailable on the Spark plan.
 */
export async function uploadToCloudinaryFallback(file) {
  const cloudName = getEnvVar("VITE_CLOUDINARY_CLOUD_NAME");
  const uploadPreset = getEnvVar("VITE_CLOUDINARY_UPLOAD_PRESET");

  if (!cloudName || !uploadPreset) {
    throw createStorageError(
      "civicpulse/storage-unavailable",
      "Firebase Storage is unavailable on this plan and Cloudinary fallback (VITE_CLOUDINARY_CLOUD_NAME / VITE_CLOUDINARY_UPLOAD_PRESET) is not configured. Reports can still be submitted with imageUrl: null."
    );
  }

  validateReportImageFile(file);

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", uploadPreset);
  formData.append("folder", "civicpulse/reports");

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
    {
      method: "POST",
      body: formData,
    }
  );

  if (!response.ok) {
    throw createStorageError(
      "civicpulse/cloudinary-upload-failed",
      `Cloudinary fallback upload failed with HTTP ${response.status}.`
    );
  }

  const payload = await response.json();
  return {
    provider: "cloudinary",
    imageUrl: payload.secure_url,
    storagePath: payload.public_id,
  };
}

function isStorageProvisioningError(error) {
  const code = String(error?.code || "");
  const message = String(error?.message || "").toLowerCase();
  const serverResponse = String(error?.customData?.serverResponse || "").toLowerCase();
  return (
    code === "storage/bucket-not-found" ||
    code === "storage/project-not-found" ||
    code === "storage/unknown" ||
    code === "storage/retry-limit-exceeded" ||
    message.includes("bucket does not exist") ||
    message.includes("not been set up") ||
    message.includes("upgrade to blaze") ||
    serverResponse.includes("not found") ||
    serverResponse.includes("does not exist")
  );
}

/**
 * Uploads a report image for the currently authenticated user.
 *
 * Strategy:
 * 1. Validates authentication + MIME type (JPEG/PNG/WebP) + size (<= 5 MB).
 * 2. Uploads to Firebase Storage under reports/{uid}/{reportId}/{unique}.{ext}
 *    when Firebase Storage is enabled and provisioned.
 * 3. If Firebase Storage is unavailable on the current plan, automatically falls
 *    back to Cloudinary (if configured) or throws a clear `civicpulse/storage-unavailable`
 *    error so reports can still be saved cleanly with `imageUrl: null`.
 */
export async function uploadReportImage({
  file,
  reportId = "draft",
  onProgress,
}) {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw createStorageError(
      "civicpulse/unauthenticated",
      "You must be signed in to upload report images."
    );
  }

  const { mimeType, extension } = validateReportImageFile(file);

  if (!isStorageEnabled || !storage) {
    if (isCloudinaryFallbackConfigured()) {
      return uploadToCloudinaryFallback(file);
    }
    if (typeof onProgress === "function") onProgress(50);
    const compressed = await compressImageToDataUrl(file);
    if (typeof onProgress === "function") onProgress(100);
    return compressed;
  }

  const storagePath = buildReportImagePath({
    userId: currentUser.uid,
    reportId,
    extension,
  });
  const storageRef = ref(storage, storagePath);
  const metadata = {
    contentType: mimeType,
    customMetadata: {
      uploadedBy: currentUser.uid,
      reportId: String(reportId),
    },
  };

  try {
    if (typeof onProgress === "function") {
      await new Promise((resolve, reject) => {
        const uploadTask = uploadBytesResumable(storageRef, file, metadata);
        uploadTask.on(
          "state_changed",
          (snapshot) => {
            const percent =
              snapshot.totalBytes > 0
                ? Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100)
                : 0;
            onProgress(percent, snapshot);
          },
          reject,
          resolve
        );
      });
    } else {
      await uploadBytes(storageRef, file, metadata);
    }

    const imageUrl = await getDownloadURL(storageRef);

    return {
      provider: "firebase-storage",
      imageUrl,
      storagePath,
    };
  } catch (error) {
    if (isStorageProvisioningError(error)) {
      if (isCloudinaryFallbackConfigured()) {
        return uploadToCloudinaryFallback(file);
      }
      return compressImageToDataUrl(file);
    }
    throw error;
  }
}

/**
 * Deletes an uploaded report image from Firebase Storage (only allowed for owner or admin
 * per storage.rules). Useful for rollback cleanup if report creation fails after image upload.
 */
export async function deleteReportImage(storagePath) {
  if (!auth.currentUser) {
    throw createStorageError(
      "civicpulse/unauthenticated",
      "You must be signed in to delete an image."
    );
  }
  if (!isStorageEnabled || !storage || !storagePath) {
    return false;
  }
  await deleteObject(ref(storage, storagePath));
  return true;
}
