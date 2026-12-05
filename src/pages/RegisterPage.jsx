import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, EyeOff, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { mapAuthError } from "../services/firebase/index.js";
import { BrandLogo } from "../components/layout/BrandLogo.jsx";

export function RegisterPage() {
  const { isAuthenticated, isAdmin, register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  if (isAuthenticated && !submitting) {
    return <Navigate to={isAdmin ? "/admin" : "/dashboard"} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage("");

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setErrorMessage("Please enter your full name (at least 2 characters).");
      return;
    }
    if (!email.trim()) {
      setErrorMessage("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: trimmedName,
        email: email.trim(),
        password,
      });
      toast.success(
        "Your citizen account has been created!",
        "Welcome to CivicPulse"
      );
      navigate("/dashboard", { replace: true });
    } catch (error) {
      const mapped = mapAuthError(error);
      setErrorMessage(mapped.message);
      toast.error(mapped.message, "Registration failed");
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
              "radial-gradient(circle at 70% 25%, rgba(6, 182, 212, 0.4), transparent 50%)",
          }}
        />
        <div className="relative z-10">
          <BrandLogo theme="light" to="/" size="lg" />
        </div>

        <div className="relative z-10 max-w-md space-y-5">
          <h1 className="font-display text-4xl font-extrabold leading-tight">
            Help Build a Safer,{" "}
            <span className="text-teal-400">Cleaner City.</span>
          </h1>
          <p className="text-sm leading-relaxed text-slate-300">
            Join neighbors on CivicPulse to log local issues with exact map
            locations, upvote high-impact problems, and receive real resolution
            updates.
          </p>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-xs text-slate-300 flex items-start gap-3">
            <ShieldCheck className="h-5 w-5 shrink-0 text-teal-400 mt-0.5" />
            <span>
              All public registrations create verified{" "}
              <strong className="text-white">Citizen</strong> accounts.
              Administrator access is provisioned exclusively through a trusted
              administrative process.
            </span>
          </div>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Report. Prioritize. Resolve.
        </p>
      </div>

      {/* Right Form Panel */}
      <div className="flex flex-col justify-center px-6 py-12 sm:px-12 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <BrandLogo theme="dark" to="/" />
          </div>

          <h2 className="font-display text-3xl font-extrabold text-navy-900">
            Create Citizen Account
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            Register in seconds to start reporting and supporting issues.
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
              <label htmlFor="reg-name" className="civic-label">
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Rahul Sharma"
                  className="civic-input pl-10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="civic-label">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-email"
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
              <label htmlFor="reg-password" className="civic-label">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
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

            <div>
              <label htmlFor="reg-confirm" className="civic-label">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="civic-input pl-10"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="civic-btn-primary w-full py-3 mt-2"
            >
              {submitting ? "Creating account..." : "Create Account"}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600">
            Already have an account?{" "}
            <Link
              to="/login"
              className="font-semibold text-teal-700 hover:text-teal-800"
            >
              Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
