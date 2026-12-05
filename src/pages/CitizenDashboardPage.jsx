import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  Hourglass,
  MapPin,
  PlusCircle,
  RefreshCw,
  ThumbsUp,
} from "lucide-react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { useAuth } from "../context/AuthContext.jsx";
import {
  getRecentUpdates,
  getReportsByUser,
  getReportsSnapshot,
  summarizeReportMetrics,
} from "../services/firebase/index.js";
import { evaluateSmartPriority } from "../services/priorityEngine.js";
import { formatRelativeTime, getInitials } from "../utils/formatters.js";
import { StatCard } from "../components/common/StatCard.jsx";
import {
  CategoryBadge,
  DemoBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/common/Badges.jsx";
import {
  mergeWithDemoReports,
  mergeWithDemoUpdates,
} from "../data/demoReports.js";
import { EmptyState, ErrorBanner } from "../components/common/EmptyState.jsx";
import { KpiSkeleton, TableSkeleton } from "../components/common/LoadingSkeleton.jsx";

export function CitizenDashboardPage() {
  const { user, profile } = useAuth();
  const [myReports, setMyReports] = useState([]);
  const [communityReports, setCommunityReports] = useState([]);
  const [recentUpdates, setRecentUpdates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const uid = user?.uid ?? null;
  const displayName = profile?.name || user?.displayName || "Citizen";

  const fetchDashboardData = useCallback(async () => {
    if (!uid) return null;
    const [userReportsRes, allReports, updates] = await Promise.all([
      getReportsByUser({ userId: uid, limitCount: 50 }),
      getReportsSnapshot({ limitCount: 100 }),
      getRecentUpdates({ limitCount: 8 }),
    ]);
    return {
      userReports: userReportsRes.items || [],
      communityReports: allReports || [],
      updates: updates || [],
    };
  }, [uid]);

  const loadDashboard = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError("");
    try {
      const data = await fetchDashboardData();
      if (data) {
        setMyReports(data.userReports);
        setCommunityReports(data.communityReports);
        setRecentUpdates(data.updates);
      }
    } catch (err) {
      setError(
        err?.message || "Failed to load your dashboard data from Firestore."
      );
    } finally {
      setLoading(false);
    }
  }, [uid, fetchDashboardData]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    fetchDashboardData()
      .then((data) => {
        if (!active || !data) return;
        setMyReports(data.userReports);
        setCommunityReports(data.communityReports);
        setRecentUpdates(data.updates);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.message || "Failed to load your dashboard data from Firestore."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid, fetchDashboardData]);

  const myStats = useMemo(() => summarizeReportMetrics(myReports), [myReports]);
  const combinedCommunityReports = useMemo(
    () => mergeWithDemoReports(communityReports, true),
    [communityReports]
  );
  const combinedRecentUpdates = useMemo(
    () => mergeWithDemoUpdates(recentUpdates, true).slice(0, 8),
    [recentUpdates]
  );
  const communityStats = useMemo(
    () => summarizeReportMetrics(combinedCommunityReports),
    [combinedCommunityReports]
  );

  const ringData = useMemo(() => {
    const rate = communityStats.resolutionRate;
    return [
      { name: "Resolved", value: Math.max(rate, 0) },
      { name: "Remaining", value: Math.max(100 - rate, 0) },
    ];
  }, [communityStats.resolutionRate]);

  const reportTitleById = useMemo(() => {
    const map = new Map();
    for (const r of combinedCommunityReports) {
      map.set(r.reportId || r.id, r.title);
    }
    for (const r of myReports) {
      map.set(r.reportId || r.id, r.title);
    }
    return map;
  }, [combinedCommunityReports, myReports]);

  return (
    <div className="space-y-6">
      {/* Dark Navy Greeting Banner + 4 Live Firestore KPI Cards */}
      <section className="relative overflow-hidden rounded-3xl bg-navy-900 p-6 text-white shadow-elevated sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 20%, rgba(20, 184, 166, 0.4), transparent 45%)",
          }}
        />
        <div className="relative z-10 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            {profile?.photoURL ? (
              <img
                src={profile.photoURL}
                alt={displayName}
                className="h-12 w-12 rounded-2xl object-cover ring-2 ring-teal-400/50"
              />
            ) : (
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-500/20 font-display text-base font-extrabold text-teal-300 ring-1 ring-teal-400/40">
                {getInitials(displayName)}
              </div>
            )}
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                Hello, {displayName.split(" ")[0]}!
              </h1>
              <p className="mt-0.5 text-sm text-slate-300">
                Together we build a safer, more responsive community.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <Link
              to="/report"
              className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-bold text-navy-950 shadow-sm transition hover:bg-teal-400"
            >
              <PlusCircle className="h-4 w-4" />
              Report an Issue
            </Link>
          </div>
        </div>

        {/* Live Citizen KPIs */}
        <div className="relative z-10 mt-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <StatCard
            variant="dark"
            label="My Total Reports"
            value={loading ? "—" : myStats.total}
            sublabel="Submitted by you"
            icon={FileText}
            accent="teal"
          />
          <StatCard
            variant="dark"
            label="Pending"
            value={loading ? "—" : myStats.pending + myStats.underReview}
            sublabel={
              loading ? "" : `${myStats.underReview} under review`
            }
            icon={Hourglass}
            accent="amber"
          />
          <StatCard
            variant="dark"
            label="In Progress"
            value={loading ? "—" : myStats.inProgress}
            sublabel="Active work"
            icon={Clock}
            accent="cyan"
          />
          <StatCard
            variant="dark"
            label="Resolved"
            value={loading ? "—" : myStats.resolved}
            sublabel={`${myStats.resolutionRate}% resolved`}
            icon={CheckCircle2}
            accent="emerald"
          />
        </div>
      </section>

      {error && (
        <ErrorBanner
          title="Could not load dashboard metrics"
          message={error}
          onRetry={loadDashboard}
        />
      )}

      {loading ? (
        <div className="space-y-6">
          <KpiSkeleton count={4} />
          <TableSkeleton rows={4} />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Left 2 Columns: My Recent Reports + Community Activity */}
          <div className="space-y-6 lg:col-span-2">
            {/* My Recent Reports */}
            <section className="civic-card p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    My Recent Reports
                  </h2>
                  <p className="text-xs text-slate-500">
                    Track real-time status progression for issues you submitted.
                  </p>
                </div>
                <Link
                  to="/explore"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Explore All
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {myReports.length === 0 ? (
                <div className="mt-5">
                  <EmptyState
                    icon={FileText}
                    title="You haven't submitted any reports yet"
                    description="Spotted a pothole, broken streetlight, or water leak? Submit your first geolocated report in under a minute."
                    action={
                      <Link to="/report" className="civic-btn-primary">
                        <PlusCircle className="h-4 w-4" />
                        Report Your First Issue
                      </Link>
                    }
                  />
                </div>
              ) : (
                <div className="mt-4 divide-y divide-slate-100">
                  {myReports.slice(0, 6).map((report) => {
                    const reportId = report.reportId || report.id;
                    const priority = evaluateSmartPriority(
                      report,
                      communityReports
                    );
                    return (
                      <Link
                        key={reportId}
                        to={`/reports/${reportId}`}
                        className="group flex flex-col gap-3 py-3.5 transition hover:bg-slate-50/80 sm:flex-row sm:items-center sm:justify-between -mx-2 px-2 rounded-xl"
                      >
                        <div className="flex items-start gap-3.5 min-w-0">
                          {report.imageUrl ? (
                            <img
                              src={report.imageUrl}
                              alt={report.title}
                              className="h-12 w-12 shrink-0 rounded-xl object-cover border border-slate-200"
                            />
                          ) : (
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
                              <MapPin className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-navy-900 group-hover:text-teal-700">
                              {report.title}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <CategoryBadge category={report.category} />
                              <span className="truncate max-w-[200px]">
                                {report.address}
                              </span>
                              <span>· {formatRelativeTime(report.createdAt)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <PriorityBadge
                            category={priority.category}
                            score={priority.score}
                          />
                          <StatusBadge status={report.status} />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Community Activity */}
            <section className="civic-card p-6">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-navy-900">
                    Community Activity
                  </h2>
                  <p className="text-xs text-slate-500">
                    Latest public issues across CivicPulse you can inspect and
                    support.
                  </p>
                </div>
                <Link
                  to="/map"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Open Live Map
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>

              {combinedCommunityReports.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No community reports have been submitted yet. Be the first to
                  log an issue!
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {combinedCommunityReports.slice(0, 5).map((report) => {
                    const reportId = report.reportId || report.id;
                    return (
                      <Link
                        key={reportId}
                        to={`/reports/${reportId}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 transition hover:border-teal-300 hover:bg-white"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {report.imageUrl && (
                            <img
                              src={report.imageUrl}
                              alt={report.title}
                              loading="lazy"
                              decoding="async"
                              className="h-11 w-14 shrink-0 rounded-lg object-cover border border-slate-200"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="truncate text-sm font-semibold text-slate-900">
                                {report.title}
                              </p>
                              {report.isDemo && <DemoBadge />}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-slate-500">
                              {report.category} · {report.address} ·{" "}
                              {formatRelativeTime(report.createdAt)}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 border border-slate-200">
                            <ThumbsUp className="h-3 w-3 text-teal-600" />
                            {report.supportCount ?? 0}
                          </span>
                          <StatusBadge status={report.status} />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Community Impact Ring + Official Updates Feed */}
          <div className="space-y-6">
            {/* Community Impact Ring Card */}
            <section className="civic-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-navy-900">
                  Community Impact
                </h2>
                <Compass className="h-4 w-4 text-teal-600" />
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                Live citywide resolution progress from Firestore.
              </p>

              <div className="relative mt-4 h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={ringData}
                      dataKey="value"
                      innerRadius={56}
                      outerRadius={74}
                      startAngle={90}
                      endAngle={-270}
                      stroke="none"
                    >
                      <Cell fill="#0d9488" />
                      <Cell fill="#e2e8f0" />
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-3xl font-extrabold text-navy-900">
                    {communityStats.resolutionRate}%
                  </span>
                  <span className="text-[11px] font-medium text-slate-500">
                    Issues Resolved
                  </span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                <div>
                  <p className="font-display text-lg font-bold text-navy-900">
                    {communityStats.total}
                  </p>
                  <p className="text-[11px] text-slate-500">Total</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-cyan-700">
                    {communityStats.inProgress}
                  </p>
                  <p className="text-[11px] text-slate-500">Active</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-emerald-700">
                    {communityStats.resolved}
                  </p>
                  <p className="text-[11px] text-slate-500">Resolved</p>
                </div>
              </div>
            </section>

            {/* Recent Official Status Updates */}
            <section className="civic-card p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-navy-900">
                  Recent Official Updates
                </h2>
                <Activity className="h-4 w-4 text-teal-600" />
              </div>

              {combinedRecentUpdates.length === 0 ? (
                <p className="mt-4 text-xs leading-relaxed text-slate-500">
                  No official status updates have been published by city
                  administrators yet.
                </p>
              ) : (
                <ol className="mt-4 space-y-4 border-l-2 border-slate-100 pl-4">
                  {combinedRecentUpdates.map((upd) => (
                    <li key={upd.updateId || upd.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-teal-500 ring-4 ring-white" />
                      <div className="flex items-center gap-1.5">
                        <Link
                          to={`/reports/${upd.reportId}`}
                          className="text-xs font-bold text-navy-900 hover:text-teal-700 line-clamp-1"
                        >
                          {reportTitleById.get(upd.reportId) || `Report #${upd.reportId.slice(0, 6)}`}
                        </Link>
                        {upd.isDemo && <DemoBadge />}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span>{upd.oldStatus}</span>
                        <span>→</span>
                        <StatusBadge status={upd.newStatus} />
                      </div>
                      <p className="mt-1 text-xs text-slate-600 line-clamp-2">
                        {upd.message}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        {formatRelativeTime(upd.createdAt)}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
