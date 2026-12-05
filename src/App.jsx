import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { AppLayout } from "./components/layout/AppLayout.jsx";
import { ProtectedRoute } from "./components/auth/ProtectedRoute.jsx";
import {
  firebaseInitError,
  isFirebaseConfigured,
  missingFirebaseEnvKeys,
} from "./services/firebase/firebase.js";

// LandingPage stays eager for instant First Contentful Paint; heavier routes
// (Leaflet maps, Recharts analytics, dashboards) are code-split on demand.
import { LandingPage } from "./pages/LandingPage.jsx";

const LoginPage = lazy(() =>
  import("./pages/LoginPage.jsx").then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import("./pages/RegisterPage.jsx").then((m) => ({ default: m.RegisterPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/ForgotPasswordPage.jsx").then((m) => ({
    default: m.ForgotPasswordPage,
  }))
);
const CitizenDashboardPage = lazy(() =>
  import("./pages/CitizenDashboardPage.jsx").then((m) => ({
    default: m.CitizenDashboardPage,
  }))
);
const ReportIssuePage = lazy(() =>
  import("./pages/ReportIssuePage.jsx").then((m) => ({
    default: m.ReportIssuePage,
  }))
);
const ExploreIssuesPage = lazy(() =>
  import("./pages/ExploreIssuesPage.jsx").then((m) => ({
    default: m.ExploreIssuesPage,
  }))
);
const MapPage = lazy(() =>
  import("./pages/MapPage.jsx").then((m) => ({ default: m.MapPage }))
);
const ReportDetailsPage = lazy(() =>
  import("./pages/ReportDetailsPage.jsx").then((m) => ({
    default: m.ReportDetailsPage,
  }))
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage.jsx").then((m) => ({ default: m.ProfilePage }))
);
const AdminDashboardPage = lazy(() =>
  import("./pages/AdminDashboardPage.jsx").then((m) => ({
    default: m.AdminDashboardPage,
  }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage.jsx").then((m) => ({ default: m.NotFoundPage }))
);

function RouteLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[55vh] items-center justify-center"
    >
      <div className="flex flex-col items-center gap-3">
        <div
          aria-hidden="true"
          className="h-9 w-9 animate-spin rounded-full border-4 border-slate-200 border-t-teal-600"
        />
        <p className="text-sm font-medium text-slate-500">Loading view...</p>
      </div>
    </div>
  );
}

export default function App() {
  if (!isFirebaseConfigured) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA] px-4 py-12">
        <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-elevated">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold text-navy-900">
                Firebase Environment Variables Required
              </h1>
              <p className="text-xs text-slate-500">
                CivicPulse is built cleanly, but Firebase configuration was not
                present during the build.
              </p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Add the following environment variables in{" "}
            <strong>Vercel → Project Settings → Environment Variables</strong>{" "}
            (or your local <code>.env</code> file), then trigger a fresh{" "}
            <strong>Redeploy</strong>:
          </p>

          <ul className="mt-4 space-y-1.5 rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800">
            {missingFirebaseEnvKeys.map((key) => (
              <li key={key}>{key}</li>
            ))}
          </ul>

          {firebaseInitError && (
            <p className="mt-4 text-xs text-slate-500">{firebaseInitError}</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Standalone Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />

              {/* App Shell Routes (Dark Navy Sidebar + Light Dashboard) */}
              <Route element={<AppLayout />}>
                {/* Publicly Browsable Civic Views */}
                <Route path="/explore" element={<ExploreIssuesPage />} />
                <Route path="/map" element={<MapPage />} />
                <Route path="/reports/:reportId" element={<ReportDetailsPage />} />

                {/* Authenticated Citizen Routes */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute>
                      <CitizenDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/report"
                  element={
                    <ProtectedRoute>
                      <ReportIssuePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />

                {/* Trusted Admin-Only Route */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute requireAdmin>
                      <AdminDashboardPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
