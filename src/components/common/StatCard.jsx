export function StatCard({
  label,
  value,
  sublabel,
  icon: Icon,
  accent = "teal",
  variant = "light",
}) {
  const accentMap = {
    teal:
      variant === "dark"
        ? "bg-teal-500/20 text-teal-300"
        : "bg-teal-50 text-teal-700",
    amber:
      variant === "dark"
        ? "bg-amber-500/20 text-amber-300"
        : "bg-amber-50 text-amber-700",
    cyan:
      variant === "dark"
        ? "bg-cyan-500/20 text-cyan-300"
        : "bg-cyan-50 text-cyan-700",
    emerald:
      variant === "dark"
        ? "bg-emerald-500/20 text-emerald-300"
        : "bg-emerald-50 text-emerald-700",
    indigo:
      variant === "dark"
        ? "bg-indigo-500/20 text-indigo-300"
        : "bg-indigo-50 text-indigo-700",
    rose:
      variant === "dark"
        ? "bg-rose-500/20 text-rose-300"
        : "bg-rose-50 text-rose-700",
  };

  if (variant === "dark") {
    return (
      <div className="rounded-2xl border border-white/10 bg-navy-800/80 p-4 backdrop-blur-sm transition hover:border-teal-400/40">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              accentMap[accent] || accentMap.teal
            }`}
          >
            {Icon && <Icon className="h-5 w-5" />}
          </span>
          {sublabel && (
            <span className="text-[11px] font-medium text-slate-300">
              {sublabel}
            </span>
          )}
        </div>
        <p className="mt-3 font-display text-2xl font-extrabold text-white">
          {value}
        </p>
        <p className="mt-0.5 text-xs font-medium text-slate-300">{label}</p>
      </div>
    );
  }

  return (
    <div className="civic-card p-5 transition-all hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <p className="mt-2 font-display text-3xl font-extrabold text-navy-900">
            {value}
          </p>
          {sublabel && (
            <p className="mt-1 text-xs text-slate-500">{sublabel}</p>
          )}
        </div>
        {Icon && (
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
              accentMap[accent] || accentMap.teal
            }`}
          >
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
