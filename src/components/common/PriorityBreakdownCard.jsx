import { Gauge, Info } from "lucide-react";
import { PriorityBadge } from "./Badges.jsx";

const RING_COLOR = {
  Critical: "#e11d48",
  High: "#ea580c",
  Medium: "#d97706",
  Low: "#0d9488",
};

const BAR_COLOR = {
  safetyRisk: "bg-rose-500",
  urgency: "bg-orange-500",
  communityImpact: "bg-cyan-500",
  reportFrequency: "bg-teal-600",
};

export function PriorityBreakdownCard({
  evaluation,
  storedScore,
  compact = false,
  dark = false,
}) {
  if (!evaluation) return null;

  const { score, category, factors, summary } = evaluation;
  const strokeColor = RING_COLOR[category] || RING_COLOR.Medium;
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;

  return (
    <div
      className={
        dark
          ? "rounded-2xl border border-white/10 bg-navy-900 p-5 text-white shadow-card"
          : "civic-card p-5"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Gauge
            className={`h-4 w-4 ${dark ? "text-teal-400" : "text-teal-600"}`}
          />
          <h3
            className={`text-sm font-bold ${
              dark ? "text-white" : "text-slate-900"
            }`}
          >
            Smart Priority Score
          </h3>
        </div>
        <PriorityBadge category={category} />
      </div>

      <div className="mt-4 flex items-center gap-5">
        <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
          <svg className="h-24 w-24 -rotate-90" viewBox="0 0 88 88" aria-hidden="true">
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke={dark ? "rgba(255,255,255,0.12)" : "#e2e8f0"}
              strokeWidth="8"
            />
            <circle
              cx="44"
              cy="44"
              r={radius}
              fill="none"
              stroke={strokeColor}
              strokeWidth="8"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span
              className={`font-display text-2xl font-extrabold leading-none ${
                dark ? "text-white" : "text-navy-900"
              }`}
            >
              {score}
            </span>
            <span
              className={`mt-0.5 text-[10px] font-semibold ${
                dark ? "text-slate-400" : "text-slate-500"
              }`}
            >
              / 100
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-xs font-semibold ${
              dark ? "text-teal-300" : "text-slate-800"
            }`}
          >
            {summary}
          </p>
          <p
            className={`mt-1 text-[11px] leading-relaxed ${
              dark ? "text-slate-300" : "text-slate-500"
            }`}
          >
            Deterministic rule-based scoring engine (Safety 40 + Urgency 25 +
            Community Impact 20 + Frequency 15). Not an AI model.
          </p>
          {typeof storedScore === "number" && storedScore !== score && (
            <p
              className={`mt-1.5 text-[11px] font-medium ${
                dark ? "text-cyan-300" : "text-teal-700"
              }`}
            >
              Firestore triage baseline: {storedScore}
            </p>
          )}
        </div>
      </div>

      {!compact && (
        <div className="mt-5 space-y-3 border-t border-slate-200/20 pt-4">
          {factors.map((factor) => {
            const pct = Math.round((factor.points / factor.maxPoints) * 100);
            return (
              <div key={factor.key}>
                <div className="flex items-center justify-between text-xs">
                  <span
                    className={`font-semibold ${
                      dark ? "text-slate-200" : "text-slate-700"
                    }`}
                  >
                    {factor.label}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      dark ? "text-white" : "text-slate-900"
                    }`}
                  >
                    {factor.points} / {factor.maxPoints}
                  </span>
                </div>
                <div
                  className={`mt-1.5 h-2 w-full overflow-hidden rounded-full ${
                    dark ? "bg-white/10" : "bg-slate-100"
                  }`}
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      BAR_COLOR[factor.key] || "bg-teal-500"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p
                  className={`mt-1 text-[11px] ${
                    dark ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  {factor.explanation}
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div
        className={`mt-4 flex items-center gap-1.5 text-[11px] ${
          dark ? "text-slate-400" : "text-slate-500"
        }`}
      >
        <Info className="h-3.5 w-3.5 shrink-0" />
        <span>
          Critical 80–100 · High 60–79 · Medium 35–59 · Low 0–34
        </span>
      </div>
    </div>
  );
}
