import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { mapAuthError } from "../services/firebase/index.js";
import { BrandLogo } from "../components/layout/BrandLogo.jsx";

export function ForgotPasswordPage() {
  const { resetPassword } = useAuth();
  const toast = useToast();

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMessage("");
    if (!email.trim()) {
      setErrorMessage("Please enter your account email address.");
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(email.trim());
      setSent(true);
      toast.success(
        "Password reset instructions have been sent if an account exists for that email.",
        "Reset email sent"
      );
    } catch (error) {
      const mapped = mapAuthError(error);
      setErrorMessage(mapped.message);
      toast.error(mapped.message, "Reset failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F7FA] px-4 py-12">
      <div className="mb-8">
        <BrandLogo theme="dark" to="/" size="lg" />
      </div>

      <div className="civic-card w-full max-w-md p-8">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>

        <h1 className="mt-4 font-display text-2xl font-extrabold text-navy-900">
          Reset Your Password
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          Enter the email linked to your CivicPulse account and we&apos;ll send
          a secure password reset link via Firebase Authentication.
        </p>

        {sent ? (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-center">
            <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
            <p className="mt-3 text-sm font-bold text-emerald-950">
              Check your inbox
            </p>
            <p className="mt-1 text-xs leading-relaxed text-emerald-800">
              A reset link was sent to <strong>{email}</strong>. Follow the link
              to choose a new password, then sign in again.
            </p>
            <Link to="/login" className="civic-btn-primary mt-5 w-full">
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
              >
                {errorMessage}
              </div>
            )}

            <div>
              <label htmlFor="reset-email" className="civic-label">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reset-email"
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

            <button
              type="submit"
              disabled={submitting}
              className="civic-btn-primary w-full py-3"
            >
              {submitting ? "Sending reset link..." : "Send Reset Link"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
