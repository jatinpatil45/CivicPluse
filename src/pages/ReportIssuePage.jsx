import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  ImagePlus,
  Send,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  MAX_IMAGE_SIZE_BYTES,
  REPORT_CATEGORIES,
  SEVERITY_LABELS,
  URGENCY_LABELS,
  createReport,
  getReportsSnapshot,
  getStorageCapabilityStatus,
  uploadReportImage,
  validateReportImageFile,
} from "../services/firebase/index.js";
import { evaluateSmartPriority } from "../services/priorityEngine.js";
import { findPotentialDuplicates } from "../services/duplicateDetection.js";
import { isValidCoordinates } from "../utils/formatters.js";
import { LocationPickerMap } from "../components/map/LocationPickerMap.jsx";
import { PriorityBreakdownCard } from "../components/common/PriorityBreakdownCard.jsx";
import { StatusBadge } from "../components/common/Badges.jsx";

export function ReportIssuePage() {
  const { user, profile } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState(REPORT_CATEGORIES[0]);
  const [severity, setSeverity] = useState(3);
  const [urgency, setUrgency] = useState(3);
  const [address, setAddress] = useState("");
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);

  const [imageFile, setImageFile] = useState(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState("");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [storageWarning, setStorageWarning] = useState("");

  const [existingReports, setExistingReports] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const storageCap = useMemo(() => getStorageCapabilityStatus(), []);

  // Load recent reports once for duplicate suggestions & nearby frequency priority factor.
  useEffect(() => {
    let active = true;
    getReportsSnapshot({ limitCount: 150 })
      .then((reports) => {
        if (active) setExistingReports(reports || []);
      })
      .catch(() => {
        // Non-blocking: submission can still proceed without duplicate hints.
      });
    return () => {
      active = false;
    };
  }, []);

  // Clean up object URLs on unmount/change
  useEffect(() => {
    return () => {
      if (imagePreviewUrl) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const livePriority = useMemo(
    () =>
      evaluateSmartPriority(
        {
          category,
          severity,
          urgency,
          latitude,
          longitude,
          supportCount: 0,
        },
        existingReports
      ),
    [category, severity, urgency, latitude, longitude, existingReports]
  );

  const deferredTitle = useDeferredValue(title);
  const deferredDescription = useDeferredValue(description);

  const duplicateSuggestions = useMemo(
    () =>
      findPotentialDuplicates(
        {
          title: deferredTitle,
          description: deferredDescription,
          category,
          latitude,
          longitude,
        },
        existingReports,
        { maxResults: 3 }
      ),
    [deferredTitle, deferredDescription, category, latitude, longitude, existingReports]
  );

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    setStorageWarning("");
    if (!file) return;

    try {
      validateReportImageFile(file);
      if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
      setImageFile(file);
      setImagePreviewUrl(URL.createObjectURL(file));
      setFieldErrors((prev) => ({ ...prev, image: undefined }));
    } catch (err) {
      setImageFile(null);
      setImagePreviewUrl("");
      setFieldErrors((prev) => ({ ...prev, image: err.message }));
      toast.error(err.message, "Invalid image");
    }
  }

  function clearSelectedImage() {
    if (imagePreviewUrl) URL.revokeObjectURL(imagePreviewUrl);
    setImageFile(null);
    setImagePreviewUrl("");
    setUploadProgress(0);
    setStorageWarning("");
  }

  function validateForm() {
    const errors = {};
    const trimmedTitle = title.trim();
    const trimmedDesc = description.trim();
    const trimmedAddr = address.trim();

    if (trimmedTitle.length < 3 || trimmedTitle.length > 150) {
      errors.title = "Issue title must be between 3 and 150 characters.";
    }
    if (trimmedDesc.length < 10 || trimmedDesc.length > 3000) {
      errors.description =
        "Please provide a clear description (at least 10 characters).";
    }
    if (!REPORT_CATEGORIES.includes(category)) {
      errors.category = "Select a valid category.";
    }
    if (trimmedAddr.length < 3 || trimmedAddr.length > 300) {
      errors.address = "Enter the street, landmark, or area address.";
    }
    if (!isValidCoordinates(latitude, longitude)) {
      errors.location =
        "Please pin the issue location on the map (or click Use My Location).";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function submitReport({ skipImage = false } = {}) {
    if (!validateForm()) {
      toast.error(
        "Please fix the highlighted fields before submitting.",
        "Validation error"
      );
      return;
    }

    setSubmitting(true);
    setStorageWarning("");
    setUploadProgress(0);

    try {
      let uploadedImageUrl = null;

      if (imageFile && !skipImage) {
        try {
          const uploadResult = await uploadReportImage({
            file: imageFile,
            reportId: `draft-${Date.now()}`,
            onProgress: (pct) => setUploadProgress(pct),
          });
          uploadedImageUrl = uploadResult.imageUrl;
        } catch (uploadError) {
          const isUnavailable =
            uploadError?.code === "civicpulse/storage-unavailable" ||
            String(uploadError?.code || "").startsWith("storage/");

          if (isUnavailable) {
            setStorageWarning(
              uploadError?.message ||
                "Firebase Storage is unavailable on the current plan. You can submit this report without an image."
            );
            toast.warning(
              "Image upload is unavailable on the current Firebase plan. Click 'Submit Without Image' to save your report.",
              "Image upload unavailable"
            );
            setSubmitting(false);
            return;
          }
          throw uploadError;
        }
      }

      const savedReport = await createReport({
        title: title.trim(),
        description: description.trim(),
        category,
        latitude,
        longitude,
        address: address.trim(),
        imageUrl: uploadedImageUrl,
        severity: Number(severity),
        urgency: Number(urgency),
        userName: profile?.name || user?.displayName || undefined,
      });

      toast.success(
        "Your report has been saved to Firestore and marked Pending.",
        "Report submitted"
      );
      navigate(`/reports/${savedReport.reportId}`, { replace: true });
    } catch (error) {
      toast.error(
        error?.message || "Failed to save report in Firestore.",
        "Submission failed"
      );
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    submitReport({ skipImage: false });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Report an Issue
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Help city responders act faster with accurate details and a verified
            map pin.
          </p>
        </div>
        <Link
          to="/explore"
          className="text-xs font-semibold text-teal-700 hover:text-teal-800"
        >
          Browse existing community issues →
        </Link>
      </div>

      {/* Duplicate Suggestion Banner (Section 11) */}
      {duplicateSuggestions.length > 0 && (
        <div
          role="region"
          aria-label="Potential duplicate reports"
          className="rounded-2xl border border-amber-300 bg-amber-50/90 p-5 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold text-amber-950">
                Similar reports may already exist.
              </h2>
              <p className="mt-0.5 text-xs text-amber-800">
                Matched by category, normalized keywords, and geographic
                proximity. Consider supporting an existing report instead of
                creating a duplicate (reports are never auto-merged).
              </p>

              <div className="mt-3 space-y-2">
                {duplicateSuggestions.map(({ report, reasons }) => {
                  const id = report.reportId || report.id;
                  return (
                    <div
                      key={id}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-amber-200 bg-white p-3 sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-bold text-navy-900">
                            {report.title}
                          </p>
                          <StatusBadge status={report.status} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {reasons.join(" · ")} · {report.supportCount ?? 0}{" "}
                          supporters
                        </p>
                      </div>
                      <Link
                        to={`/reports/${id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                      >
                        Open Report
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      <form
        onSubmit={handleFormSubmit}
        noValidate
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        {/* Left Column: Issue Details + Priority Preview */}
        <div className="space-y-6 lg:col-span-7">
          <div className="civic-card p-6 space-y-5">
            <div>
              <label htmlFor="report-title" className="civic-label">
                Issue Title *
              </label>
              <input
                id="report-title"
                type="text"
                maxLength={150}
                value={title}
                aria-invalid={Boolean(fieldErrors.title)}
                aria-describedby={fieldErrors.title ? "report-title-error" : undefined}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors.title) {
                    setFieldErrors((p) => ({ ...p, title: undefined }));
                  }
                }}
                placeholder="e.g., Large pothole causing traffic congestion on Main Road"
                className="civic-input"
              />
              {fieldErrors.title && (
                <p
                  id="report-title-error"
                  role="alert"
                  className="mt-1 text-xs font-medium text-rose-600"
                >
                  {fieldErrors.title}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="report-category" className="civic-label">
                  Category *
                </label>
                <select
                  id="report-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="civic-input"
                >
                  {REPORT_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="report-severity" className="civic-label">
                  Severity ({severity}/5) *
                </label>
                <select
                  id="report-severity"
                  value={severity}
                  onChange={(e) => setSeverity(Number(e.target.value))}
                  className="civic-input"
                >
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl} — {SEVERITY_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="report-urgency" className="civic-label">
                  Urgency ({urgency}/5) *
                </label>
                <select
                  id="report-urgency"
                  value={urgency}
                  onChange={(e) => setUrgency(Number(e.target.value))}
                  className="civic-input"
                >
                  {[1, 2, 3, 4, 5].map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl} — {URGENCY_LABELS[lvl]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="report-description" className="civic-label">
                Description *
              </label>
              <textarea
                id="report-description"
                rows={4}
                maxLength={3000}
                value={description}
                aria-invalid={Boolean(fieldErrors.description)}
                aria-describedby={
                  fieldErrors.description ? "report-description-error" : undefined
                }
                onChange={(e) => {
                  setDescription(e.target.value);
                  if (fieldErrors.description) {
                    setFieldErrors((p) => ({ ...p, description: undefined }));
                  }
                }}
                placeholder="Describe what happened, safety hazards, how long it has persisted, and nearby landmarks..."
                className="civic-input resize-y"
              />
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                <span>
                  {fieldErrors.description ? (
                    <span
                      id="report-description-error"
                      role="alert"
                      className="font-medium text-rose-600"
                    >
                      {fieldErrors.description}
                    </span>
                  ) : (
                    "Minimum 10 characters."
                  )}
                </span>
                <span>{description.length} / 3000</span>
              </div>
            </div>

            <div>
              <label htmlFor="report-address" className="civic-label">
                Location Address / Landmark *
              </label>
              <input
                id="report-address"
                type="text"
                maxLength={300}
                value={address}
                aria-invalid={Boolean(fieldErrors.address)}
                aria-describedby={fieldErrors.address ? "report-address-error" : undefined}
                onChange={(e) => {
                  setAddress(e.target.value);
                  if (fieldErrors.address) {
                    setFieldErrors((p) => ({ ...p, address: undefined }));
                  }
                }}
                placeholder="Street name, intersection, or ward (auto-filled when you pin the map)"
                className="civic-input"
              />
              {fieldErrors.address && (
                <p
                  id="report-address-error"
                  role="alert"
                  className="mt-1 text-xs font-medium text-rose-600"
                >
                  {fieldErrors.address}
                </p>
              )}
            </div>
          </div>

          {/* Live Smart Priority Engine Preview */}
          <PriorityBreakdownCard evaluation={livePriority} />
        </div>

        {/* Right Column: Interactive Map Location Picker + Optional Image Upload + Submit */}
        <div className="space-y-6 lg:col-span-5">
          <div className="civic-card p-6">
            <h2 className="text-sm font-bold text-navy-900">
              Pin Exact Location *
            </h2>
            <p className="mt-0.5 mb-3 text-xs text-slate-500">
              Click anywhere on OpenStreetMap, search a street, or tap Use My
              Location.
            </p>

            <LocationPickerMap
              latitude={latitude}
              longitude={longitude}
              onLocationChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
                setFieldErrors((prev) => ({ ...prev, location: undefined }));
              }}
              onAddressSuggestion={(suggested) => {
                setAddress(suggested);
                setFieldErrors((prev) => ({ ...prev, address: undefined }));
              }}
            />

            {fieldErrors.location && (
              <p className="mt-2 text-xs font-medium text-rose-600">
                {fieldErrors.location}
              </p>
            )}
          </div>

          {/* Optional Image Upload */}
          <div className="civic-card p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-navy-900">
                  Attach Photo (Optional)
                </h2>
                <p className="text-xs text-slate-500">
                  JPEG, PNG, or WebP · Max{" "}
                  {MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB
                </p>
              </div>
              <ImagePlus className="h-4 w-4 text-teal-600" />
            </div>

            {storageCap.mode === "image-optional" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
                Firebase Storage is currently disabled in `.env`. You can submit
                this report without an image or configure Storage / Cloudinary in
                `FIREBASE_SETUP.md`.
              </div>
            )}

            {imagePreviewUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200">
                <img
                  src={imagePreviewUrl}
                  alt="Selected report attachment preview"
                  className="h-48 w-full object-cover"
                />
                <div className="flex items-center justify-between bg-white px-3.5 py-2.5 text-xs">
                  <span className="truncate font-medium text-slate-700">
                    {imageFile?.name} (
                    {((imageFile?.size || 0) / 1024).toFixed(0)} KB)
                  </span>
                  <button
                    type="button"
                    onClick={clearSelectedImage}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 font-semibold text-rose-600 hover:text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <label
                htmlFor="report-image-input"
                className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-7 text-center transition hover:border-teal-400 hover:bg-teal-50/30"
              >
                <UploadCloud className="h-7 w-7 text-teal-600" />
                <span className="mt-2 text-xs font-semibold text-slate-700">
                  Click to choose an image file
                </span>
                <span className="mt-0.5 text-[11px] text-slate-400">
                  Optional evidence photo helps admins verify severity faster
                </span>
                <input
                  id="report-image-input"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  disabled={submitting}
                  className="sr-only"
                />
              </label>
            )}

            {fieldErrors.image && (
              <p className="text-xs font-medium text-rose-600">
                {fieldErrors.image}
              </p>
            )}

            {submitting && imageFile && uploadProgress > 0 && uploadProgress < 100 && (
              <div className="space-y-1">
                <div className="flex justify-between text-[11px] font-semibold text-teal-700">
                  <span>Uploading photo...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-teal-600 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {storageWarning && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 space-y-2.5">
                <p className="text-xs leading-relaxed text-amber-900">
                  {storageWarning}
                </p>
                <button
                  type="button"
                  onClick={() => submitReport({ skipImage: true })}
                  disabled={submitting}
                  className="civic-btn-primary w-full py-2 text-xs"
                >
                  Submit Report Without Image
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="civic-card p-5 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              disabled={submitting}
              className="civic-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="civic-btn-primary flex-1 py-3"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Saving to Firestore..." : "Submit Report"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
