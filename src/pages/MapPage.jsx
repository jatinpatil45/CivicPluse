import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LocateFixed, MapPin, PlusCircle, RefreshCw } from "lucide-react";
import {
  REPORT_CATEGORIES,
  REPORT_STATUSES,
  getReportsSnapshot,
} from "../services/firebase/index.js";
import { useToast } from "../context/ToastContext.jsx";
import { isValidCoordinates } from "../utils/formatters.js";
import { IssuesMapView } from "../components/map/IssuesMapView.jsx";
import {
  CATEGORY_MARKER_COLORS,
  STATUS_MARKER_COLORS,
} from "../components/map/LeafletSetup.js";
import { ErrorBanner } from "../components/common/EmptyState.jsx";
import { mergeWithDemoReports } from "../data/demoReports.js";

export function MapPage() {
  const toast = useToast();
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [category, setCategory] = useState("All");
  const [status, setStatus] = useState("All");
  const [colorBy, setColorBy] = useState("status"); // "status" | "category"
  const [includeDemo, setIncludeDemo] = useState(true);
  const [userLocation, setUserLocation] = useState(null);
  const [locating, setLocating] = useState(false);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const items = await getReportsSnapshot({ limitCount: 200 });
      setReports(items || []);
    } catch (err) {
      setError(err?.message || "Failed to load issue markers from Firestore.");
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
        setError(err?.message || "Failed to load issue markers from Firestore.");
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

  const filteredReports = useMemo(() => {
    return combinedReports.filter((r) => {
      if (!isValidCoordinates(r.latitude, r.longitude)) return false;
      if (category !== "All" && r.category !== category) return false;
      if (status !== "All" && r.status !== status) return false;
      return true;
    });
  }, [combinedReports, category, status]);

  function handleLocateMe() {
    if (!("geolocation" in navigator)) {
      toast.warning("Geolocation is not supported in your browser.");
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
        toast.info("Centered map on your current location.");
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          toast.warning(
            "Location permission denied. You can continue browsing the map freely."
          );
        } else {
          toast.error("Unable to retrieve your current location.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const legendEntries =
    colorBy === "category"
      ? Object.entries(CATEGORY_MARKER_COLORS)
      : Object.entries(STATUS_MARKER_COLORS);

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            Issue Map
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Explore geolocated public issues on OpenStreetMap. Click any pin for
            summary details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter map by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="civic-input w-auto py-2 text-xs font-medium"
          >
            <option value="All">All Categories</option>
            {REPORT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter map by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="civic-input w-auto py-2 text-xs font-medium"
          >
            <option value="All">All Statuses</option>
            {REPORT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <select
            aria-label="Color pins by"
            value={colorBy}
            onChange={(e) => setColorBy(e.target.value)}
            className="civic-input w-auto py-2 text-xs font-medium"
          >
            <option value="status">Pin Color: Status</option>
            <option value="category">Pin Color: Category</option>
          </select>

          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="civic-btn-secondary py-2 px-3 text-xs"
          >
            <LocateFixed className="h-4 w-4 text-teal-600" />
            {locating ? "Locating..." : "My Location"}
          </button>

          <button
            type="button"
            onClick={loadReports}
            disabled={loading}
            aria-label="Refresh map data"
            className="civic-btn-secondary py-2 px-3 text-xs"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>

          <Link to="/report" className="civic-btn-primary py-2 px-3.5 text-xs">
            <PlusCircle className="h-4 w-4" />
            Report Issue
          </Link>
        </div>
      </div>

      {error && (
        <ErrorBanner
          title="Map data unavailable"
          message={error}
          onRetry={loadReports}
        />
      )}

      {loading ? (
        <div className="civic-card h-[540px] flex flex-col items-center justify-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600" />
          <p className="text-sm font-medium text-slate-500">
            Loading live markers from Firestore...
          </p>
        </div>
      ) : (
        <>
          <IssuesMapView
            reports={filteredReports}
            allReportsContext={combinedReports}
            colorBy={colorBy}
            userLocation={userLocation}
            heightClass="h-[540px]"
          />

          {/* Legend & Count Footer */}
          <div className="civic-card flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-2">
                <MapPin className="h-4 w-4 text-teal-600" />
                <span>
                  {filteredReports.length} geolocated report
                  {filteredReports.length === 1 ? "" : "s"} plotted
                </span>
              </span>
              <label className="inline-flex cursor-pointer items-center gap-1.5 font-medium text-slate-500">
                <input
                  type="checkbox"
                  checked={includeDemo}
                  onChange={(e) => setIncludeDemo(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Include Demo Showcase
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {legendEntries.map(([label, hex]) => (
                <span
                  key={label}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-600"
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: hex }}
                  />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
