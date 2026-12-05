import { useCallback, useDeferredValue, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  Compass,
  Filter,
  MapPin,
  PlusCircle,
  Search,
  SlidersHorizontal,
  ThumbsUp,
} from "lucide-react";
import {
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  SEVERITY_LABELS,
  getReportsByCategory,
  getReportsByCategoryAndStatus,
  getReportsByCreatedAt,
  getReportsByPriority,
  getReportsByStatus,
} from "../services/firebase/index.js";
import { evaluateSmartPriority } from "../services/priorityEngine.js";
import { formatRelativeTime } from "../utils/formatters.js";
import {
  CategoryBadge,
  CategoryIcon,
  DemoBadge,
  PriorityBadge,
  StatusBadge,
} from "../components/common/Badges.jsx";
import { mergeWithDemoReports } from "../data/demoReports.js";
import { CardSkeleton } from "../components/common/LoadingSkeleton.jsx";
import { EmptyState, ErrorBanner } from "../components/common/EmptyState.jsx";

const PAGE_SIZE = 12;

export function ExploreIssuesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialCategory = searchParams.get("category") || "All";
  const [category, setCategory] = useState(
    REPORT_CATEGORIES.includes(initialCategory) ? initialCategory : "All"
  );
  const [status, setStatus] = useState("All");
  const [severityFilter, setSeverityFilter] = useState("All");
  const [sortBy, setSortBy] = useState("newest"); // "newest" | "priority"
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [includeDemo, setIncludeDemo] = useState(true);

  const [reports, setReports] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const queryPage = useCallback(
    async ({ nextCursor = null } = {}) => {
      if (sortBy === "priority" && category === "All" && status === "All") {
        return getReportsByPriority({
          limitCount: PAGE_SIZE,
          cursor: nextCursor,
        });
      }
      if (category !== "All" && status !== "All") {
        return getReportsByCategoryAndStatus({
          category,
          status,
          limitCount: PAGE_SIZE,
          cursor: nextCursor,
        });
      }
      if (category !== "All") {
        return getReportsByCategory({
          category,
          limitCount: 100,
        });
      }
      if (status !== "All") {
        return getReportsByStatus({
          status,
          limitCount: PAGE_SIZE,
          cursor: nextCursor,
        });
      }
      return getReportsByCreatedAt({
        limitCount: PAGE_SIZE,
        cursor: nextCursor,
      });
    },
    [category, status, sortBy]
  );

  const fetchPage = useCallback(
    async ({ nextCursor = null, append = false } = {}) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError("");

      try {
        const result = await queryPage({ nextCursor });
        const fetched = result.items || [];
        setReports((prev) => (append ? [...prev, ...fetched] : fetched));
        setCursor(result.lastVisible || null);
        setHasMore(Boolean(result.hasMore));
      } catch (err) {
        setError(
          err?.message || "Failed to retrieve community reports from Firestore."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [queryPage]
  );

  useEffect(() => {
    let active = true;
    queryPage({ nextCursor: null })
      .then((result) => {
        if (!active) return;
        setReports(result.items || []);
        setCursor(result.lastVisible || null);
        setHasMore(Boolean(result.hasMore));
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err?.message || "Failed to retrieve community reports from Firestore."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [queryPage]);

  function handleCategoryChange(nextCategory) {
    setCategory(nextCategory);
    if (nextCategory === "All") {
      searchParams.delete("category");
    } else {
      searchParams.set("category", nextCategory);
    }
    setSearchParams(searchParams, { replace: true });
  }

  const combinedReports = useMemo(
    () => mergeWithDemoReports(reports, includeDemo),
    [reports, includeDemo]
  );

  const displayedReports = useMemo(() => {
    const q = deferredSearchQuery.trim().toLowerCase();

    const filtered = combinedReports
      .filter((r) => {
        if (category !== "All" && r.category !== category) return false;
        if (status !== "All" && r.status !== status) return false;
        if (
          severityFilter !== "All" &&
          Number(r.severity) !== Number(severityFilter)
        ) {
          return false;
        }
        if (q) {
          const hay = `${r.title || ""} ${r.description || ""} ${
            r.address || ""
          }`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((report) => ({
        report,
        priority: evaluateSmartPriority(report, combinedReports),
      }));

    if (sortBy === "priority") {
      filtered.sort((a, b) => b.priority.score - a.priority.score);
    }

    return filtered;
  }, [combinedReports, category, status, severityFilter, deferredSearchQuery, sortBy]);

  const hasActiveFilters =
    category !== "All" ||
    status !== "All" ||
    severityFilter !== "All" ||
    searchQuery.trim() !== "";

  function clearFilters() {
    handleCategoryChange("All");
    setStatus("All");
    setSeverityFilter("All");
    setSearchQuery("");
    setSortBy("newest");
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Explore Community Issues
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Discover, search, filter, and support active civic issues across
            your city.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link to="/map" className="civic-btn-secondary">
            <MapPin className="h-4 w-4 text-teal-600" />
            Map View
          </Link>
          <Link to="/report" className="civic-btn-primary">
            <PlusCircle className="h-4 w-4" />
            Report Issue
          </Link>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="civic-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search issues by title, description, or address..."
              aria-label="Search community issues"
              className="civic-input pl-10"
            />
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="civic-input"
            >
              <option value="All">All Statuses</option>
              {REPORT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="civic-input"
            >
              <option value="All">All Severities</option>
              {[5, 4, 3, 2, 1].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl} — {SEVERITY_LABELS[lvl]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <div className="relative">
              <SlidersHorizontal className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <select
                aria-label="Sort issues"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="civic-input pl-10"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="priority">Sort: Highest Priority</option>
              </select>
            </div>
          </div>
        </div>

        {/* Category Quick Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => handleCategoryChange("All")}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
              category === "All"
                ? "bg-navy-900 text-white shadow-sm"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            All Categories
          </button>
          {REPORT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => handleCategoryChange(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                category === cat
                  ? "bg-teal-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Could not load community issues"
          message={error}
          onRetry={() => fetchPage({ nextCursor: null, append: false })}
        />
      )}

      {loading ? (
        <CardSkeleton count={6} />
      ) : displayedReports.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No matching issues found"
          description={
            !hasActiveFilters && reports.length === 0
              ? "No community reports have been submitted yet. Be the first to report an issue in your area!"
              : "Try adjusting your search keywords or clearing active filters."
          }
          action={
            !hasActiveFilters && reports.length === 0 ? (
              <Link to="/report" className="civic-btn-primary">
                <PlusCircle className="h-4 w-4" />
                Report an Issue
              </Link>
            ) : (
              <button
                type="button"
                onClick={clearFilters}
                className="civic-btn-secondary"
              >
                <Filter className="h-4 w-4" />
                Reset Filters
              </button>
            )
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500">
            <span>
              Showing <strong className="text-slate-800">{displayedReports.length}</strong>{" "}
              issue{displayedReports.length === 1 ? "" : "s"}
              {includeDemo && " (real submissions + labeled demo showcase)"}
            </span>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={includeDemo}
                onChange={(e) => setIncludeDemo(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Include Demo Showcase
            </label>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {displayedReports.map(({ report, priority }) => {
              const id = report.reportId || report.id;
              return (
                <Link
                  key={id}
                  to={`/reports/${id}`}
                  className="group civic-card flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-elevated"
                >
                  {/* Thumbnail or Clean Category Header */}
                  <div className="relative h-44 w-full overflow-hidden bg-slate-100">
                    {report.imageUrl ? (
                      <img
                        src={report.imageUrl}
                        alt={report.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-navy-900 to-navy-800 text-teal-300">
                        <CategoryIcon category={report.category} className="h-10 w-10 opacity-80" />
                        <span className="mt-2 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                          {report.category}
                        </span>
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex items-center gap-1.5">
                      <StatusBadge status={report.status} />
                      {report.isDemo && <DemoBadge />}
                    </div>
                  </div>

                  {/* Body */}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CategoryBadge category={report.category} />
                      <PriorityBadge
                        category={priority.category}
                        score={priority.score}
                      />
                    </div>

                    <h2 className="mt-3 text-base font-bold text-navy-900 line-clamp-2 group-hover:text-teal-700">
                      {report.title}
                    </h2>

                    <p className="mt-1.5 flex items-start gap-1.5 text-xs text-slate-500 line-clamp-1">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                      <span className="truncate">{report.address}</span>
                    </p>

                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4 mt-4 text-xs">
                      <div className="flex items-center gap-3 text-slate-500">
                        <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                          <ThumbsUp className="h-3.5 w-3.5 text-teal-600" />
                          {report.supportCount ?? 0}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-slate-400" />
                          {formatRelativeTime(report.createdAt)}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 font-semibold text-teal-700 group-hover:translate-x-0.5 transition">
                        Details
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => fetchPage({ nextCursor: cursor, append: true })}
                disabled={loadingMore}
                className="civic-btn-secondary px-6"
              >
                {loadingMore ? "Loading more..." : "Load More Reports"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
