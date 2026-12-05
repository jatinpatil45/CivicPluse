import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapContainer,
  Marker,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import { LocateFixed, MapPin, Search } from "lucide-react";
import {
  DEFAULT_VIEWPORT_CENTER,
  DEFAULT_VIEWPORT_ZOOM,
  OSM_ATTRIBUTION,
  OSM_TILE_URL,
  createSelectedLocationIcon,
} from "./LeafletSetup.js";
import { formatCoordinates, isValidCoordinates } from "../../utils/formatters.js";

function MapClickHandler({ onSelect }) {
  useMapEvents({
    click(e) {
      onSelect(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

function RecenterMap({ position, zoom }) {
  const map = useMap();
  useEffect(() => {
    if (position && isValidCoordinates(position[0], position[1])) {
      const targetZoom = Math.max(map.getZoom(), zoom || 15);
      map.flyTo(position, targetZoom, { duration: 0.6 });
    }
  }, [map, position, zoom]);
  return null;
}

export function LocationPickerMap({
  latitude,
  longitude,
  onLocationChange,
  onAddressSuggestion,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [mapNotice, setMapNotice] = useState("");
  const [tileError, setTileError] = useState(false);
  const reverseAbortRef = useRef(null);

  const selectedIcon = useMemo(() => createSelectedLocationIcon(), []);
  const hasSelection = isValidCoordinates(latitude, longitude);
  const selectedPosition = hasSelection ? [latitude, longitude] : null;

  useEffect(() => {
    return () => {
      reverseAbortRef.current?.abort();
    };
  }, []);

  async function reverseGeocode(lat, lng) {
    if (typeof onAddressSuggestion !== "function") return;
    reverseAbortRef.current?.abort();
    const controller = new AbortController();
    reverseAbortRef.current = controller;
    setResolvingAddress(true);

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lng)}`,
        {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        }
      );
      if (!res.ok) return;
      const data = await res.json();
      if (!controller.signal.aborted && data?.display_name) {
        onAddressSuggestion(data.display_name.slice(0, 280));
      }
    } catch (err) {
      if (err?.name !== "AbortError") {
        // Reverse geocoding is optional; users can always edit the address manually.
      }
    } finally {
      if (!controller.signal.aborted) {
        setResolvingAddress(false);
      }
    }
  }

  function handleSelectPoint(lat, lng) {
    setMapNotice("");
    onLocationChange(lat, lng);
    reverseGeocode(lat, lng);
  }

  function handleUseMyLocation() {
    if (!("geolocation" in navigator)) {
      setMapNotice("Geolocation is not supported by your browser. Click the map to place a pin.");
      return;
    }

    setLocating(true);
    setMapNotice("");

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setLocating(false);
        handleSelectPoint(lat, lng);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setMapNotice(
            "Location permission was denied. Click directly on the map or search an address to pin the issue."
          );
        } else {
          setMapNotice(
            "Unable to determine current location. Click the map to select the location manually."
          );
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  async function handleAddressSearch(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;

    setSearching(true);
    setMapNotice("");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(
          q
        )}`,
        { headers: { Accept: "application/json" } }
      );
      if (!res.ok) throw new Error("Search service temporarily unavailable.");
      const results = await res.json();
      if (!Array.isArray(results) || results.length === 0) {
        setMapNotice(
          "No matching place found. Try a broader street/city name or click directly on the map."
        );
        return;
      }
      const best = results[0];
      const lat = Number(parseFloat(best.lat).toFixed(6));
      const lng = Number(parseFloat(best.lon).toFixed(6));
      if (isValidCoordinates(lat, lng)) {
        reverseAbortRef.current?.abort();
        setResolvingAddress(false);
        onLocationChange(lat, lng);
        if (best.display_name && typeof onAddressSuggestion === "function") {
          onAddressSuggestion(best.display_name.slice(0, 280));
        }
      }
    } catch {
      setMapNotice(
        "Place search is currently unavailable. Click directly on the map to choose coordinates."
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                handleAddressSearch(e);
              }
            }}
            placeholder="Search street, landmark, or city..."
            aria-label="Search map location"
            className="civic-input pl-9 pr-20 py-2 text-xs"
          />
          <button
            type="button"
            onClick={handleAddressSearch}
            disabled={searching || !searchQuery.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 disabled:opacity-50"
          >
            {searching ? "..." : "Find"}
          </button>
        </div>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="civic-btn-secondary py-2 px-3 text-xs shrink-0"
        >
          <LocateFixed className="h-3.5 w-3.5 text-teal-600" />
          {locating ? "Locating..." : "Use My Location"}
        </button>
      </div>

      <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
        <div className="h-72 w-full">
          <MapContainer
            center={selectedPosition || DEFAULT_VIEWPORT_CENTER}
            zoom={selectedPosition ? 15 : DEFAULT_VIEWPORT_ZOOM}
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
            <MapClickHandler onSelect={handleSelectPoint} />
            {selectedPosition && <RecenterMap position={selectedPosition} zoom={15} />}
            {selectedPosition && (
              <Marker
                position={selectedPosition}
                icon={selectedIcon}
                draggable
                eventHandlers={{
                  dragend: (event) => {
                    const pos = event.target.getLatLng();
                    handleSelectPoint(
                      Number(pos.lat.toFixed(6)),
                      Number(pos.lng.toFixed(6))
                    );
                  },
                }}
              />
            )}
          </MapContainer>
        </div>

        {tileError && (
          <div className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Map tiles failed to load (network offline or blocked). You can still
            enter coordinates manually below.
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200/80">
        <div className="flex items-center gap-2 text-xs">
          <MapPin
            className={`h-4 w-4 ${
              hasSelection ? "text-teal-600" : "text-slate-400"
            }`}
          />
          {hasSelection ? (
            <span className="font-mono font-semibold text-slate-800">
              {formatCoordinates(latitude, longitude)}
            </span>
          ) : (
            <span className="text-slate-500">
              Click on the map or use GPS to select the exact issue location.
            </span>
          )}
        </div>
        {hasSelection && (
          <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-700 border border-teal-200">
            {resolvingAddress ? "Updating address..." : "Location Pinned"}
          </span>
        )}
      </div>

      {mapNotice && (
        <p className="text-xs font-medium text-amber-700">{mapNotice}</p>
      )}
    </div>
  );
}
