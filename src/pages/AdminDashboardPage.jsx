import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Hourglass,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useToast } from "../context/ToastContext.jsx";
import {
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  SEVERITY_LABELS,
  URGENCY_LABELS,
  adminUpdateReportStatus,
  getReportUpdates,
  getReportsSnapshot,
  summarizeReportMetrics,
} from "../services/firebase/index.js";
import { evaluateSmartPriority } from "../services/priorityEngine.js";
import {
  formatDateTime,
  formatRelativeTime,
  toDateSafe,
} from "../utils/formatters.js";
import { StatCard } from "../components/common/StatCard.jsx";
import {
  CategoryBadge,
  DemoBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/common/Badges.jsx";
import {
  getDemoUpdatesByReportId,
  mergeWithDemoReports,
} from "../data/demoReports.js";
import { PriorityBreakdownCard } from "../components/common/PriorityBreakdownCard.jsx";
import { EmptyState, ErrorBanner } from "../components/common/EmptyState.jsx";
import { KpiSkeleton, TableSkeleton } from "../components/common/LoadingSkeleton.jsx";

const CATEGORY_CHART_COLORS = [
  "#0d9488",
  "#0284c7",
  "#d97706",
  "#4f46e5",
  "#10b981",
  "#e11d48",
  "#64748b",
];

export function AdminDashboardPage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [statusFilter, setStatusFilter] = useState("All");
  const [priorityFilter, setPriorityFilter] = useState("All");
  const [sortBy, setSortBy] = useState("priority");
  const [includeDemo, setIncludeDemo] = useState(true);

  // Active review drawer state
  const [selectedReport, setSelectedReport] = useState(null);
  const [selectedHistory, setSelectedHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [nextStatus, setNextStatus] = useState("Under Review");
  const [nextSeverity, setNextSeverity] = useState(3);
  const [nextUrgency, setNextUrgency] = useState(3);
  const [nextPriorityScore, setNextPriorityScore] = useState(60);
  const [updateMessage, setUpdateMessage] = useState("");
  const [updating, setUpdating] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const items = await getReportsSnapshot({ limitCount: 200 });
      setReports(items || []);
    } catch (err) {
      setError(err?.message || "Failed to load reports for Admin Dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getReportsSnapshot({ limitCount: 200 })
      .then((items) => {
        if (!active) return;
        setReports(items || []);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err?.message || "Failed to load reports for Admin Dashboard.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const combinedReports = useMemo(
    () => mergeWithDemoReports(reports, includeDemo),
    [reports, includeDemo]
  );

  const enrichedReports = useMemo(() => {
    return combinedReports.map((report) => ({
      report,
      priority: evaluateSmartPriority(report, combinedReports),
    }));
  }, [combinedReports]);

  const openInspector = useCallback(
    async (report, evaluatedPriority) => {
      setSelectedReport(report);
      setNextStatus(report.status || "Under Review");
      setNextSeverity(Number(report.severity) || 3);
      setNextUrgency(Number(report.urgency) || 3);
      const fallbackScore =
        typeof report.priorityScore === "number" &&
        Number.isFinite(report.priorityScore)
          ? report.priorityScore
          : 50;
      setNextPriorityScore(evaluatedPriority?.score ?? fallbackScore);
      setUpdateMessage("");
      if (report.isDemo) {
        setSelectedHistory(getDemoUpdatesByReportId(report.reportId || report.id));
        setHistoryLoading(false);
        return;
      }
      setHistoryLoading(true);
      try {
        const history = await getReportUpdates(report.reportId || report.id, {
          limitCount: 30,
        });
        setSelectedHistory(history || []);
      } catch {
        setSelectedHistory([]);
      } finally {
        setHistoryLoading(false);
      }
    },
    []
  );

  // Auto-open inspector if navigated with ?inspect=<reportId>
  useEffect(() => {
    const inspectId = searchParams.get("inspect");
    if (!inspectId || enrichedReports.length === 0) return;
    const match = enrichedReports.find(
      ({ report }) => (report.reportId || report.id) === inspectId
    );
    if (!match) return;

    const timer = window.setTimeout(() => {
      openInspector(match.report, match.priority);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("inspect");
      setSearchParams(nextParams, { replace: true });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [searchParams, setSearchParams, enrichedReports, openInspector]);

  const stats = useMemo(
    () => summarizeReportMetrics(combinedReports),
    [combinedReports]
  );

  const highPriorityCount = useMemo(
    () =>
      enrichedReports.filter(
        ({ priority, report }) =>
          report.status !== "Resolved" &&
          report.status !== "Rejected" &&
          priority.score >= 60
      ).length,
    [enrichedReports]
  );

  // Build real trend chart grouped by day/month
  const trendData = useMemo(() => {
    const buckets = new Map();
    for (const r of combinedReports) {
      const d = toDateSafe(r.createdAt);
      if (!d) continue;
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
      }).format(d);
      const current = buckets.get(key) || { key, label, reports: 0, resolved: 0 };
      current.reports += 1;
      if (r.status === "Resolved") current.resolved += 1;
      buckets.set(key, current);
    }
    return [...buckets.values()]
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-14);
  }, [combinedReports]);

  // Build real category donut data
  const categoryData = useMemo(() => {
    const counts = new Map();
    for (const r of combinedReports) {
      const cat = r.category || "Other";
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    const total = combinedReports.length || 1;
    return [...counts.entries()]
      .map(([name, value]) => ({
        name,
        value,
        percent: Math.round((value / total) * 100),
      }))
      .sort((a, b) => b.value - a.value);
  }, [combinedReports]);

  useEffect(() => {
    if (!selectedReport) return;
    function onKeyDown(e) {
      if (e.key === "Escape" && !updating) {
        setSelectedReport(null);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedReport, updating]);

  const filteredRows = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();
    const rows = enrichedReports.filter(({ report, priority }) => {
      if (categoryFilter !== "All" && report.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== "All" && report.status !== statusFilter) {
        return false;
      }
      if (priorityFilter !== "All" && priority.category !== priorityFilter) {
        return false;
      }
      if (q) {
        const hay = `${report.title || ""} ${report.description || ""} ${
          report.address || ""
        } ${report.userName || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === "priority") {
      rows.sort((a, b) => b.priority.score - a.priority.score);
    } else if (sortBy === "support") {
      rows.sort(
        (a, b) => (b.report.supportCount ?? 0) - (a.report.supportCount ?? 0)
      );
    }

    return rows;
  }, [
    enrichedReports,
    deferredSearchQuery,
    categoryFilter,
    statusFilter,
    priorityFilter,
    sortBy,
  ]);

  const inspectorPriorityPreview = useMemo(() => {
    if (!selectedReport) return null;
    return evaluateSmartPriority(
      {
        ...selectedReport,
        severity: nextSeverity,
        urgency: nextUrgency,
      },
      combinedReports
    );
  }, [selectedReport, nextSeverity, nextUrgency, combinedReports]);

  async function handleAdminStatusSubmit(e) {
    e.preventDefault();
    if (!selectedReport) return;

    const trimmedMsg = updateMessage.trim();
    if (!trimmedMsg) {
      toast.error(
        "Please enter an official status update message for citizens."
      );
      return;
    }

    const parsedScore = Number(nextPriorityScore);
    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 100) {
      toast.error("Priority score must be between 0 and 100.");
      return;
    }

    const reportId = selectedReport.reportId || selectedReport.id;
    setUpdating(true);
    try {
      await adminUpdateReportStatus({
        reportId,
        newStatus: nextStatus,
        message: trimmedMsg,
        severity: Number(nextSeverity),
        urgency: Number(nextUrgency),
        priorityScore: parsedScore,
      });

      toast.success(
        `Status updated to "${nextStatus}" and audit entry published.`,
        "Report updated"
      );
      setUpdateMessage("");
      await loadReports();
      const updatedHistory = await getReportUpdates(reportId, { limitCount: 30 });
      setSelectedHistory(updatedHistory || []);
      setSelectedReport((prev) =>
        prev
          ? {
              ...prev,
              status: nextStatus,
              severity: Number(nextSeverity),
              urgency: Number(nextUrgency),
              priorityScore: Number(nextPriorityScore),
            }
          : prev
      );
    } catch (err) {
      toast.error(
        err?.message ||
          "Update rejected. Verify your account has trusted admin privileges in Firestore.",
        "Admin action failed"
      );
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-navy-900 px-3 py-1 text-[11px] font-semibold text-teal-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Verified Administrator Console
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Monitor incoming civic issues, analyze category trends, and publish
            official resolution updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 shadow-sm">
            <input
              type="checkbox"
              checked={includeDemo}
              onChange={(e) => setIncludeDemo(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            Include Demo Showcase
          </label>
          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            className="civic-btn-secondary"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh Data
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Admin data could not load"
          message={error}
          onRetry={loadReports}
        />
      )}

      {/* 6 KPI Summary Cards */}
      {loading ? (
        <KpiSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          <StatCard
            label="Total Reports"
            value={stats.total}
            icon={FileText}
            accent="teal"
          />
          <StatCard
            label="Pending"
            value={stats.pending}
            icon={Hourglass}
            accent="amber"
          />
          <StatCard
            label="Under Review"
            value={stats.underReview}
            icon={Eye}
            accent="indigo"
          />
          <StatCard
            label="In Progress"
            value={stats.inProgress}
            icon={Clock}
            accent="cyan"
          />
          <StatCard
            label="Resolved"
            value={stats.resolved}
            sublabel={`${stats.resolutionRate}% rate`}
            icon={CheckCircle2}
            accent="emerald"
          />
          <StatCard
            label="High Priority"
            value={highPriorityCount}
            sublabel="Active ≥ 60 pts"
            icon={AlertTriangle}
            accent="rose"
          />
        </div>
      )}

      {/* Analytics Charts (Recharts) */}
      {!loading && combinedReports.length > 0 && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Trend Chart */}
          <div className="civic-card p-6 lg:col-span-7">
            <h2 className="text-base font-bold text-navy-900">Reports Trend</h2>
            <p className="text-xs text-slate-500">
              Submitted vs resolved civic issues grouped by submission date.
            </p>
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="civicAreaTeal" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: "12px",
                      borderColor: "#e2e8f0",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="reports"
                    name="Submitted"
                    stroke="#0d9488"
                    strokeWidth={2.5}
                    fill="url(#civicAreaTeal)"
                  />
                  <Area
                    type="monotone"
                    dataKey="resolved"
                    name="Resolved"
                    stroke="#0284c7"
                    strokeWidth={2}
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Category Donut Chart */}
          <div className="civic-card p-6 lg:col-span-5">
            <h2 className="text-base font-bold text-navy-900">By Category</h2>
            <p className="text-xs text-slate-500">
              Live distribution across CivicPulse issue categories.
            </p>
            <div className="mt-4 grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry, index) => (
                        <Cell
                          key={entry.name}
                          fill={
                            CATEGORY_CHART_COLORS[
                              index % CATEGORY_CHART_COLORS.length
                            ]
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: "12px",
                        borderColor: "#e2e8f0",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 text-xs">
                {categoryData.map((entry, index) => (
                  <li
                    key={entry.name}
                    className="flex items-center justify-between gap-2"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{
                          backgroundColor:
                            CATEGORY_CHART_COLORS[
                              index % CATEGORY_CHART_COLORS.length
                            ],
                        }}
                      />
                      <span className="truncate font-medium text-slate-700">
                        {entry.name}
                      </span>
                    </span>
                    <span className="font-bold text-navy-900 shrink-0">
                      {entry.value} ({entry.percent}%)
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Searchable, Filterable Reports Management Table */}
      <section className="civic-card overflow-hidden">
        <div className="border-b border-slate-100 p-5 space-y-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-base font-bold text-navy-900">
                Issue Triage & Resolution Queue
              </h2>
              <p className="text-xs text-slate-500">
                Select any submission to review photos, inspect priority
                factors, and publish status updates.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-500">
              {filteredRows.length} of {reports.length} report
              {reports.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-4">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, location, or reporter..."
                aria-label="Search admin reports"
                className="civic-input pl-10 py-2 text-xs"
              />
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="civic-input py-2 text-xs"
              >
                <option value="All">All Categories</option>
                {REPORT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="civic-input py-2 text-xs"
              >
                <option value="All">All Statuses</option>
                {REPORT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Filter by priority tier"
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="civic-input py-2 text-xs"
              >
                <option value="All">All Priorities</option>
                <option value="Critical">Critical (80–100)</option>
                <option value="High">High (60–79)</option>
                <option value="Medium">Medium (35–59)</option>
                <option value="Low">Low (0–34)</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Sort admin table"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="civic-input py-2 text-xs"
              >
                <option value="priority">Sort: Priority</option>
                <option value="newest">Sort: Newest</option>
                <option value="support">Sort: Support</option>
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-5">
            <TableSkeleton rows={5} />
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              title="No reports match current filters"
              description="Clear your search or filter selections to view all community submissions."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3.5">Issue</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Smart Priority</th>
                  <th className="px-4 py-3.5">Support</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Submitted</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map(({ report, priority }) => {
                  const id = report.reportId || report.id;
                  return (
                    <tr
                      key={id}
                      className="transition hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-3.5 max-w-xs">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-bold text-navy-900">
                            {report.title}
                          </p>
                          {report.isDemo && <DemoBadge />}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {report.address} · by {report.userName || "Citizen"}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <CategoryBadge category={report.category} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <PriorityBadge
                          category={priority.category}
                          score={priority.score}
                        />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                          <ThumbsUp className="h-3.5 w-3.5 text-teal-600" />
                          {report.supportCount ?? 0}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusBadge status={report.status} />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-xs text-slate-500">
                        {formatRelativeTime(report.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openInspector(report, priority)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700"
                        >
                          Review & Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Admin Inspection & Official Status Update Modal Drawer */}
      {selectedReport && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin report review panel"
          className="fixed inset-0 z-[9980] flex justify-end bg-navy-950/60 backdrop-blur-xs"
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl overflow-hidden">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-slate-200 bg-navy-900 px-6 py-4 text-white">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-300">
                  Admin Review Panel
                </p>
                <h2 className="truncate text-base font-bold">
                  {selectedReport.title}
                </h2>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  to={`/reports/${selectedReport.reportId || selectedReport.id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  Public Page
                  <ExternalLink className="h-3 w-3" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSelectedReport(null)}
                  aria-label="Close review panel"
                  className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {selectedReport.imageUrl && (
                <div className="overflow-hidden rounded-2xl border border-slate-200">
                  <img
                    src={selectedReport.imageUrl}
                    alt={selectedReport.title}
                    loading="lazy"
                    decoding="async"
                    className="max-h-60 w-full object-cover"
                  />
                </div>
              )}

              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={selectedReport.status} />
                  <CategoryBadge category={selectedReport.category} />
                  <span className="text-xs text-slate-500">
                    {selectedReport.supportCount ?? 0} citizen supporter(s)
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-slate-700">
                  {selectedReport.description}
                </p>
                <p className="text-xs text-slate-500">
                  <strong>Location:</strong> {selectedReport.address}
                </p>
              </div>

              <PriorityBreakdownCard
                evaluation={inspectorPriorityPreview}
                storedScore={selectedReport.priorityScore}
                compact
              />

              {/* Status Update Form (Real Firestore reports only) */}
              {selectedReport.isDemo ? (
                <div className="rounded-2xl border border-violet-200 bg-violet-50 p-4 text-xs leading-relaxed text-violet-900">
                  <strong>Read-Only Demo Showcase Record:</strong> This sample
                  issue illustrates resolved and in-progress municipal workflows.
                  Select a live citizen report to publish official status updates
                  to Cloud Firestore.
                </div>
              ) : (
              <form
                onSubmit={handleAdminStatusSubmit}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-4"
              >
                <h3 className="text-sm font-bold text-navy-900">
                  Publish Official Status & Triage Update
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="admin-status" className="civic-label">
                      New Status
                    </label>
                    <select
                      id="admin-status"
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="civic-input"
                    >
                      {REPORT_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label
                        htmlFor="admin-priority"
                        className="text-xs font-semibold uppercase tracking-wide text-slate-600"
                      >
                        Firestore Priority Score
                      </label>
                      {inspectorPriorityPreview && (
                        <button
                          type="button"
                          onClick={() =>
                            setNextPriorityScore(inspectorPriorityPreview.score)
                          }
                          className="text-[11px] font-semibold text-teal-700 hover:underline"
                        >
                          Use Smart ({inspectorPriorityPreview.score})
                        </button>
                      )}
                    </div>
                    <input
                      id="admin-priority"
                      type="number"
                      min={0}
                      max={100}
                      value={nextPriorityScore}
                      onChange={(e) =>
                        setNextPriorityScore(Number(e.target.value))
                      }
                      className="civic-input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="admin-sev" className="civic-label">
                      Verified Severity
                    </label>
                    <select
                      id="admin-sev"
                      value={nextSeverity}
                      onChange={(e) => setNextSeverity(Number(e.target.value))}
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
                    <label htmlFor="admin-urg" className="civic-label">
                      Verified Urgency
                    </label>
                    <select
                      id="admin-urg"
                      value={nextUrgency}
                      onChange={(e) => setNextUrgency(Number(e.target.value))}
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
                  <label htmlFor="admin-message" className="civic-label">
                    Official Citizen-Facing Update Message *
                  </label>
                  <textarea
                    id="admin-message"
                    rows={3}
                    required
                    maxLength={2000}
                    value={updateMessage}
                    onChange={(e) => setUpdateMessage(e.target.value)}
                    placeholder="e.g., Inspected by Public Works Ward 4 crew. Asphalt patching scheduled for tomorrow morning."
                    className="civic-input"
                  />
                </div>

                <button
                  type="submit"
                  disabled={updating}
                  className="civic-btn-primary w-full py-2.5"
                >
                  <Send className="h-4 w-4" />
                  {updating
                    ? "Committing Atomic Update..."
                    : "Save Status & Publish Official Update"}
                </button>
              </form>
              )}

              {/* Audit History */}
              <div>
                <h3 className="text-sm font-bold text-navy-900">
                  Report History ({selectedHistory.length})
                </h3>
                {historyLoading ? (
                  <p className="mt-2 text-xs text-slate-500">
                    Loading official history...
                  </p>
                ) : selectedHistory.length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No official status updates logged yet.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-3">
                    {selectedHistory.map((h) => (
                      <li
                        key={h.updateId || h.id}
                        className="rounded-xl border border-slate-200 p-3 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-navy-900">
                            {h.oldStatus} → {h.newStatus}
                          </span>
                          <span className="text-slate-400">
                            {formatDateTime(h.createdAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-slate-600">{h.message}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
