import { Link } from "react-router-dom";

export function BrandLogo({
  theme = "light",
  to = "/",
  size = "md",
  showTagline = false,
}) {
  const iconSize = size === "lg" ? "h-10 w-10" : size === "sm" ? "h-7 w-7" : "h-8 w-8";
  const textSize =
    size === "lg" ? "text-2xl" : size === "sm" ? "text-base" : "text-xl";

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`${iconSize} relative flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-teal-400 to-cyan-500 text-navy-950 shadow-sm`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className="h-5 w-5"
          aria-hidden="true"
        >
          <path
            d="M12 2.5C7.86 2.5 4.5 5.86 4.5 10c0 5.04 6.13 10.74 7.06 11.57a.67.67 0 0 0 .88 0C13.37 20.74 19.5 15.04 19.5 10c0-4.14-3.36-7.5-7.5-7.5Z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.9"
          />
          <path
            d="M7.5 10.2h2.1l1.2-2.6 2.1 4.9 1.3-2.3h2.3"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display font-extrabold tracking-tight ${textSize} ${
            theme === "light" ? "text-white" : "text-navy-900"
          }`}
        >
          Civic<span className="text-teal-400">Pulse</span>
        </span>
        {showTagline && (
          <span
            className={`mt-1 text-[11px] font-medium tracking-wide ${
              theme === "light" ? "text-slate-300" : "text-slate-500"
            }`}
          >
            Report. Prioritize. Resolve.
          </span>
        )}
      </span>
    </span>
  );

  if (!to) return content;

  return (
    <Link to={to} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
