import {
  AlertTriangle,
  Construction,
  Droplets,
  HelpCircle,
  Lamp,
  Shield,
  ShieldCheck,
  Trash2,
  Waves,
} from "lucide-react";

const STATUS_STYLE = {
  Pending: "bg-amber-50 text-amber-700 border-amber-200",
  "Under Review": "bg-indigo-50 text-indigo-700 border-indigo-200",
  "In Progress": "bg-cyan-50 text-cyan-800 border-cyan-200",
  Resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  Rejected: "bg-slate-100 text-slate-600 border-slate-200",
};

const STATUS_DOT = {
  Pending: "bg-amber-500",
  "Under Review": "bg-indigo-500",
  "In Progress": "bg-cyan-500",
  Resolved: "bg-emerald-500",
  Rejected: "bg-slate-400",
};

const PRIORITY_STYLE = {
  Critical: "bg-rose-50 text-rose-700 border-rose-200",
  High: "bg-orange-50 text-orange-700 border-orange-200",
  Medium: "bg-amber-50 text-amber-700 border-amber-200",
  Low: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const CATEGORY_META = {
  Roads: { icon: Construction, tone: "bg-slate-100 text-slate-700 border-slate-200" },
  Garbage: { icon: Trash2, tone: "bg-lime-50 text-lime-800 border-lime-200" },
  Streetlights: { icon: Lamp, tone: "bg-amber-50 text-amber-800 border-amber-200" },
  "Water Leakage": { icon: Droplets, tone: "bg-sky-50 text-sky-800 border-sky-200" },
  Drainage: { icon: Waves, tone: "bg-teal-50 text-teal-800 border-teal-200" },
  "Public Safety": { icon: Shield, tone: "bg-rose-50 text-rose-800 border-rose-200" },
  Other: { icon: HelpCircle, tone: "bg-slate-100 text-slate-700 border-slate-200" },
};

export function StatusBadge({ status = "Pending", className = "" }) {
  const style = STATUS_STYLE[status] || STATUS_STYLE.Pending;
  const dot = STATUS_DOT[status] || STATUS_DOT.Pending;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {status}
    </span>
  );
}

export function PriorityBadge({ category = "Medium", score, className = "" }) {
  const style = PRIORITY_STYLE[category] || PRIORITY_STYLE.Medium;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style} ${className}`}
    >
      {(category === "Critical" || category === "High") && (
        <AlertTriangle className="h-3 w-3" />
      )}
      <span>{category}</span>
      {typeof score === "number" && (
        <span className="ml-0.5 opacity-80">({Math.round(score)})</span>
      )}
    </span>
  );
}

export function CategoryBadge({ category = "Other", className = "" }) {
  const meta = CATEGORY_META[category] || CATEGORY_META.Other;
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-0.5 text-xs font-medium ${meta.tone} ${className}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{category}</span>
    </span>
  );
}

export function RoleBadge({ role = "citizen" }) {
  const isAdmin = role === "admin";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
        isAdmin
          ? "bg-navy-900 text-cyan-300 border border-navy-700"
          : "bg-teal-50 text-teal-700 border border-teal-200"
      }`}
    >
      {isAdmin && <ShieldCheck className="h-3.5 w-3.5" />}
      {isAdmin ? "Administrator" : "Citizen"}
    </span>
  );
}

export function DemoBadge({ className = "" }) {
  return (
    <span
      title="Sample demonstration record (separate from live user submissions)"
      className={`inline-flex items-center rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ${className}`}
    >
      Demo Data
    </span>
  );
}

export function getCategoryIcon(category) {
  return (CATEGORY_META[category] || CATEGORY_META.Other).icon;
}

export function CategoryIcon({ category = "Other", className = "h-5 w-5" }) {
  const Icon = (CATEGORY_META[category] || CATEGORY_META.Other).icon;
  return <Icon className={className} aria-hidden="true" />;
}
