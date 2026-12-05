import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import L from "leaflet";
import { ArrowRight, MapPin, ThumbsUp } from "lucide-react";
import {
  DEFAULT_VIEWPORT_CENTER,
  DEFAULT_VIEWPORT_ZOOM,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  createReportPinIcon,
  createUserLocationIcon,
} from "./LeafletSetup.js";
import { isValidCoordinates } from "../../utils/formatters.js";
import { evaluateSmartPriority } from "../../services/priorityEngine.js";
import { DemoBadge, PriorityBadge, StatusBadge } from "../common/Badges.jsx";

function FitReportsBounds({ reports, userLocation }) {
  const map = useMap();

  useEffect(() => {
    if (userLocation && isValidCoordinates(userLocation[0], userLocation[1])) {
      map.flyTo(userLocation, 14, { duration: 0.8 });
      return;
    }

    const validPoints = reports
      .filter((r) => isValidCoordinates(r.latitude, r.longitude))
      .map((r) => [r.latitude, r.longitude]);

    if (validPoints.length === 1) {
      map.setView(validPoints[0], 14);
    } else if (validPoints.length > 1) {
      const bounds = L.latLngBounds(validPoints);
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
    }
  }, [map, reports, userLocation]);

  return null;
}

export function IssuesMapView({
  reports = [],
  allReportsContext = [],
  colorBy = "status",
  userLocation = null,
  heightClass = "h-[540px]",
}) {
  const [tileError, setTileError] = useState(false);

  const validReports = useMemo(
    () => reports.filter((r) => isValidCoordinates(r.latitude, r.longitude)),
    [reports]
  );

  const userIcon = useMemo(() => createUserLocationIcon(), []);

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-card">
      <div className={`w-full ${heightClass}`}>
        <MapContainer
          center={DEFAULT_VIEWPORT_CENTER}
          zoom={DEFAULT_VIEWPORT_ZOOM}
          scrollWheelZoom
          className="h-full w-full"
        >
          <TileLayer
            url={OSM_TILE_URL}
            attribution={OSM_ATTRIBUTION}
            eventHandlers={{
              tileerror: () => setTileError(true),
              load: () => setTileError(false),
            }}
          />

          <FitReportsBounds reports={validReports} userLocation={userLocation} />

          {userLocation && isValidCoordinates(userLocation[0], userLocation[1]) && (
            <Marker position={userLocation} icon={userIcon}>
              <Popup>
                <div className="p-3 text-xs font-semibold text-navy-900">
                  Your Current Location
                </div>
              </Popup>
            </Marker>
          )}

          {validReports.map((report) => {
            const reportId = report.reportId || report.id;
            const icon = createReportPinIcon({
              status: report.status,
              category: report.category,
              colorBy,
            });
            const priority = evaluateSmartPriority(
              report,
              allReportsContext.length ? allReportsContext : reports
            );

            return (
              <Marker
                key={reportId}
                position={[report.latitude, report.longitude]}
                icon={icon}
              >
                <Popup>
                  <div className="overflow-hidden">
                    {report.imageUrl && (
                      <img
                        src={report.imageUrl}
                        alt={report.title}
                        className="h-28 w-full object-cover"
                      />
                    )}
                    <div className="p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge status={report.status} />
                        {report.isDemo && <DemoBadge />}
                        <PriorityBadge
                          category={priority.category}
                          score={priority.score}
                        />
                      </div>
                      <h4 className="text-sm font-bold text-navy-900 leading-snug line-clamp-2">
                        {report.title}
                      </h4>
                      <p className="flex items-start gap-1 text-[11px] text-slate-500">
                        <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-teal-600" />
                        <span className="line-clamp-2">{report.address}</span>
                      </p>
                      <div className="flex items-center justify-between border-t border-slate-100 pt-2">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                          <ThumbsUp className="h-3.5 w-3.5 text-teal-600" />
                          {report.supportCount ?? 0}
                        </span>
                        <Link
                          to={`/reports/${reportId}`}
                          className="inline-flex items-center gap-1 text-xs font-bold text-teal-700 hover:text-teal-800"
                        >
                          View Details
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>

      {tileError && (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
          OpenStreetMap tiles could not load cleanly. Check your internet
          connection and refresh.
        </div>
      )}
    </div>
  );
}
