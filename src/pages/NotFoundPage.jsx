import { Link } from "react-router-dom";
import { ArrowLeft, Compass } from "lucide-react";

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-teal-300">
        <Compass className="h-7 w-7" />
      </div>
      <h1 className="mt-5 font-display text-3xl font-extrabold text-navy-900">
        Page Not Found
      </h1>
      <p className="mt-2 max-w-md text-sm text-slate-500">
        The CivicPulse route you requested doesn&apos;t exist or may have moved.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to="/" className="civic-btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Home
        </Link>
        <Link to="/explore" className="civic-btn-primary">
          Explore Issues
        </Link>
      </div>
    </div>
  );
}
