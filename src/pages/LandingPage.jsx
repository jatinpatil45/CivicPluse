import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Compass,
  Construction,
  Droplets,
  Gauge,
  Lamp,
  MapPin,
  Shield,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  Trash2,
  Users,
  Waves,
} from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import {
  getReportsSnapshot,
  summarizeReportMetrics,
} from "../services/firebase/index.js";
import { BrandLogo } from "../components/layout/BrandLogo.jsx";
import { CategoryBadge, DemoBadge, StatusBadge } from "../components/common/Badges.jsx";
import { DEMO_REPORTS, mergeWithDemoReports } from "../data/demoReports.js";
import heroSkyline from "../assets/hero-skyline.jpg";

const PROBLEM_CATEGORIES = [
  {
    name: "Roads",
    description: "Potholes, cracked pavements, damaged intersections, and traffic hazards.",
    icon: Construction,
    color: "bg-slate-100 text-slate-700",
  },
  {
    name: "Garbage",
    description: "Overflowing dumpsters, uncollected waste piles, and illegal dumping.",
    icon: Trash2,
    color: "bg-lime-50 text-lime-700",
  },
  {
    name: "Streetlights",
    description: "Outages, flickering poles, and unlit pedestrian crossings at night.",
    icon: Lamp,
    color: "bg-amber-50 text-amber-700",
  },
  {
    name: "Water Leakage",
    description: "Burst supply lines, leaking valves, and wasted clean drinking water.",
    icon: Droplets,
    color: "bg-sky-50 text-sky-700",
  },
  {
    name: "Drainage",
    description: "Blocked stormwater drains, waterlogging, and overflowing manholes.",
    icon: Waves,
    color: "bg-teal-50 text-teal-700",
  },
  {
    name: "Public Safety",
    description: "Exposed wiring, fallen trees, broken railings, and neighborhood hazards.",
    icon: Shield,
    color: "bg-rose-50 text-rose-700",
  },
];

const HOW_IT_WORKS = [
  {
    step: "01",
    title: "Report with Location",
    description:
      "Pin the exact location on OpenStreetMap, describe the issue, attach an optional photo, and check for nearby duplicates before posting.",
    icon: MapPin,
  },
  {
    step: "02",
    title: "Community Support & Priority",
    description:
      "Neighbors verify and support active reports. Our transparent rule-based priority engine scores Safety Risk, Urgency, Community Impact, and Frequency.",
    icon: Gauge,
  },
  {
    step: "03",
    title: "Track Official Resolution",
    description:
      "Verified civic administrators review reports, update statuses from Pending to Resolved, and publish timestamped public progress updates.",
    icon: CheckCircle2,
  },
];

const PLATFORM_FEATURES = [
  {
    title: "Explainable Priority Scoring",
    description:
      "Every issue receives a deterministic 0–100 score across Safety Risk (40), Urgency (25), Community Impact (20), and Report Frequency (15).",
    icon: Gauge,
  },
  {
    title: "Live OpenStreetMap View",
    description:
      "Explore color-coded civic issues across neighborhoods with category and status filters and instant detail popups.",
    icon: Compass,
  },
  {
    title: "Duplicate Report Suggestions",
    description:
      "Before submitting, CivicPulse surfaces nearby similar issues by category, text overlap, and proximity so residents can upvote instead of duplicating.",
    icon: Sparkles,
  },
  {
    title: "Verified Civic Governance",
    description:
      "Strict Firebase Security Rules enforce one vote per citizen, immutable status history logs, and server-verified administrator privileges.",
    icon: ShieldCheck,
  },
];

export function LandingPage() {
  const { isAuthenticated, isAdmin } = useAuth();
  const [realReports, setRealReports] = useState([]);
  const [includeDemo, setIncludeDemo] = useState(true);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(null);

  useEffect(() => {
    let active = true;
    async function loadCommunityStats() {
      setStatsLoading(true);
      setStatsError(null);
      try {
        const reports = await getReportsSnapshot({ limitCount: 200 });
        if (active) {
          setRealReports(reports || []);
        }
      } catch (err) {
        if (active) {
          setStatsError(err?.message || "Could not load live community metrics.");
        }
      } finally {
        if (active) setStatsLoading(false);
      }
    }
    loadCommunityStats();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(
    () => summarizeReportMetrics(mergeWithDemoReports(realReports, includeDemo)),
    [realReports, includeDemo]
  );

  const dashboardHref = isAdmin ? "/admin" : "/dashboard";

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[10000] focus:rounded-xl focus:bg-teal-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Full-Bleed Twilight Cityscape Hero + Navigation */}
      <main id="main-content" tabIndex={-1} className="focus:outline-none">
      <div className="relative overflow-hidden bg-navy-950 text-white">
        {/* Photorealistic Waterfront Skyline Background */}
        <img
          src={heroSkyline}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right select-none"
        />
        {/* Directional navy scrim for crisp text legibility on the left while keeping the skyline vivid on the right */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#061224]/95 via-[#07162B]/65 to-[#07162B]/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#061224]/85 via-transparent to-[#061224]/45"
        />

        {/* Top Navigation Bar */}
        <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-4 py-5 sm:px-6 lg:px-8">
          <BrandLogo theme="light" to="/" />

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-200 md:flex">
            <a href="#categories" className="transition hover:text-white">
              Categories
            </a>
            <a href="#how-it-works" className="transition hover:text-white">
              How It Works
            </a>
            <a href="#impact" className="transition hover:text-white">
              Live Impact
            </a>
            <Link to="/explore" className="transition hover:text-white">
              Explore
            </Link>
            <Link to="/map" className="transition hover:text-white">
              Map
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            {isAuthenticated ? (
              <Link
                to={dashboardHref}
                className="inline-flex items-center gap-2 rounded-xl bg-teal-400 px-4 py-2 text-sm font-bold text-navy-950 transition hover:bg-teal-300"
              >
                Open Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl border border-white/30 bg-navy-950/35 px-4 py-2 text-sm font-semibold text-white backdrop-blur-xs transition hover:bg-white/15"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-teal-400 px-4 py-2 text-sm font-bold text-navy-950 transition hover:bg-teal-300"
                >
                  Sign Up
                </Link>
              </>
            )}
          </div>
        </header>

        {/* Hero Section */}
        <section className="relative z-10 mx-auto max-w-7xl px-4 pb-16 pt-12 sm:px-6 lg:px-8 lg:pb-20 lg:pt-16">
          <div className="max-w-2xl">
            <h1 className="font-display text-5xl font-extrabold tracking-tight text-white sm:text-6xl lg:text-[64px] leading-[1.06] drop-shadow-sm">
              Report. Prioritize.
              <br />
              Resolve.
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-slate-100/90 sm:text-xl">
              A smarter, stronger, and more connected community for a better
              tomorrow.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link
                to="/report"
                className="inline-flex items-center justify-center rounded-xl bg-[#24D6C0] px-7 py-3.5 text-sm font-bold text-navy-950 shadow-lg shadow-teal-400/20 transition hover:bg-[#3CE4CF]"
              >
                Report an Issue
              </Link>
              <Link
                to="/explore"
                className="inline-flex items-center justify-center rounded-xl border border-white/50 bg-navy-950/45 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/15"
              >
                Explore Issues
              </Link>
            </div>
          </div>

          {/* Four Value Pillars matching mockup */}
          <div className="mt-16 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: ClipboardList,
                title: "Report Problems",
                desc: "Share civic issues easily with map pins and photos.",
              },
              {
                icon: BarChart3,
                title: "Track Progress",
                desc: "Get real-time official status updates as work progresses.",
              },
              {
                icon: Users,
                title: "Build Community",
                desc: "Support local efforts so urgent issues rise to the top.",
              },
              {
                icon: CheckCircle2,
                title: "Create Change",
                desc: "Turn neighborhood reports into a cleaner, safer city.",
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.title}
                  className="rounded-2xl border border-white/15 bg-navy-950/60 p-5 backdrop-blur-md transition hover:border-teal-300/45 hover:bg-navy-950/75"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-400/15 text-teal-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h2 className="mt-3.5 text-sm font-bold text-white">
                    {card.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-200/85">
                    {card.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Live Community Impact Statistics (from Firestore — never hardcoded) */}
      <section id="impact" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              {includeDemo
                ? "Live Firestore + Labeled Demo Showcase"
                : "Live Firestore Metrics Only"}
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Community Impact Snapshot
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-600">
              <input
                type="checkbox"
                checked={includeDemo}
                onChange={(e) => setIncludeDemo(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              Include Demo Showcase
            </label>
            <Link
              to="/explore"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800"
            >
              Browse all public reports
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {statsError ? (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Live statistics are temporarily unavailable ({statsError}).
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
            {[
              {
                label: "Total Reports Logged",
                value: statsLoading ? "—" : stats?.total ?? 0,
                sub: includeDemo
                  ? `${realReports.length} live + ${DEMO_REPORTS.length} demo`
                  : "Live Firestore records",
                icon: ClipboardList,
                accent: "bg-navy-900 text-teal-300",
              },
              {
                label: "Active In Progress",
                value: statsLoading
                  ? "—"
                  : (stats?.inProgress ?? 0) + (stats?.underReview ?? 0),
                sub: "Under review or being fixed",
                icon: BarChart3,
                accent: "bg-cyan-50 text-cyan-700",
              },
              {
                label: "Issues Resolved",
                value: statsLoading ? "—" : stats?.resolved ?? 0,
                sub: statsLoading
                  ? "Calculating..."
                  : `${stats?.resolutionRate ?? 0}% resolution rate`,
                icon: CheckCircle2,
                accent: "bg-emerald-50 text-emerald-700",
              },
              {
                label: "Community Supports",
                value: statsLoading ? "—" : stats?.totalSupport ?? 0,
                sub: "Verified citizen votes",
                icon: ThumbsUp,
                accent: "bg-teal-50 text-teal-700",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="civic-card p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {item.label}
                    </span>
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.accent}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-3 font-display text-3xl font-extrabold text-navy-900">
                    {item.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{item.sub}</p>
                </div>
              );
            })}
          </div>
        )}

        {/* Resolved & In-Progress Visual Demo Showcase */}
        {includeDemo && (
          <div className="mt-10">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="font-display text-lg font-extrabold text-navy-900">
                  Resolved &amp; In-Progress Issue Showcase
                </h3>
                <p className="text-xs text-slate-500">
                  Labeled sample records illustrating photo evidence, active repairs,
                  and verified municipal resolutions.
                </p>
              </div>
              <Link
                to="/map"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                View all pins on Map
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {DEMO_REPORTS.map((item) => (
                <Link
                  key={item.reportId}
                  to={`/reports/${item.reportId}`}
                  className="group civic-card flex flex-col overflow-hidden transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-elevated"
                >
                  <div className="relative h-40 w-full overflow-hidden bg-slate-100">
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
                      <StatusBadge status={item.status} />
                      <DemoBadge />
                    </div>
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <CategoryBadge category={item.category} className="self-start" />
                    <h4 className="mt-2.5 text-sm font-bold text-navy-900 line-clamp-2 group-hover:text-teal-700">
                      {item.title}
                    </h4>
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-500 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                      <span className="truncate">{item.address}</span>
                    </p>
                    <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-3 mt-3 text-xs">
                      <span className="inline-flex items-center gap-1 font-semibold text-slate-700">
                        <ThumbsUp className="h-3.5 w-3.5 text-teal-600" />
                        {item.supportCount}
                      </span>
                      <span className="font-semibold text-teal-700">
                        Inspect Timeline →
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Problem Categories */}
      <section
        id="categories"
        className="border-y border-slate-200/80 bg-white py-16"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Issue Coverage
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              What You Can Report on CivicPulse
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Structured categories help city departments route reports quickly
              and weight safety risks accurately.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PROBLEM_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.name}
                  to={`/explore?category=${encodeURIComponent(cat.name)}`}
                  className="group rounded-2xl border border-slate-200 bg-slate-50/50 p-5 transition-all hover:border-teal-400 hover:bg-white hover:shadow-card"
                >
                  <div
                    className={`flex h-11 w-11 items-center justify-center rounded-xl ${cat.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 flex items-center justify-between text-base font-bold text-navy-900">
                    <span>{cat.name}</span>
                    <ArrowRight className="h-4 w-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-600" />
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {cat.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* How CivicPulse Works */}
      <section
        id="how-it-works"
        className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8"
      >
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
            End-to-End Civic Workflow
          </p>
          <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
            How CivicPulse Works
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="civic-card p-6 relative">
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="font-display text-3xl font-extrabold text-slate-200">
                    {item.step}
                  </span>
                </div>
                <h3 className="mt-5 text-lg font-bold text-navy-900">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feature Explanations */}
      <section className="border-t border-slate-200/80 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-700">
              Built for Accountability
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold text-navy-900 sm:text-3xl">
              Transparent Technology Behind Every Report
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
            {PLATFORM_FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="flex gap-4 rounded-2xl border border-slate-200/90 p-6"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-teal-300">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-navy-900">
                      {feat.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {feat.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* CTA Banner */}
          <div className="mt-12 flex flex-col items-start justify-between gap-6 rounded-2xl bg-navy-900 p-8 text-white sm:flex-row sm:items-center">
            <div>
              <h3 className="font-display text-2xl font-extrabold">
                Spot an issue in your neighborhood?
              </h3>
              <p className="mt-1.5 text-sm text-slate-300">
                Create a free citizen account to submit geotagged reports and
                support community priorities.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/report"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-500 px-5 py-3 text-sm font-bold text-navy-950 transition hover:bg-teal-400"
              >
                Report an Issue
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/map"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                View Issue Map
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      </main>
      <footer className="bg-navy-950 text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <BrandLogo theme="light" to="/" showTagline />
          <div className="flex flex-wrap items-center gap-6 text-sm">
            <Link to="/explore" className="hover:text-white">
              Explore Issues
            </Link>
            <Link to="/map" className="hover:text-white">
              Interactive Map
            </Link>
            <Link to="/report" className="hover:text-white">
              Report an Issue
            </Link>
            <Link to="/login" className="hover:text-white">
              Sign In
            </Link>
          </div>
          <p className="text-xs text-slate-500">
            © {new Date().getFullYear()} CivicPulse. Built with Firebase &
            OpenStreetMap.
          </p>
        </div>
      </footer>
    </div>
  );
}
