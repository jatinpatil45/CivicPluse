import { useMemo } from "react";
import { MapContainer, Marker, TileLayer } from "react-leaflet";
import {
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  createReportPinIcon,
} from "./LeafletSetup.js";
import { isValidCoordinates } from "../../utils/formatters.js";

export function ReportMiniMap({ latitude, longitude, status, category }) {
  const icon = useMemo(
    () => createReportPinIcon({ status, category, colorBy: "status" }),
    [status, category]
  );

  if (!isValidCoordinates(latitude, longitude)) {
    return (
      <div className="flex h-48 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
        Valid geographic coordinates were not provided for this report.
      </div>
    );
  }

  return (
    <div className="h-56 overflow-hidden rounded-2xl border border-slate-200">
      <MapContainer
        center={[latitude, longitude]}
        zoom={15}
        scrollWheelZoom={false}
        className="h-full w-full"
      >
        <TileLayer url={OSM_TILE_URL} attribution={OSM_ATTRIBUTION} />
        <Marker position={[latitude, longitude]} icon={icon} />
      </MapContainer>
    </div>
  );
}
