import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { mapAuthError } from "../services/firebase/index.js";
import { BrandLogo } from "../components/layout/BrandLogo.jsx";

export function LoginPage() {
  const { isAuthenticated, isAdmin, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (isAuthenticated && !submitting) {
    const dest = location.state?.from || (isAdmin ? "/admin" : "/dashboard");
    return <Navigate to={dest} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage("");

    if (!email.trim() || !password) {
      setErrorMessage("Please enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await login({ email: email.trim(), password });
      toast.success(
        `Welcome back, ${result.profile?.name || result.user.displayName || "Citizen"}!`,
        "Signed in"
      );
      const target =
        location.state?.from || (result.isAdmin ? "/admin" : "/dashboard");
      navigate(target, { replace: true });
    } catch (error) {
      const mapped = mapAuthError(error);
      setErrorMessage(mapped.message);
      toast.error(mapped.message, "Sign-in failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left Brand Panel */}
      <div className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-navy-950 p-12 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-30"
          style={{
            backgroundImage:
              "radial-gradient(circle at 30% 35%, rgba(20, 184, 166, 0.45), transparent 50%)",
          }}
        />
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-0 right-0 h-48 w-full text-navy-900"
          preserveAspectRatio="none"
          viewBox="0 0 800 200"
          fill="currentColor"
        >
          <path d="M0,200 L0,130 L55,130 L55,85 L110,85 L110,120 L165,120 L165,55 L230,55 L230,115 L290,115 L290,75 L360,75 L360,135 L420,135 L420,40 L485,40 L485,110 L555,110 L555,70 L620,70 L620,125 L700,125 L700,85 L800,85 L800,200 Z" />
        </svg>

        <div className="relative z-10">
          <BrandLogo theme="light" to="/" size="lg" />
        </div>

        <div className="relative z-10 max-w-md">
          <h1 className="font-display text-4xl font-extrabold leading-tight">
            Report. Prioritize.{" "}
            <span className="text-teal-400">Resolve.</span>
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Sign in to submit geolocated civic issues, support neighborhood
            priorities, and track verified updates from city administrators.
          </p>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Secured by Firebase Authentication & Cloud Firestore Security Rules.
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo theme="dark" to="/" />
          </div>

          <h2 className="font-display text-3xl font-extrabold text-navy-900">
            Welcome Back
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Sign in to your CivicPulse account to continue.
          </p>

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="civic-label">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="civic-input pl-10"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="login-password"
                  className="text-xs font-semibold uppercase tracking-wide text-slate-600"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="civic-input pl-10 pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="civic-btn-primary w-full py-3 mt-2"
            >
              {submitting ? "Signing in..." : "Sign In"}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Don&apos;t have an account?{" "}
            <Link
              to="/register"
              className="font-semibold text-teal-700 hover:text-teal-800"
            >
              Sign Up
            </Link>
          </p>

          <div className="mt-8 border-t border-slate-100 pt-5 text-center">
            <Link
              to="/explore"
              className="text-xs font-medium text-slate-500 hover:text-slate-800"
            >
              Continue browsing public reports without signing in →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
