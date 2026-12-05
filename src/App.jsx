import { BrowserRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ToastProvider } from "./context/ToastContext.jsx";
import { AppLayout } from "./components/layout/AppLayout.jsx";
import { ProtectedRoute } from "./components/auth/ProtectedRoute.jsx";

import { LandingPage } from "./pages/LandingPage.jsx";
import { LoginPage } from "./pages/LoginPage.jsx";
import { RegisterPage } from "./pages/RegisterPage.jsx";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage.jsx";
import { CitizenDashboardPage } from "./pages/CitizenDashboardPage.jsx";
import { ReportIssuePage } from "./pages/ReportIssuePage.jsx";
import { ExploreIssuesPage } from "./pages/ExploreIssuesPage.jsx";
import { MapPage } from "./pages/MapPage.jsx";
import { ReportDetailsPage } from "./pages/ReportDetailsPage.jsx";
import { ProfilePage } from "./pages/ProfilePage.jsx";
import { AdminDashboardPage } from "./pages/AdminDashboardPage.jsx";
import { NotFoundPage } from "./pages/NotFoundPage.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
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
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
