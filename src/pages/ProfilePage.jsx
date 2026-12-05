import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Edit3,
  FileText,
  Mail,
  Save,
  ShieldCheck,
  ThumbsUp,
  User,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  getReportsByUser,
  summarizeReportMetrics,
} from "../services/firebase/index.js";
import { formatDate, getInitials } from "../utils/formatters.js";
import { RoleBadge } from "../components/common/Badges.jsx";
import { StatCard } from "../components/common/StatCard.jsx";
import { ErrorBanner } from "../components/common/EmptyState.jsx";

export function ProfilePage() {
  const { user, profile, role, isAdmin, saveProfile, refreshSessionClaims } =
    useAuth();
  const toast = useToast();

  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.name || user?.displayName || "");
  const [photoInput, setPhotoInput] = useState(profile?.photoURL || "");
  const [saving, setSaving] = useState(false);

  const [myReports, setMyReports] = useState([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [statsError, setStatsError] = useState("");

  const uid = user?.uid ?? null;

  const loadActivity = useCallback(async () => {
    if (!uid) return;
    setLoadingStats(true);
    setStatsError("");
    try {
      const res = await getReportsByUser({ userId: uid, limitCount: 100 });
      setMyReports(res.items || []);
    } catch (err) {
      setStatsError(err?.message || "Failed to load account activity.");
    } finally {
      setLoadingStats(false);
    }
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    getReportsByUser({ userId: uid, limitCount: 100 })
      .then((res) => {
        if (!active) return;
        setMyReports(res.items || []);
        setStatsError("");
      })
      .catch((err) => {
        if (!active) return;
        setStatsError(err?.message || "Failed to load account activity.");
      })
      .finally(() => {
        if (active) setLoadingStats(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  function openEditForm() {
    setNameInput(profile?.name || user?.displayName || "");
    setPhotoInput(profile?.photoURL || "");
    setEditing(true);
  }

  const metrics = useMemo(() => summarizeReportMetrics(myReports), [myReports]);

  async function handleSave(e) {
    e.preventDefault();
    const trimmedName = nameInput.trim();
    if (trimmedName.length < 2) {
      toast.error("Name must be at least 2 characters.");
      return;
    }

    const trimmedPhoto = photoInput.trim();
    if (trimmedPhoto && !trimmedPhoto.startsWith("https://")) {
      toast.error("Profile photo URL must start with https:// or be left blank.");
      return;
    }

    setSaving(true);
    try {
      await saveProfile({
        name: trimmedName,
        photoURL: trimmedPhoto || null,
      });
      setEditing(false);
      toast.success("Your profile has been updated.", "Profile saved");
    } catch (err) {
      toast.error(err?.message || "Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  const displayName = profile?.name || user?.displayName || "Citizen";

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            My Profile
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your CivicPulse account details and review your civic impact.
          </p>
        </div>
        <button
          type="button"
          onClick={async () => {
            try {
              await refreshSessionClaims();
              toast.info("Refreshed Firebase session & role permissions.");
            } catch (err) {
              toast.error(err?.message || "Could not refresh session.");
            }
          }}
          className="civic-btn-secondary text-xs py-2"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-teal-600" />
          Refresh Session Permissions
        </button>
      </div>

      {/* Main Profile Card */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="civic-card p-6 text-center lg:col-span-4 flex flex-col items-center justify-center">
          {profile?.photoURL ? (
            <img
              src={profile.photoURL}
              alt={displayName}
              className="h-24 w-24 rounded-full object-cover ring-4 ring-teal-500/20"
            />
          ) : (
            <div className="flex h-24 w-24 items-center justify-center rounded-full bg-navy-900 font-display text-2xl font-extrabold text-teal-300 ring-4 ring-teal-500/20">
              {getInitials(displayName)}
            </div>
          )}
          <h2 className="mt-4 font-display text-xl font-extrabold text-navy-900">
            {displayName}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {profile?.email || user?.email}
          </p>
          <div className="mt-3">
            <RoleBadge role={role || "citizen"} />
          </div>
          {isAdmin && (
            <Link
              to="/admin"
              className="mt-5 civic-btn-primary w-full text-xs py-2"
            >
              Open Admin Dashboard
            </Link>
          )}
        </div>

        <div className="civic-card p-6 lg:col-span-8">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-navy-900">
              Account Details
            </h2>
            {!editing && (
              <button
                type="button"
                onClick={openEditForm}
                className="civic-btn-primary text-xs py-2 px-3.5"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Profile
              </button>
            )}
          </div>

          {editing ? (
            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label htmlFor="profile-name" className="civic-label">
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="civic-input"
                  maxLength={100}
                  required
                />
              </div>

              <div>
                <label htmlFor="profile-photo" className="civic-label">
                  Avatar HTTPS URL (Optional)
                </label>
                <input
                  id="profile-photo"
                  type="url"
                  value={photoInput}
                  onChange={(e) => setPhotoInput(e.target.value)}
                  placeholder="https://..."
                  className="civic-input"
                />
              </div>

              <p className="text-xs text-slate-500">
                Email and account role are locked for security and cannot be
                modified from the client.
              </p>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setNameInput(profile?.name || user?.displayName || "");
                    setPhotoInput(profile?.photoURL || "");
                  }}
                  disabled={saving}
                  className="civic-btn-secondary"
                >
                  <X className="h-4 w-4" />
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="civic-btn-primary"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          ) : (
            <dl className="mt-5 divide-y divide-slate-100 text-sm">
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                <dt className="flex items-center gap-2 text-slate-500 font-medium">
                  <User className="h-4 w-4 text-slate-400" />
                  Name
                </dt>
                <dd className="font-semibold text-slate-900">{displayName}</dd>
              </div>
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                <dt className="flex items-center gap-2 text-slate-500 font-medium">
                  <Mail className="h-4 w-4 text-slate-400" />
                  Email
                </dt>
                <dd className="font-semibold text-slate-900">
                  {profile?.email || user?.email}
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                <dt className="flex items-center gap-2 text-slate-500 font-medium">
                  <ShieldCheck className="h-4 w-4 text-slate-400" />
                  Account Role
                </dt>
                <dd>
                  <RoleBadge role={role || "citizen"} />
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3 sm:flex-row sm:justify-between">
                <dt className="text-slate-500 font-medium">Member Since</dt>
                <dd className="font-semibold text-slate-900">
                  {formatDate(profile?.createdAt || user?.metadata?.creationTime)}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </div>

      {/* Live My Activity Stats */}
      <section className="space-y-4">
        <h2 className="text-base font-bold text-navy-900">My Activity</h2>
        {statsError ? (
          <ErrorBanner message={statsError} onRetry={loadActivity} />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Reports Submitted"
              value={loadingStats ? "—" : metrics.total}
              sublabel="Total issues logged by you"
              icon={FileText}
              accent="teal"
            />
            <StatCard
              label="Supports Received"
              value={loadingStats ? "—" : metrics.totalSupport}
              sublabel="Community votes on your reports"
              icon={ThumbsUp}
              accent="cyan"
            />
            <StatCard
              label="Resolution Rate"
              value={loadingStats ? "—" : `${metrics.resolutionRate}%`}
              sublabel={`${metrics.resolved} of ${metrics.total} resolved`}
              icon={CheckCircle2}
              accent="emerald"
            />
          </div>
        )}
      </section>
    </div>
  );
}
