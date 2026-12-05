import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";

// OpenStreetMap standard tiles — free, no API key required.
// Usage policy: https://operations.osmfoundation.org/policies/tiles/
// Architecture is ready to swap in a premium provider (Mapbox, Google Maps)
// by changing TILE_URL and ATTRIBUTION here.
export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

// Fix default Leaflet marker icons (broken in bundler environments)
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Teardrop-shaped div icon for map markers
export const customIcon = (color = "#183B35") =>
  L.divIcon({
    className: "custom-marker",
    html: `<div style="width:14px;height:14px;border-radius:50% 50% 50% 0;background:${color};transform:rotate(-45deg);border:2px solid white;box-shadow:0 2px 4px rgba(0,0,0,0.3);"></div>`,
    iconSize: [14, 14],
    iconAnchor: [7, 14],
  });

// Recenter the map when the center coordinates change.
// Uses useEffect (not useMemo) so map.setView runs as a side effect after
// render. Depends on the individual lat/lng numbers, not the array reference:
// callers build a new [lat, lng] array on every render, so depending on the
// array would re-center the map on every parent re-render and fight the user's
// panning. Same coordinates => no movement.
export function Recenter({ center, zoom = 13 }) {
  const map = useMap();
  const lat = center?.[0];
  const lng = center?.[1];
  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const current = map.getCenter();
    const moved =
      Math.abs(current.lat - lat) > 0.000001 ||
      Math.abs(current.lng - lng) > 0.000001 ||
      map.getZoom() !== zoom;
    if (moved) map.setView([lat, lng], zoom);
  }, [lat, lng, zoom, map]);
  return null;
}

// Default center (Madrid) when no markers are available
export const DEFAULT_CENTER = [40.4168, -3.7038];