import { Component } from "react";
import { AlertTriangle, Home, RefreshCw } from "lucide-react";

/**
 * Top-level React ErrorBoundary preventing blank-screen crashes in production.
 */
export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || "An unexpected rendering error occurred.",
    };
  }

  componentDidCatch(error, info) {
    // Log cleanly for diagnostics without exposing secrets.
    console.error("[CivicPulse ErrorBoundary]", error, info?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F4F7FA] px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-elevated">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-display text-xl font-extrabold text-navy-900">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              CivicPulse encountered an unexpected error while rendering this
              page. Your Firebase data is safe.
            </p>
            {this.state.errorMessage && (
              <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 font-mono text-xs text-slate-500 break-words">
                {this.state.errorMessage}
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReload}
                className="civic-btn-primary"
              >
                <RefreshCw className="h-4 w-4" />
                Reload Page
              </button>
              <a href="/" className="civic-btn-secondary">
                <Home className="h-4 w-4" />
                Go Home
              </a>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
