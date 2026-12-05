import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Edit3,
  ExternalLink,
  MapPin,
  Save,
  ShieldCheck,
  ThumbsUp,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  CITIZEN_EDITABLE_STATUSES,
  REPORT_CATEGORIES,
  SEVERITY_LABELS,
  URGENCY_LABELS,
  castVote,
  getReportById,
  getReportUpdates,
  getReportsSnapshot,
  hasUserVoted,
  removeVote,
  updateOwnReport,
} from "../services/firebase/index.js";
import { evaluateSmartPriority } from "../services/priorityEngine.js";
import {
  formatCoordinates,
  formatDateTime,
  formatRelativeTime,
} from "../utils/formatters.js";
import {
  CategoryBadge,
  CategoryIcon,
  StatusBadge,
} from "../components/common/Badges.jsx";
import {
  getDemoReportById,
  getDemoUpdatesByReportId,
  isDemoReportId,
  mergeWithDemoReports,
} from "../data/demoReports.js";
import { PriorityBreakdownCard } from "../components/common/PriorityBreakdownCard.jsx";
import { ReportMiniMap } from "../components/map/ReportMiniMap.jsx";
import { EmptyState, ErrorBanner } from "../components/common/EmptyState.jsx";

export function ReportDetailsPage() {
  const { reportId } = useParams();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const toast = useToast();

  const [report, setReport] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [contextReports, setContextReports] = useState([]);
  const [hasVoted, setHasVoted] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [voteBusy, setVoteBusy] = useState(false);

  // Permitted citizen edit modal state
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCategory, setEditCategory] = useState("Roads");
  const [editAddress, setEditAddress] = useState("");
  const [editBusy, setEditBusy] = useState(false);

  const uid = user?.uid ?? null;

  const fetchDetailsBundle = useCallback(async () => {
    if (!reportId) return null;

    if (isDemoReportId(reportId)) {
      const demoDoc = getDemoReportById(reportId);
      const demoUpdates = getDemoUpdatesByReportId(reportId);
      const liveRecent = await getReportsSnapshot({ limitCount: 150 }).catch(
        () => []
      );
      return {
        reportDoc: demoDoc,
        updatesList: demoUpdates,
        allRecent: mergeWithDemoReports(liveRecent, true),
        voted: false,
      };
    }

    const [reportDoc, updatesList, allRecent] = await Promise.all([
      getReportById(reportId),
      getReportUpdates(reportId, { limitCount: 50 }).catch(() => []),
      getReportsSnapshot({ limitCount: 150 }).catch(() => []),
    ]);

    let voted = false;
    if (reportDoc && uid) {
      voted = await hasUserVoted(reportId, uid);
    }

    return {
      reportDoc,
      updatesList: updatesList || [],
      allRecent: allRecent || [],
      voted,
    };
  }, [reportId, uid]);

  const loadReportDetails = useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError("");
    try {
      const bundle = await fetchDetailsBundle();
      if (bundle) {
        setReport(bundle.reportDoc);
        setUpdates(bundle.updatesList);
        setContextReports(bundle.allRecent);
        setHasVoted(bundle.voted);
      }
    } catch (err) {
      setError(err?.message || "Unable to load report details from Firestore.");
    } finally {
      setLoading(false);
    }
  }, [reportId, fetchDetailsBundle]);

  useEffect(() => {
    if (!reportId) return;
    let active = true;
    fetchDetailsBundle()
      .then((bundle) => {
        if (!active || !bundle) return;
        setReport(bundle.reportDoc);
        setUpdates(bundle.updatesList);
        setContextReports(bundle.allRecent);
        setHasVoted(bundle.voted);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Unable to load report details from Firestore.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reportId, fetchDetailsBundle]);

  const priorityEval = useMemo(() => {
    if (!report) return null;
    return evaluateSmartPriority(report, contextReports);
  }, [report, contextReports]);

  const isDemo = Boolean(report?.isDemo);
  const isOwner = Boolean(!isDemo && user?.uid && report?.userId === user.uid);
  const canCitizenEdit =
    isOwner && CITIZEN_EDITABLE_STATUSES.includes(report?.status);

  function openEditForm() {
    if (!report) return;
    setEditTitle(report.title || "");
    setEditDescription(report.description || "");
    setEditCategory(report.category || REPORT_CATEGORIES[0]);
    setEditAddress(report.address || "");
    setEditing(true);
  }

  async function handleSaveCitizenEdit(e) {
    e.preventDefault();
    setEditBusy(true);
    try {
      const updated = await updateOwnReport(reportId, {
        title: editTitle,
        description: editDescription,
        category: editCategory,
        address: editAddress,
      });
      setReport(updated);
      setEditing(false);
      toast.success("Your report details have been updated.", "Report updated");
    } catch (err) {
      toast.error(err?.message || "Failed to update report.");
    } finally {
      setEditBusy(false);
    }
  }

  async function handleToggleVote() {
    if (!isAuthenticated) {
      toast.info("Please sign in to support community issues.");
      return;
    }
    if (isOwner) {
      toast.warning("You cannot vote on your own report.");
      return;
    }

    setVoteBusy(true);
    try {
      if (hasVoted) {
        const res = await removeVote(reportId);
        setHasVoted(false);
        setReport((prev) =>
          prev ? { ...prev, supportCount: res.supportCount } : prev
        );
        toast.info("Your support vote has been removed.");
      } else {
        const res = await castVote(reportId);
        setHasVoted(true);
        setReport((prev) =>
          prev ? { ...prev, supportCount: res.supportCount } : prev
        );
        toast.success(
          "Thank you for supporting this community issue!",
          "Support recorded"
        );
      }
    } catch (err) {
      toast.error(err?.message || "Could not update your vote.");
    } finally {
      setVoteBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-6 w-40 rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="civic-card h-96 lg:col-span-5" />
          <div className="civic-card h-96 lg:col-span-7" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </Link>
        <ErrorBanner
          title="Could not load report"
          message={error}
          onRetry={loadReportDetails}
        />
      </div>
    );
  }

  if (!report) {
    return (
      <div className="space-y-4">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </Link>
        <EmptyState
          title="Report not found"
          description="This report ID does not exist or may have been removed by an administrator."
          action={
            <Link to="/explore" className="civic-btn-primary">
              Browse Community Issues
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/explore"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-navy-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Explore
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {canCitizenEdit && (
            <button
              type="button"
              onClick={openEditForm}
              className="civic-btn-secondary py-2 px-3.5 text-xs"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit My Report
            </button>
          )}
          {isAdmin && !isDemo && (
            <Link
              to={`/admin?inspect=${encodeURIComponent(report.reportId || reportId)}`}
              className="civic-btn-primary py-2 px-3.5 text-xs"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Manage in Admin Dashboard
            </Link>
          )}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Photo + Smart Priority Breakdown + Map Preview */}
        <div className="space-y-6 lg:col-span-5">
          {/* Image Card */}
          <div className="civic-card overflow-hidden">
            {report.imageUrl ? (
              <div className="relative">
                <img
                  src={report.imageUrl}
                  alt={report.title}
                  className="max-h-80 w-full object-cover"
                />
                {report.imageUrl.startsWith("https://") && (
                  <a
                    href={report.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="absolute bottom-3 right-3 inline-flex items-center gap-1 rounded-lg bg-navy-950/75 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xs hover:bg-navy-950"
                  >
                    Open Full Photo
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            ) : (
              <div className="flex h-56 flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-800 text-teal-300">
                <CategoryIcon category={report.category} className="h-12 w-12 opacity-85" />
                <p className="mt-2.5 text-xs font-semibold text-slate-300">
                  No photo attached for this {report.category} report
                </p>
              </div>
            )}
          </div>

          {/* Explainable Smart Priority Breakdown (Dark navy card matching mockup!) */}
          <PriorityBreakdownCard
            evaluation={priorityEval}
            storedScore={report.priorityScore}
            dark
          />

          {/* Map Preview */}
          <div className="civic-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-navy-900">
                Location Preview
              </h2>
              <span className="font-mono text-[11px] text-slate-500">
                {formatCoordinates(report.latitude, report.longitude)}
              </span>
            </div>
            <ReportMiniMap
              latitude={report.latitude}
              longitude={report.longitude}
              status={report.status}
              category={report.category}
            />
            <p className="flex items-start gap-2 text-xs text-slate-600">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
              <span>{report.address}</span>
            </p>
          </div>
        </div>

        {/* Right Column: Issue Summary, Support Action & Official Status Timeline */}
        <div className="space-y-6 lg:col-span-7">
          {/* Core Details Card */}
          <div className="civic-card p-6 space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={report.status} />
              <CategoryBadge category={report.category} />
              {report.duplicateOf && (
                <Link
                  to={`/reports/${report.duplicateOf}`}
                  className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                >
                  Linked to primary report →
                </Link>
              )}
            </div>

            <div>
              <h1 className="font-display text-2xl font-extrabold text-navy-900 sm:text-3xl leading-tight">
                {report.title}
              </h1>
              <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {report.description}
              </p>
            </div>

            {/* Metadata Grid */}
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-4 border border-slate-100 sm:grid-cols-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Reported By
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-800 truncate">
                  <User className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                  <span className="truncate">{report.userName || "Citizen"}</span>
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Submitted
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <Calendar className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                  {formatRelativeTime(report.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Severity
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800">
                  {report.severity}/5 · {SEVERITY_LABELS[report.severity] || "High"}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Urgency
                </p>
                <p className="mt-1 text-xs font-bold text-slate-800">
                  {report.urgency}/5 · {URGENCY_LABELS[report.urgency] || "Prompt"}
                </p>
              </div>
            </div>

            {/* Community Support Action Bar */}
            <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-teal-200/80 bg-teal-50/50 p-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
                  <ThumbsUp className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-display text-xl font-extrabold text-navy-900 leading-none">
                    {report.supportCount ?? 0} supporter
                    {report.supportCount === 1 ? "" : "s"}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    One verified vote per citizen · Atomic Firestore transaction
                  </p>
                </div>
              </div>

              {isDemo ? (
                <span className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600">
                  {report.status === "Resolved"
                    ? "Issue resolved"
                    : "Repair in progress"}
                </span>
              ) : !isAuthenticated ? (
                <Link to="/login" className="civic-btn-primary">
                  Sign In to Support
                </Link>
              ) : isOwner ? (
                <span className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600">
                  You submitted this report
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleVote}
                  disabled={voteBusy}
                  className={
                    hasVoted
                      ? "inline-flex items-center gap-2 rounded-xl border border-teal-600 bg-white px-4 py-2.5 text-sm font-bold text-teal-700 transition hover:bg-teal-50 disabled:opacity-60"
                      : "civic-btn-primary px-5 py-2.5"
                  }
                >
                  {hasVoted ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      {voteBusy ? "Updating..." : "Supported (Undo)"}
                    </>
                  ) : (
                    <>
                      <ThumbsUp className="h-4 w-4" />
                      {voteBusy ? "Recording..." : "Support This Issue"}
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Citizen Inline Edit Panel (Permitted fields only) */}
          {editing && (
            <form
              onSubmit={handleSaveCitizenEdit}
              className="civic-card border-teal-300 p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    Edit Your Report
                  </h2>
                  <p className="text-xs text-slate-500">
                    Permitted fields only. Priority score, support count, and
                    status are locked by Firestore rules.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  aria-label="Cancel edit"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label htmlFor="edit-title" className="civic-label">
                  Title
                </label>
                <input
                  id="edit-title"
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="civic-input"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="edit-cat" className="civic-label">
                    Category
                  </label>
                  <select
                    id="edit-cat"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="civic-input"
                  >
                    {REPORT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-addr" className="civic-label">
                    Address
                  </label>
                  <input
                    id="edit-addr"
                    type="text"
                    value={editAddress}
                    onChange={(e) => setEditAddress(e.target.value)}
                    className="civic-input"
                    required
                  />
                </div>
              </div>

              <div>
                <label htmlFor="edit-desc" className="civic-label">
                  Description
                </label>
                <textarea
                  id="edit-desc"
                  rows={4}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="civic-input"
                  required
                />
              </div>

              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  disabled={editBusy}
                  className="civic-btn-secondary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="civic-btn-primary"
                >
                  <Save className="h-4 w-4" />
                  {editBusy ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          )}

          {/* Official Status Timeline */}
          <section className="civic-card p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-navy-900">
                  Status Update History
                </h2>
                <p className="text-xs text-slate-500">
                  Immutable public timeline of official administrative actions.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {updates.length} update{updates.length === 1 ? "" : "s"}
              </span>
            </div>

            <ol className="mt-5 space-y-5 border-l-2 border-slate-200 pl-5">
              {updates.map((upd) => (
                <li key={upd.updateId || upd.id} className="relative">
                  <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-teal-600 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={upd.oldStatus} />
                    <span className="text-xs font-bold text-slate-400">→</span>
                    <StatusBadge status={upd.newStatus} />
                    <span className="ml-auto text-[11px] font-medium text-slate-400">
                      {formatDateTime(upd.createdAt)}
                    </span>
                  </div>
                  <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700 border border-slate-100">
                    {upd.message}
                  </p>
                </li>
              ))}

              {/* Initial Creation Milestone */}
              <li className="relative">
                <span className="absolute -left-[27px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-navy-900 ring-4 ring-white" />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-navy-900">
                    Issue Submitted by {report.userName || "Citizen"}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {formatDateTime(report.createdAt)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  Logged with initial status <strong>Pending</strong>.
                </p>
              </li>
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}
