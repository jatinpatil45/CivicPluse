import L from "leaflet";
import "leaflet/dist/leaflet.css";

export const STATUS_MARKER_COLORS = Object.freeze({
  Pending: "#d97706",
  "Under Review": "#4f46e5",
  "In Progress": "#0891b2",
  Resolved: "#059669",
  Rejected: "#64748b",
});

export const CATEGORY_MARKER_COLORS = Object.freeze({
  Roads: "#334155",
  Garbage: "#65a30d",
  Streetlights: "#d97706",
  "Water Leakage": "#0284c7",
  Drainage: "#0d9488",
  "Public Safety": "#e11d48",
  Other: "#64748b",
});

const CATEGORY_GLYPH = Object.freeze({
  Roads: "R",
  Garbage: "G",
  Streetlights: "L",
  "Water Leakage": "W",
  Drainage: "D",
  "Public Safety": "!",
  Other: "•",
});

/**
 * Generates crisp inline SVG pin markers so Leaflet icons never break in Vite builds
 * and visually differentiate issue status & category.
 */
export function createReportPinIcon({ status = "Pending", category = "Other", colorBy = "status" } = {}) {
  const fill =
    colorBy === "category"
      ? CATEGORY_MARKER_COLORS[category] || "#0d9488"
      : STATUS_MARKER_COLORS[status] || "#d97706";
  const glyph = CATEGORY_GLYPH[category] || "•";

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="34" height="44" viewBox="0 0 34 44">
      <defs>
        <filter id="pinShadow" x="-20%" y="-10%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#0B1E36" flood-opacity="0.32"/>
        </filter>
      </defs>
      <path d="M17 2C8.72 2 2 8.72 2 17c0 10.7 13.42 23.16 14.37 24.02a.95.95 0 0 0 1.26 0C18.58 40.16 32 27.7 32 17 32 8.72 25.28 2 17 2Z"
            fill="${fill}" stroke="#ffffff" stroke-width="2.2" filter="url(#pinShadow)"/>
      <circle cx="17" cy="16.5" r="7.5" fill="#ffffff" fill-opacity="0.95"/>
      <text x="17" y="20.5" text-anchor="middle" font-family="Inter, sans-serif" font-size="11" font-weight="800" fill="${fill}">${glyph}</text>
    </svg>
  `;

  return L.divIcon({
    html: svg,
    className: "civicpulse-map-pin",
    iconSize: [34, 44],
    iconAnchor: [17, 43],
    popupAnchor: [0, -38],
  });
}

export function createSelectedLocationIcon() {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="38" height="48" viewBox="0 0 38 48">
      <path d="M19 2C9.61 2 2 9.61 2 19c0 11.9 15.26 25.7 16.31 26.64a1.05 1.05 0 0 0 1.38 0C20.74 44.7 36 30.9 36 19 36 9.61 28.39 2 19 2Z"
            fill="#0d9488" stroke="#ffffff" stroke-width="2.5"/>
      <circle cx="19" cy="18.5" r="6.5" fill="#ffffff"/>
    </svg>
  `;

  return L.divIcon({
    html: svg,
    className: "civicpulse-selected-pin",
    iconSize: [38, 48],
    iconAnchor: [19, 47],
  });
}

export function createUserLocationIcon() {
  return L.divIcon({
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:#0284c7;border:3px solid #ffffff;box-shadow:0 0 0 6px rgba(2,132,199,0.22);"></div>`,
    className: "civicpulse-user-dot",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

export const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Neutral viewport center used ONLY when no marker coordinates exist yet (never saved as a report location).
export const DEFAULT_VIEWPORT_CENTER = [20.5937, 78.9629];
export const DEFAULT_VIEWPORT_ZOOM = 5;
